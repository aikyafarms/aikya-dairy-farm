import {localDay,validDate,validCustomerId,paise} from './business.js'
const str=v=>String(v??'')
const numeric=v=>v===null?null:Number(v)
export const isUuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const moneyValue=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid money value returned by the database');return n}
export function mapOperations(raw){
 const products=raw.products.map(r=>{
  if(!validCustomerId(r.id)) throw new Error('Invalid product ID')
  return {id:r.id,name:r.name,pack:r.pack,price:r.price_paise==null?'':moneyValue(r.price_paise)/100,stock:numeric(r.stock),description:str(r.description),image:str(r.image),enabled:r.enabled===true,
    snapshot:{name:r.name,pack:r.pack,price_paise:r.price_paise==null?null:moneyValue(r.price_paise),stock:numeric(r.stock),description:str(r.description),image:str(r.image),enabled:r.enabled}}
 })
 const grouped=new Map()
 for(const r of raw.order_items){
   const item={id:r.id,productId:r.product_id,name:r.product_name,pack:str(r.pack),price:moneyValue(r.price_paise)/100,quantity:Number(r.quantity)}
   if(!grouped.has(r.order_id))grouped.set(r.order_id,[])
   grouped.get(r.order_id).push(item)
 }
 const orders=raw.orders.map(r=>({id:r.id,customerId:r.customer_id,customerName:r.customer_name,date:r.order_date,items:grouped.get(r.id)||[],total:moneyValue(r.total_paise)/100,paid:moneyValue(r.paid_paise)/100,method:str(r.payment_method),paidAt:r.paid_at,status:r.status,stockReserved:r.stock_reserved})).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
 const expenses=raw.expenses.map(r=>({id:r.id,date:r.expense_date,category:r.category,description:str(r.description),amount:moneyValue(r.amount_paise),voidedAt:r.voided_at})).sort((a,b)=>b.date.localeCompare(a.date))
 const tasks=raw.calendar_events.map(r=>({id:r.id,title:r.title,date:r.event_date,category:str(r.category)||'Other',notes:str(r.description),status:r.status,done:r.status==='Completed',eventTime:r.event_time,reminder:r.reminder})).sort((a,b)=>a.date.localeCompare(b.date))
 return {products,orders,expenses,tasks,raw}
}
export function productPayload(form,requestId){
 const name=str(form.name).trim(),pack=str(form.pack).trim(),description=str(form.description),image=str(form.image).trim()
 const stock=Number(form.stock),price=form.price===''||form.price==null?null:paise(form.price)
 if(!name||name.length>200||!pack||pack.length>100||!Number.isInteger(stock)||stock<0||stock>1000000||price>1000000000||description.length>2000||image.length>2048||(image&&!/^https:\/\//i.test(image)))throw new Error('Enter a valid product, whole-package stock and HTTPS image URL.')
 if(form.id!=null&&(!validCustomerId(form.id)||!form.snapshot))throw new Error('Refresh cloud data and reopen the product editor.')
 if(form.id==null&&!isUuid(requestId))throw new Error('Invalid product request.')
 return {p_id:form.id??null,p_request_id:requestId??null,p_expected:form.snapshot??null,p_name:name,p_pack:pack,p_price_paise:price,p_stock:stock,p_description:description,p_image:image,p_enabled:form.enabled===true}
}
export function orderPayload(id,customerId,date,items){
 const cid=Number(customerId)
 if(!isUuid(id)||!validCustomerId(cid)||!validDate(date)||date<localDay()||!Array.isArray(items)||!items.length||items.length>100)throw new Error('Select a customer, valid date and products.')
 const mapped=items.map(i=>{
   const product_id=Number(i.productId),quantity=Number(i.quantity),price_paise=paise(i.price)
   if(!validCustomerId(product_id)||!Number.isInteger(quantity)||quantity<1||quantity>1000000||price_paise>1000000000)throw new Error('Invalid product quantity or price.')
   return {product_id,quantity,price_paise}
 }).sort((a,b)=>a.product_id-b.product_id)
 if(new Set(mapped.map(i=>i.product_id)).size!==mapped.length)throw new Error('Duplicate product.')
 return {p_order_id:id,p_customer_id:cid,p_order_date:date,p_items:mapped}
}
export function expensePayload(form,id){
 const description=str(form.description).trim(),category=str(form.category).trim()
 if(!isUuid(id)||!validDate(form.date)||form.date>localDay()||!description||description.length>2000||!category||category.length>100)throw new Error('Enter a valid expense date, category and description.')
 return {id,expense_date:form.date,category,description,amount_paise:paise(form.amount)}
}
export function calendarPayload(form,id){
 const title=str(form.title).trim(),category=str(form.category).trim(),description=str(form.notes).trim()
 if(!isUuid(id)||!title||title.length>200||!validDate(form.date)||!category||category.length>100||description.length>2000)throw new Error('Enter a valid activity title, date and category.')
 const status=form.status??(form.done?'Completed':'Pending')
 if(!['Pending','Completed','Cancelled'].includes(status))throw new Error('Invalid activity status.')
 return {id,title,category,description,event_date:form.date,status}
}
// Hold the same request identifier across retry attempts, even if the page is closed.
export function attemptId(kind,payload,storage=sessionStorage){
 const key='aikya-operations-attempt:'+kind+':'+JSON.stringify(payload)
 let id=storage.getItem(key)
 if(!isUuid(id)){id=crypto.randomUUID();storage.setItem(key,id)}
 return {id,finish:()=>storage.removeItem(key)}
}
