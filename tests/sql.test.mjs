import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const fixture=await readFile(new URL('./sql-fixture.sql',import.meta.url),'utf8');
const migration=await readFile(new URL('../supabase/20261231032054_aikya_core_delivery_subscription_payment_integration.sql',import.meta.url),'utf8');
const get=async (db,sql,args=[]) => (await db.query(sql,args)).rows[0];
test('SQL migration, administrator RLS, historical rate, uniqueness, payment validation and idempotency',async()=>{
 const db=new PGlite();
 try {
  await db.exec(fixture);await db.exec(migration);
  // Migration can be safely reapplied on the expected test schema.
  await db.exec(migration);
  await db.exec("SET ROLE authenticated; SET aikya.test_admin='no'");
  assert.equal((await get(db,'SELECT aikya_core_ready() AS ok')).ok,false);
  const today=(await get(db,"SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date)::text AS d")).d;
  const month=today.slice(0,7)+'-01';
  await assert.rejects(()=>db.query("SELECT aikya_save_delivery(1,$1,1,'Delivered')",[today]),/Administrator access required/);
  await db.exec("SET aikya.test_admin='yes'");
  await db.query("INSERT INTO customers(name,start_date,quantity,rate_paise) VALUES('Test Customer',$1,1,12000)",[today]);
  const request='12345678-1111-4111-8111-123456789abc';
  await assert.rejects(()=>db.query("SELECT aikya_record_payment(1,$1,1,'Cash',$2)",[month,request]),/exceeds/);
  await db.query("SELECT aikya_save_delivery(1,$1,0.5,'Delivered')",[today]);
  await db.query("SELECT aikya_save_delivery(1,$1,0.5,'Delivered')",[today]);
  assert.equal(Number((await get(db,'SELECT count(*) AS n FROM deliveries')).n),1);
  assert.deepEqual(await get(db,'SELECT customer_name,slot FROM deliveries'),{customer_name:'Test Customer',slot:'Morning'});
  await db.query("SELECT aikya_save_subscription(1,$1,NULL,2,9000,'Daily','Morning','Active')",[today]);
  await db.query("SELECT aikya_save_subscription(1,$1,NULL,2,8000,'Daily','Morning','Active')",[today]);
  assert.equal(Number((await get(db,'SELECT count(*) AS n FROM subscriptions')).n),1);
  assert.equal(Number((await get(db,'SELECT rate_paise FROM deliveries')).rate_paise),12000);
  await assert.rejects(()=>db.query("SELECT aikya_record_payment(1,$1,6001,'Cash',$2)",[month,request]),/exceeds/);
  await db.query("SELECT aikya_record_payment(1,$1,3000,'Cash',$2)",[month,request]);
  await db.query("SELECT aikya_record_payment(1,$1,3000,'Cash',$2)",[month,request]);
  assert.equal(Number((await get(db,'SELECT count(*) AS n FROM payments')).n),1);
  assert.deepEqual(await get(db,'SELECT customer_name,billing_month,payment_method FROM payments'),{customer_name:'Test Customer',billing_month:month.slice(0,7),payment_method:'Cash'});
  await assert.rejects(()=>db.query("SELECT aikya_save_delivery(1,$1,0.5,'Pending')",[today]),/after a payment/);
  await db.exec('SET ROLE anon');
  await assert.rejects(()=>db.query('SELECT aikya_core_ready()'),/permission denied/);
 } finally {await db.close();}
});
test('migration aborts on a mismatched existing schema without adding request ID',async()=>{
 const db=new PGlite();
 try {
  await db.exec(fixture);await db.exec('ALTER TABLE payments RENAME COLUMN billing_month TO month');
  await assert.rejects(()=>db.exec(migration),/Schema mismatch/);
  await db.exec('ROLLBACK');
  assert.equal((await get(db,"SELECT EXISTS(SELECT FROM information_schema.columns WHERE table_name='payments' AND column_name='client_request_id') AS changed")).changed,false);
 } finally {await db.close();}
});

test('migration preserves pre-existing delivery and payment values and leaves unrecorded historical slots null',async()=>{
 const db=new PGlite();
 try {
  await db.exec(fixture);
  await db.exec("INSERT INTO customers(name,start_date,quantity,rate_paise) VALUES('Existing Customer','2026-12-01',1,12000); INSERT INTO deliveries(customer_id,customer_name,delivery_date,quantity,rate_paise,status) VALUES(1,'Existing Customer','2026-12-01',1,12000,'Delivered'); INSERT INTO payments(customer_id,customer_name,billing_month,payment_date,amount_paise,payment_method) VALUES(1,'Existing Customer','2026-12','2026-12-02',6000,'UPI');");
  const before=await get(db,"SELECT (SELECT to_jsonb(d) from deliveries d) as delivery,(SELECT to_jsonb(p) from payments p) as payment");
  await db.exec(migration);
  const after=await get(db,"SELECT (SELECT to_jsonb(d)-'slot' from deliveries d) as delivery,(SELECT to_jsonb(p)-'client_request_id' from payments p) as payment");
  assert.deepEqual(after,before);
  assert.equal((await get(db,'SELECT slot FROM deliveries')).slot,null);
 }finally{await db.close()}
});
