// Business dates and money are independent of the browser's time zone.
export function localDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now);
  const part = t => parts.find(p => p.type === t).value;
  return part('year') + '-' + part('month') + '-' + part('day');
}
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value+'T00:00:00Z');
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10) === value;
}
export function validCustomerId(id) {
  return Number.isSafeInteger(id) && id > 0;
}
export function paise(value) {
  const n = Number(value);
  const p = Math.round(n * 100);
  if (!Number.isFinite(n) || n <= 0 || !Number.isSafeInteger(p) || p <= 0) throw new Error('Enter a positive valid amount.');
  return p;
}
export const money = p => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(p / 100);
export const deliveryKey = (id,date) => String(id)+'|'+date;
export const deliveryPaise = r => Math.round(Number(r.quantity) * (r.ratePaise ?? paise(r.rate)));
export function planFor(customer, date) {
  const base = {status:customer.status || 'Active',quantity:Number(customer.quantity),rate:Number(customer.rate),frequency:'Daily',slot:'Morning',effective:customer.startDate,endDate:''};
  const latest = (customer.plans || []).filter(p => p.effective <= date).sort((a,b)=>b.effective.localeCompare(a.effective))[0];
  const plan = latest ? {...base,...latest} : base;
  if (plan.endDate && date > plan.endDate) return {...plan,status:'Expired'};
  return plan;
}
export function scheduled(customer,date) {
  const p = planFor(customer,date);
  if (p.status !== 'Active' || date < customer.startDate) return false;
  if (p.frequency === 'Weekly') return new Date(date+'T12:00:00Z').getUTCDay() === new Date(customer.startDate+'T12:00:00Z').getUTCDay();
  return p.frequency === 'Daily';
}
export function validateSubscription(customer, form, today=localDay()) {
  if (!validCustomerId(customer?.id)) throw new Error('Select a valid customer.');
  if (!validDate(form.effective) || form.effective < today || form.effective < customer.startDate) throw new Error('Effective date must be on or after today and customer start date.');
  if (form.endDate && (!validDate(form.endDate) || form.endDate < form.effective)) throw new Error('End date cannot precede effective date.');
  if (!['Active','Paused','Cancelled'].includes(form.status)) throw new Error('Invalid subscription status.');
  if (!['Daily','Weekly'].includes(form.frequency) || !['Morning','Evening'].includes(form.slot)) throw new Error('Invalid schedule.');
  const quantity = Number(form.quantity);
  if (!Number.isFinite(quantity) || quantity < 0.25 || quantity > 10000 || !Number.isInteger(quantity * 4)) throw new Error('Use litres in multiples of 0.25 (minimum 0.25).');
  if (Number(form.rate) < 1) throw new Error('Rate must be at least ₹1.');
  return {p_customer_id:customer.id,p_effective_date:form.effective,p_end_date:form.endDate||null,p_quantity:quantity,p_rate_paise:paise(form.rate),p_frequency:form.frequency,p_slot:form.slot,p_status:form.status};
}
export function deliveryRows(customers, deliveries, date) {
  const byId = new Map(customers.map(c=>[String(c.id),c]));
  const rows = new Map();
  for (const c of customers.filter(c=>scheduled(c,date))) {
    const p=planFor(c,date);
    rows.set(String(c.id),{customerId:c.id,customerName:c.name,date,quantity:p.quantity,rate:p.rate,ratePaise:paise(p.rate),slot:p.slot,status:'Pending',phone:c.phone,eligible:true});
  }
  for (const record of deliveries.filter(r=>r.date===date)) {
    const c=byId.get(String(record.customerId));
    rows.set(String(record.customerId),{...record,customerName:c?.name??record.customerName??'Unknown customer',phone:c?.phone??'',eligible:!!c&&scheduled(c,date)});
  }
  return [...rows.values()].sort((a,b)=>a.customerName.localeCompare(b.customerName));
}
export function monthlyBills(customers, deliveries, payments, month) {
  const bills = new Map(customers.map(c=>[String(c.id),{id:String(c.id),name:c.name,days:new Set(),litres:0,billed:0,paid:0}]));
  const get = r => {
    const id=String(r.customerId);
    if (!bills.has(id)) bills.set(id,{id,name:r.customerName??'Unknown customer',days:new Set(),litres:0,billed:0,paid:0});
    return bills.get(id);
  };
  for(const r of deliveries) {
    if(r.status!=='Delivered'||!r.date.startsWith(month+'-')) continue;
    const b=get(r); b.days.add(r.date); b.litres+=Number(r.quantity); b.billed+=deliveryPaise(r);
  }
  for(const p of payments) if(p.month===month) get(p).paid+=Number(p.amount);
  return [...bills.values()].map(b=>({...b,days:b.days.size,balance:b.billed-b.paid}));
}
// Never silently replace local records with a different cloud dataset.
export function auditLegacy(storage, customers, deliveries, payments) {
  const read=(key,fallback)=>{const v=storage.getItem(key);return v===null?fallback:JSON.parse(v)};
  const issues=[];
  try {
    const lc=read('aikya-customers',[]),ld=Object.values(read('aikya-deliveries',{})),lp=read('aikya-payments',[]);
    if(!Array.isArray(lc)||!Array.isArray(lp)) throw new Error('Unexpected legacy record format');
    const cm=new Map(customers.map(c=>[String(c.id),c]));
    const dm=new Map(deliveries.map(r=>[deliveryKey(r.customerId,r.date),r]));
    const pm=new Map(payments.flatMap(p=>[[String(p.id),p],...(p.requestId?[[p.requestId,p]]:[])]));
    const same=(a,b,keys)=>keys.every(k=>String(a[k]??'')===String(b[k]??''));
    let missingCustomers=0,missingPlans=0,missingDeliveries=0,missingPayments=0;
    for(const c of lc) {
      const db=cm.get(String(c.id));
      if(!db||!same(c,db,['name','phone','address','quantity','rate','startDate','status'])) missingCustomers++;
      for(const p of c.plans||[]) if(!db?.plans?.some(q=>same(p,q,['effective','endDate','status','quantity','rate','frequency','slot']))) missingPlans++;
    }
    for(const r of ld) {
      const db=dm.get(deliveryKey(r.customerId,r.date));
      // The original cloud schema did not store slots. A missing cloud slot
      // is not a billing mismatch if the other saved facts match exactly.
      // Retain the local snapshot; never infer or write a historical slot.
      if(!db||!same(r,db,['quantity','rate','status'])||
        (db.slot!=null&&!same(r,db,['slot']))||
        (db.slot==null&&r.slot&&!['Morning','Evening'].includes(r.slot))) missingDeliveries++;
    }
    for(const p of lp) {
      const db=pm.get(String(p.id));
      if(!db||!same(p,db,['customerId','month','amount','method','date'])) missingPayments++;
    }
    for(const [label,n] of [['customers',missingCustomers],['subscription plans',missingPlans],['deliveries',missingDeliveries],['payments',missingPayments]]) if(n) issues.push(n+' local '+label+' not matched exactly in Supabase');
  } catch {issues.push('Legacy browser data could not be verified');}
  return issues;
}
