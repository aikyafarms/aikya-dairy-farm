import {getRecords} from './database'
export async function loadOperationsPreview() {
 const tables=['products','orders','order_items','expenses','calendar_events']
 const pairs=await Promise.all(tables.map(async table=>{
   const records=[]
   for(let page=1;;page++){
     const found=await getRecords(table,{page,pageSize:250})
     records.push(...found.records)
     if(records.length>=found.total) return [table,records]
     if(!found.records.length) throw new Error('Incomplete retrieval: '+table)
   }
 }))
 return Object.fromEntries(pairs)
}
