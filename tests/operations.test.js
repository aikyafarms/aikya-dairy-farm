import test from 'node:test'
import assert from 'node:assert/strict'
import {mapOperations,productPayload,orderPayload,expensePayload,calendarPayload} from '../src/domain/operations.js'
import {localDay} from '../src/domain/business.js'
const id='11111111-1111-4111-8111-111111111111'
const product={id:1,name:'Milk',pack:'1 L',price_paise:9000,stock:5,description:null,image:null,enabled:true}
test('map catalogue and historical order snapshots without inferring reservation',()=>{
 const r=mapOperations({products:[product],orders:[{id,customer_id:1,customer_name:'Demo',order_date:localDay(),total_paise:9000,paid_paise:0,status:'Cancelled',stock_reserved:null}],order_items:[{id,order_id:id,product_id:1,product_name:'Old milk',pack:'1 L',price_paise:9000,quantity:1}],expenses:[],calendar_events:[]})
 assert.equal(r.products[0].price,90);assert.equal(r.orders[0].stockReserved,null)
 assert.equal(r.orders[0].items[0].name,'Old milk')
 assert.equal(productPayload({...r.products[0],stock:4},null).p_expected.stock,5)
})
test('reject invalid stock, order quantities and dates, and invalid expense',()=>{
 assert.throws(()=>productPayload({name:'Milk',pack:'L',stock:-1,price:90},id))
 assert.throws(()=>orderPayload(id,1,localDay(),[{productId:1,quantity:0.5,price:90}]))
 assert.throws(()=>orderPayload(id,1,'2020-01-01',[{productId:1,quantity:1,price:90}]))
 assert.throws(()=>expensePayload({date:localDay(),category:'Feed',description:'Feed',amount:-1},id))
 assert.equal(calendarPayload({title:'Task',date:localDay(),category:'Other',notes:'',done:false},id).status,'Pending')
})
