import {supabase} from '../lib/supabase';
import {verifyAdministrator,getRecords} from './database';
import {getCustomersWithSubscriptions} from './subscriptionService';
import {validateSubscription, localDay, validDate, validCustomerId, paise} from '../domain/business';

async function rpc(name,args={}) {
  await verifyAdministrator();
  const {data,error} = await supabase.rpc(name,args);
  if(error) throw new Error(name+': '+error.message);
  return data;
}
async function allRecords(table) {
  const rows=[];
  for(let page=1;;page++) {
    const result=await getRecords(table,{page,pageSize:500});
    rows.push(...result.records);
    if(rows.length>=result.total) return rows;
    if(!result.records.length) throw new Error('Incomplete '+table+' retrieval');
  }
}
function mapDelivery(row) {
  return {id:row.id,customerId:row.customer_id,customerName:row.customer_name,date:row.delivery_date,quantity:Number(row.quantity),rate:Number(row.rate_paise)/100,ratePaise:Number(row.rate_paise),status:row.status,slot:row.slot};
}
function mapPayment(row) {
  return {id:row.id,requestId:row.client_request_id,customerId:String(row.customer_id),customerName:row.customer_name,month:String(row.billing_month).slice(0,7),amount:Number(row.amount_paise),method:row.payment_method,date:row.payment_date};
}
export async function loadCoreData() {
  const ready=await rpc('aikya_core_ready');
  if(ready!==true) throw new Error('Core database migration is not ready.');
  const [customers,deliveries,payments]=await Promise.all([getCustomersWithSubscriptions(),allRecords('deliveries'),allRecords('payments')]);
  if(customers.some(c=>!validCustomerId(c.id))) throw new Error('Unsafe customer ID returned by the database.');
  const names=new Map(customers.map(c=>[String(c.id),c.name]));
  const attach=r=>({...r,customerName:r.customerName??names.get(String(r.customerId))??'Unknown customer'});
  return {customers,deliveries:deliveries.map(mapDelivery).map(attach),payments:payments.map(mapPayment).map(attach)};
}
export async function saveSubscription(customer, form) {
  return rpc('aikya_save_subscription',validateSubscription(customer,form));
}
export async function saveDelivery(row, status, quantity) {
  const n=Number(quantity);
  if(!validCustomerId(row.customerId)||!validDate(row.date)||row.date>localDay()||!['Pending','Delivered','Skipped'].includes(status)||!Number.isFinite(n)||n<0.25||n>10000||!Number.isInteger(n*4)) throw new Error('Invalid delivery details.');
  return rpc('aikya_save_delivery',{p_customer_id:row.customerId,p_delivery_date:row.date,p_quantity:n,p_status:status});
}
export async function recordPayment(customerId,month,amount,method,requestId) {
  const id=Number(customerId);
  if(!validCustomerId(id)||!/^\d{4}-\d{2}$/.test(month)||!validDate(month+'-01')||month>localDay().slice(0,7)||!['Cash','UPI','Bank transfer'].includes(method)) throw new Error('Invalid payment details.');
  return rpc('aikya_record_payment',{p_customer_id:id,p_month:month+'-01',p_amount_paise:paise(amount),p_method:method,p_request_id:requestId});
}
