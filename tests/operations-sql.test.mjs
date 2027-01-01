import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),{PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const fixture=await readFile(new URL('./operations-fixture.sql',import.meta.url),'utf8')
const migration=await readFile(new URL('../supabase/20261231041329_aikya_cloud_operations_integration.sql',import.meta.url),'utf8')
const get=async(db,q,args=[]) => (await db.query(q,args)).rows[0]
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444']
test('atomic orders, idempotent retries, product conflict detection, expense void and access control',async()=>{
 const db=new PGlite()
 try{
  await db.exec(fixture);await db.exec(migration);await db.exec(migration)
  await db.exec("SET ROLE authenticated; SET aikya.test_admin='no'")
  assert.equal((await get(db,'select aikya_operations_ready() ok')).ok,false)
  await assert.rejects(()=>db.query("select aikya_change_order($1,'cancel',null)",[ids[0]]),/Administrator access required/)
  await db.exec("SET aikya.test_admin='yes'; INSERT INTO customers(name) VALUES('Demo'); INSERT INTO products(name,pack,price_paise,stock) VALUES('Milk','1 L',9000,5),('Curd','1 kg',5000,1)")
  const snap=(await get(db,"select jsonb_build_object('name',name,'pack',pack,'price_paise',price_paise,'stock',stock,'description',coalesce(description,''),'image',coalesce(image,''),'enabled',enabled) snap from products where id=1")).snap
  const day=(await get(db,"select ((now() AT TIME ZONE 'Asia/Kolkata')::date)::text d")).d
  const create=(id,items)=>db.query('select aikya_create_order($1,1,$2,$3::jsonb)',[id,day,JSON.stringify(items)])
  const item=(product_id,quantity,price_paise)=>({product_id,quantity,price_paise})
  const stock=async(id=1)=>Number((await get(db,'select stock from products where id=$1',[id])).stock)
  await assert.rejects(()=>create(ids[0],[item(1,1,9000),item(2,2,5000)]),/Stock or price changed/)
  assert.equal(await stock(),5);assert.equal(Number((await get(db,'select count(*) n from orders')).n),0)
  await create(ids[0],[item(1,2,9000)]);await create(ids[0],[item(1,2,9000)])
  assert.equal(await stock(),3)
  assert.equal(Number((await get(db,'select total_paise from orders')).total_paise),18000)
  await assert.rejects(()=>create(ids[0],[item(1,1,9000)]),/request already used/)
  await assert.rejects(()=>db.query("select aikya_save_product(1,null,$1,'Milk','1 L',9000,5,'','',true)",[JSON.stringify(snap)]),/Product or stock changed/)
  await db.query("select aikya_change_order($1,'cancel',null)",[ids[0]])
  await db.query("select aikya_change_order($1,'cancel',null)",[ids[0]])
  assert.equal(await stock(),5)
  await create(ids[1],[item(1,1,9000),item(2,1,5000)])
  await db.query("select aikya_change_order($1,'pay','UPI')",[ids[1]])
  await db.query("select aikya_change_order($1,'pay','UPI')",[ids[1]])
  await assert.rejects(()=>db.query("select aikya_change_order($1,'cancel',null)",[ids[1]]),/Only unpaid/)
  await db.query("select aikya_change_order($1,'deliver',null)",[ids[1]])
  assert.equal(await stock(),4);assert.equal(await stock(2),0)
  assert.equal((await get(db,'select status from orders where id=$1',[ids[1]])).status,'Delivered')
  assert.equal(Number((await get(db,'select paid_paise from orders where id=$1',[ids[1]])).paid_paise),14000)
  await db.query("select aikya_save_product(null,$1,null,'Ghee','1 kg',50000,3,'','',true)",[ids[2]])
  await db.query("select aikya_save_product(null,$1,null,'Ghee','1 kg',50000,3,'','',true)",[ids[2]])
  assert.equal(Number((await get(db,"select count(*) n from products where name='Ghee'")).n),1)
  await db.query("insert into expenses(id,category,amount_paise) values($1,'Feed',10000)",[ids[3]])
  await db.query('select aikya_void_expense($1)',[ids[3]])
  const expense=await get(db,'select amount_paise,voided_at from expenses where id=$1',[ids[3]])
  assert.equal(Number(expense.amount_paise),10000);assert.ok(expense.voided_at)
  await db.exec("SET aikya.test_admin='no'")
  assert.equal(Number((await get(db,'select count(*) n from products')).n),0)
  await db.exec('SET ROLE anon')
  await assert.rejects(()=>db.query('select aikya_operations_ready()'),/permission denied/)
 } finally {await db.close()}
})
test('migration retains existing records with unknown reservations and does not infer stock',async()=>{
 const db=new PGlite()
 try{
 await db.exec(fixture)
 await db.exec("INSERT INTO customers(name) VALUES('Demo'); INSERT INTO products(name,pack,stock,price_paise) VALUES('Milk','1 L',3,9000); INSERT INTO orders(customer_id,customer_name,total_paise,status) VALUES(1,'Demo',9000,'Confirmed'); INSERT INTO expenses(category,amount_paise) VALUES('Feed',10000)")
 const before=await get(db,'select (select to_jsonb(p) from products p) product,(select to_jsonb(o) from orders o) "order",(select to_jsonb(e) from expenses e) expense')
 await db.exec(migration)
 const after=await get(db,"select (select to_jsonb(p)-'client_request_id' from products p) product,(select to_jsonb(o)-'stock_reserved' from orders o) \"order\",(select to_jsonb(e)-'voided_at' from expenses e) expense")
 assert.deepEqual(after,before)
 await db.exec("SET ROLE authenticated; SET aikya.test_admin='yes'")
 await assert.rejects(()=>db.query("select aikya_change_order((select id from orders),'cancel',null)"),/recorded reservations/)
 } finally{await db.close()}
})
