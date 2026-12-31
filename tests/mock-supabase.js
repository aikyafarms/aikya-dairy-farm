// UI smoke fixture only. Never copy this file into production src/lib.
const day=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const state={customers:[{id:1,name:'Demo Customer',phone:'9000000000',address:'Sample address',quantity:1,rate_paise:12000,start_date:day(),status:'Active'}],subscriptions:[],deliveries:[],payments:[],products:[],orders:[],order_items:[],expenses:[],calendar_events:[]};
const session={user:{id:'demo-user',email:'demo@example.test'}};
function query(table){
 let filters=[],payload,op='select',range=null,opts={};
 const rows=()=>state[table].filter(row=>filters.every(([k,v])=>row[k]===v));
 const q={select(_,o={}){opts=o;return q},order(){return q},range(a,b){range=[a,b];return q},eq(k,v){filters.push([k,v]);return q},insert(p){payload=p;op='insert';return q},update(p){payload=p;op='update';return q},async single(){if(table==='profiles')return {data:{role:'admin'},error:null};if(op==='insert'){const r={id:state.customers.length+1,...payload};state[table].push(r);return {data:r,error:null}}if(op==='update'){Object.assign(rows()[0],payload)}return {data:rows()[0],error:null}},then(resolve){const r=rows();return Promise.resolve({data:opts.head?null:range?r.slice(range[0],range[1]+1):r,count:r.length,error:null}).then(resolve)}};
 return q;
}
export const supabase={
 auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',session));return {data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({error:null})},
 from:query,
 async rpc(name,p={}){
  if(['is_admin','aikya_core_ready'].includes(name))return {data:true,error:null};
  const c=state.customers.find(c=>c.id===p.p_customer_id);
  if(name==='aikya_save_subscription'){
   const r={id:crypto.randomUUID(),customer_id:c.id,effective_date:p.p_effective_date,end_date:p.p_end_date,quantity:p.p_quantity,rate_paise:p.p_rate_paise,frequency:p.p_frequency,slot:p.p_slot,status:p.p_status};
   state.subscriptions=state.subscriptions.filter(s=>s.customer_id!==r.customer_id||s.effective_date!==r.effective_date).concat(r);
  }else if(name==='aikya_save_delivery'){
   const plan=state.subscriptions.find(s=>s.customer_id===c.id)||c;
   const saved=state.deliveries.find(r=>r.customer_id===c.id&&r.delivery_date===p.p_delivery_date);
   if(saved){saved.quantity=p.p_quantity;saved.status=p.p_status}
   else state.deliveries.push({id:crypto.randomUUID(),customer_id:c.id,customer_name:c.name,delivery_date:p.p_delivery_date,quantity:p.p_quantity,rate_paise:plan.rate_paise,status:p.p_status,slot:plan.slot||'Morning'});
  }else if(name==='aikya_record_payment'){
   state.payments.push({id:crypto.randomUUID(),client_request_id:p.p_request_id,customer_id:c.id,customer_name:c.name,billing_month:p.p_month.slice(0,7),amount_paise:p.p_amount_paise,payment_method:p.p_method,payment_date:day()});
  }else throw Error('Unexpected mock RPC: '+name);
  return {data:true,error:null};
 }
};
