// A read-only migration checklist. Do not write or merge business records here.
const text=v=>String(v??'')
const num=v=>v==null||v===''?null:Number(v)
const paise=v=>v==null||v===''?null:Math.round(Number(v)*100)
const bool=v=>v===true
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const itemLocal=i=>[text(i.productId),text(i.name),text(i.pack),paise(i.price),num(i.quantity)]
const itemCloud=i=>[text(i.product_id),text(i.product_name),text(i.pack),num(i.price_paise),num(i.quantity)]
const sortItems=items=>items.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
const definitions=[
 {label:'Products',key:'aikya-products',table:'products',
  local:r=>[text(r.name),text(r.pack),paise(r.price),num(r.stock),text(r.description),text(r.image),bool(r.enabled)],
  cloud:r=>[text(r.name),text(r.pack),num(r.price_paise),num(r.stock),text(r.description),text(r.image),bool(r.enabled)]},
 {label:'Milk orders',key:'aikya-orders',table:'orders',
  local:r=>[text(r.customerId),text(r.customerName),text(r.date),paise(r.total),paise(r.paid),text(r.method).toLowerCase(),text(r.status),sortItems((r.items??[]).map(itemLocal))],
  cloud:(r,all)=>[text(r.customer_id),text(r.customer_name),text(r.order_date),num(r.total_paise),num(r.paid_paise),text(r.payment_method).toLowerCase(),text(r.status),sortItems(all.order_items.filter(i=>text(i.order_id)===text(r.id)).map(itemCloud))]},
 {label:'Expenses',key:'aikya-expenses',table:'expenses',
  local:r=>[text(r.date),text(r.category),text(r.description),num(r.amount),false],
  cloud:r=>[text(r.expense_date),text(r.category),text(r.description),num(r.amount_paise),Boolean(r.voided_at)]},
 {label:'Manual calendar activities',key:'aikya-calendar',table:'calendar_events',
  local:r=>[text(r.title),text(r.date),text(r.category),text(r.notes),r.done?'Completed':'Pending'],
  cloud:r=>[text(r.title),text(r.event_date),text(r.category),text(r.description),text(r.status)]},
]
export function auditOperations(storage,cloud) {
 return definitions.map(d=>{
   const remote=cloud[d.table]
   if(!Array.isArray(remote)) throw new Error('Incomplete cloud data: '+d.table)
   const map=new Map(remote.map(r=>[text(r.id),r]))
   try {
     const raw=storage.getItem(d.key)
     const local=raw==null?[]:JSON.parse(raw)
     if(!Array.isArray(local)||local.some(r=>!r||!text(r.id))) throw new Error('Invalid local records')
     if(new Set(local.map(r=>text(r.id))).size!==local.length) throw new Error('Duplicate local IDs')
     let matched=0,changed=0,localOnly=0
     for(const r of local) {
       const c=map.get(text(r.id))
       if(!c) localOnly++
       else if(same(d.local(r),d.cloud(c,cloud))) matched++
       else changed++
     }
     return {label:d.label,local:local.length,cloud:remote.length,matched,changed,localOnly,cloudOnly:remote.length-matched-changed,missing:raw==null}
   } catch {
     return {label:d.label,cloud:remote.length,error:'Local records unreadable; export a backup before migration.'}
   }
 })
}
