import test from 'node:test'
import assert from 'node:assert/strict'
import {auditOperations} from '../src/domain/operationsAudit.js'
const fixture=()=>({products:[],orders:[],order_items:[],expenses:[],calendar_events:[]})
const storage=values=>({getItem:k=>values[k]??null})
test('classifies exact, differing, and unmatched records without writes',()=>{
 const cloud=fixture()
 cloud.products=[{id:1,name:'Milk',pack:'1 L',price_paise:9000,stock:2,enabled:true},{id:2,name:'Curd',pack:'1 kg',price_paise:0,stock:2,enabled:true},{id:7,name:'Ghee',pack:'1 kg',price_paise:0,stock:2,enabled:true}]
 const products=[{id:1,name:'Milk',pack:'1 L',price:90,stock:2,enabled:true},{id:2,name:'Curd',pack:'1 kg',price:0,stock:3,enabled:true},{id:4,name:'Milk',pack:'500 ml',price:45,stock:2,enabled:true}]
 const [p]=auditOperations(storage({'aikya-products':JSON.stringify(products)}),cloud)
 assert.deepEqual([p.matched,p.changed,p.localOnly,p.cloudOnly],[1,1,1,1])
})
test('compares order line snapshots and flags invalid local records',()=>{
 const cloud=fixture()
 cloud.orders=[{id:'o',customer_id:1,customer_name:'Demo',order_date:'2026-12-31',total_paise:9000,paid_paise:0,status:'Confirmed'}]
 cloud.order_items=[{order_id:'o',product_id:1,product_name:'Milk',pack:'1 L',price_paise:9000,quantity:1}]
 const order={id:'o',customerId:1,customerName:'Demo',date:'2026-12-31',total:90,paid:0,status:'Confirmed',items:[{productId:1,name:'Milk',pack:'1 L',price:90,quantity:1}]}
 const results=auditOperations(storage({'aikya-orders':JSON.stringify([order]),'aikya-expenses':'broken'}),cloud)
 assert.equal(results[1].matched,1);assert.ok(results[2].error)
})
