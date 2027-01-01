import {supabase} from '../lib/supabase'
import {verifyAdministrator,createRecord,getRecordById,updateRecord} from './database'
import {loadOperationsPreview} from './operationsPreview'
import {mapOperations,productPayload,orderPayload,expensePayload,calendarPayload,isUuid} from '../domain/operations'
async function rpc(name,args={}){
 await verifyAdministrator()
 const {data,error}=await supabase.rpc(name,args)
 if(error)throw new Error(name+': '+error.message)
 return data
}
export async function loadOperations(){
 if(await rpc('aikya_operations_ready')!==true)throw new Error('Operations migration is not ready.')
 return mapOperations(await loadOperationsPreview())
}
export const saveProduct=(form,requestId)=>rpc('aikya_save_product',productPayload(form,requestId))
export const createOrder=(id,customer,date,items)=>rpc('aikya_create_order',orderPayload(id,customer,date,items))
export async function changeOrder(id,action,method=null){
 if(!isUuid(id)||!['cancel','deliver','pay'].includes(action)||action==='pay'&&!['Cash','UPI','Bank transfer'].includes(method))throw new Error('Invalid order action.')
 return rpc('aikya_change_order',{p_order_id:id,p_action:action,p_method:method})
}
// The same explicit UUID is retried. If an insert succeeded but the response was lost,
// accept the existing record only if all of the submitted fields match.
async function insertOnce(table,payload){
 try{return await createRecord(table,payload)}
 catch(err){
   let existing
   try{existing=await getRecordById(table,payload.id)}catch{throw err}
   if(Object.entries(payload).every(([k,v])=>String(existing[k]??'')===String(v??'')))return existing
   throw err
 }
}
export const saveExpense=(form,id)=>insertOnce('expenses',expensePayload(form,id))
export async function voidExpense(id){
 if(!isUuid(id))throw new Error('Invalid expense ID.')
 return rpc('aikya_void_expense',{p_id:id})
}
export async function saveCalendar(form,id){
 const payload=calendarPayload(form,id)
 if(!form.id)return insertOnce('calendar_events',payload)
 const {id:ignored,...fields}=payload
 return updateRecord('calendar_events',id,fields)
}
export async function changeCalendarStatus(id,status){
 if(!isUuid(id)||!['Pending','Completed','Cancelled'].includes(status))throw new Error('Invalid activity status.')
 return updateRecord('calendar_events',id,{status})
}
