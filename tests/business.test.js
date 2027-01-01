import test from 'node:test';
import assert from 'node:assert/strict';
import {localDay,validDate,planFor,scheduled,monthlyBills,deliveryRows,validateSubscription,auditLegacy,deliveryPaise} from '../src/domain/business.js';
const c={id:1,name:'Test customer',phone:'9000000000',address:'Example address',quantity:1,rate:120,status:'Active',startDate:'2026-12-01',plans:[]};
test('farm day uses Asia/Kolkata rather than UTC',()=>assert.equal(localDay(new Date('2026-12-31T19:00:00Z')),'2027-01-01'));
test('date validation rejects imaginary date',()=>assert.equal(validDate('2026-02-30'),false));
test('future pause does not change prior scheduled deliveries',()=>{
 const p={...c,plans:[{effective:'2026-12-10',status:'Paused',quantity:1,rate:120,frequency:'Daily',slot:'Morning'}]};
 assert.equal(scheduled(p,'2026-12-09'),true);assert.equal(scheduled(p,'2026-12-10'),false);
});
test('expired latest plan never falls back into older plans',()=>{
 const p={...c,plans:[{effective:'2026-12-10',endDate:'2026-12-11',status:'Active',quantity:2,rate:100,frequency:'Daily',slot:'Evening'}]};
 assert.equal(planFor(p,'2026-12-12').status,'Expired');assert.equal(scheduled(p,'2026-12-12'),false);
});
test('cancel then resume and weekly schedule',()=>{
 const p={...c,plans:[{effective:'2026-12-04',status:'Cancelled',quantity:1,rate:120,frequency:'Daily',slot:'Morning'},{effective:'2026-12-08',status:'Active',quantity:1,rate:120,frequency:'Weekly',slot:'Morning'}]};
 assert.equal(scheduled(p,'2026-12-06'),false);assert.equal(scheduled(p,'2026-12-08'),true);assert.equal(scheduled(p,'2026-12-09'),false);
});
test('saved delivery retains rate and quantity after plan change',()=>{
 const r={id:'d',customerId:1,date:'2026-12-10',quantity:0.5,rate:90,ratePaise:9000,status:'Delivered',slot:'Morning'};
 assert.equal(deliveryRows([{...c,rate:150}],[r],r.date)[0].rate,90);
});
test('monthly billing charges delivered only, rounds per delivery in paise and deducts payments',()=>{
 const rows=[{customerId:1,date:'2026-12-10',quantity:0.5,ratePaise:9001,status:'Delivered'},{customerId:1,date:'2026-12-11',quantity:1,ratePaise:12000,status:'Skipped'},{customerId:1,date:'2026-12-12',quantity:1,ratePaise:12000,status:'Pending'},{customerId:1,date:'2027-01-01',quantity:1,ratePaise:12000,status:'Delivered'}];
 const [b]=monthlyBills([c],rows,[{customerId:'1',month:'2026-12',amount:1000}], '2026-12');
 assert.deepEqual([b.days,b.litres,b.billed,b.paid,b.balance],[1,.5,4501,1000,3501]);
 assert.equal(deliveryPaise(rows[0]),4501);
});
test('backdated subscription and invalid end dates rejected',()=>{
 const base={effective:'2026-12-12',status:'Active',quantity:1,rate:120,frequency:'Daily',slot:'Morning'};
 assert.throws(()=>validateSubscription(c,base,'2026-12-13'));assert.throws(()=>validateSubscription(c,{...base,endDate:'2026-12-11'},'2026-12-12'));
 assert.equal(validateSubscription(c,base,'2026-12-12').p_rate_paise,12000);
});
test('legacy data matching is required and nonmatching local payment is detected',()=>{
 const storage={getItem:k=>k==='aikya-customers'?JSON.stringify([c]):k==='aikya-payments'?JSON.stringify([{id:'local',customerId:'1',month:'2026-12',amount:1000,method:'Cash',date:'2026-12-10'}]):null};
 assert.deepEqual(auditLegacy(storage,[c],[],[]),['1 local payments not matched exactly in Supabase']);
 assert.deepEqual(auditLegacy({getItem:()=>null},[c],[],[]),[]);
});

test('missing historical cloud slot does not block exact billing-data match; recorded slot conflicts do',()=>{
 const local={customerId:1,date:'2026-12-10',quantity:1,rate:120,status:'Delivered',slot:'Morning'};
 const storage={getItem:k=>k==='aikya-deliveries'?JSON.stringify({'a':local}):null};
 assert.deepEqual(auditLegacy(storage,[c],[{...local,slot:null}],[]),[]);
 assert.deepEqual(auditLegacy(storage,[c],[{...local,slot:'Evening'}],[]),['1 local deliveries not matched exactly in Supabase']);
 assert.deepEqual(auditLegacy(storage,[c],[{...local,slot:null,rate:90}],[]),['1 local deliveries not matched exactly in Supabase']);
});
