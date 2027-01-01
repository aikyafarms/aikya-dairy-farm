import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const source=await readFile(new URL('../docs/referral-rewards.sql',import.meta.url),'utf8')
test('referral ledger enforces eligibility, immutable settlement, uniqueness and admin RLS',async()=>{
 const db=new PGlite()
 try {
  await db.exec(`create role anon; create role authenticated;
  create function public.is_admin() returns boolean language sql stable as $$ select current_setting('aikya.test_admin',true)='yes' $$;
  create table customers(id bigint primary key, start_date date not null, created_at timestamptz not null,status text not null);
  create table deliveries(customer_id bigint,delivery_date date,quantity numeric,rate_paise bigint,status text);
  create table payments(customer_id bigint,billing_month text,amount_paise bigint,payment_date date);
  grant select on customers,deliveries,payments to authenticated;
  insert into customers values
   (1,'2026-12-01','2026-12-01','Active'),(2,'2027-01-15','2027-01-15','Active'),
   (3,'2027-03-15','2027-03-15','Active'),(4,'2026-12-01','2026-12-01','Active');
  insert into deliveries values (2,'2027-01-16',1,12000,'Delivered'),(2,'2027-02-01',1,12000,'Delivered');
  insert into payments values (2,'2027-01',12000,'2027-02-01');`)
  // Freeze the test clock after the completed billing cycles; production retains now().
  await db.exec(source.replaceAll('now()',"timestamptz '2027-04-01 00:00:00+00'"))
  await db.exec("set role authenticated; set aikya.test_admin='no'")
  await assert.rejects(()=>db.exec('insert into referral_rewards(referrer_id,referred_id) values(1,2)'),/Administrator|row-level/)
  await assert.rejects(()=>db.query('select aikya_referral_eligibility(2)'),/Administrator/)
  await db.exec("set aikya.test_admin='yes'")
  await assert.rejects(()=>db.exec('insert into referral_rewards(referrer_id,referred_id) values(2,2)'),/check constraint/)
  await assert.rejects(()=>db.exec('insert into referral_rewards(referrer_id,referred_id) values(1,4)'),/Only new/)
  await db.exec('insert into referral_rewards(referrer_id,referred_id) values(1,2),(1,3)')
  await assert.rejects(()=>db.exec('insert into referral_rewards(referrer_id,referred_id) values(4,2)'),/unique constraint/)
  const eligibility=async id=>(await db.query('select aikya_referral_eligibility($1) as status',[id])).rows[0].status
  assert.equal(await eligibility(2),'First-month bill unpaid: 2027-02')
  assert.equal(await eligibility(3),'First service month not completed')
  await assert.rejects(()=>db.exec("update referral_rewards set settlement_method='Cash' where referred_id=2"),/not eligible/)
  await db.exec("reset role; insert into payments values (2,'2027-02-01',12000,'2027-03-01'); set role authenticated;")
  assert.equal(await eligibility(2),'Eligible')
  await assert.rejects(()=>db.exec("update referral_rewards set referrer_id=4,settlement_method='Cash' where referred_id=2"),/immutable/)
  await db.exec("update referral_rewards set settlement_method='Cash' where referred_id=2")
  assert.equal((await db.query('select reward_paise,settlement_method from referral_rewards where referred_id=2')).rows[0].settlement_method,'Cash')
  await assert.rejects(()=>db.exec("update referral_rewards set settlement_method='Bill discount' where referred_id=2"),/already settled/)
  await assert.rejects(()=>db.exec('delete from referral_rewards where referred_id=2'),/permission denied/)
  await db.exec("set aikya.test_admin='no'")
  assert.equal((await db.query('select count(*) as n from referral_rewards')).rows[0].n,0)
 } finally {await db.close()}
})
