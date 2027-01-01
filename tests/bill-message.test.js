import test from 'node:test'
import assert from 'node:assert/strict'
import {whatsappNumber,whatsappLink,billMessage} from '../src/domain/billMessage.js'
const c={id:9,name:'Demo',phone:'9000000000'}
const b={id:'9',litres:3,billed:34000,paid:10000,balance:24000}
test('normalizes only valid India phone formats',()=>{
 assert.equal(whatsappNumber('+91 90000-00000'),'919000000000')
 assert.equal(whatsappNumber('9000000000'),'919000000000')
 assert.equal(whatsappNumber('abc9000000000'),'')
 assert.equal(whatsappNumber('123'),'')
})
test('share uses integer paise and encodes message',()=>{
 const message=billMessage(c,b,'2026-12')
 assert.match(message,/Total bill: ₹340.00/)
 assert.match(message,/Outstanding: ₹240.00/)
 const u=new URL(whatsappLink(c.phone,message))
 assert.equal(u.pathname,'/919000000000')
 assert.equal(u.searchParams.get('text'),message)
})
test('refuses wrong recipients and zero-balance reminders',()=>{
 assert.throws(()=>billMessage({...c,id:2},b,'2026-12'))
 assert.throws(()=>billMessage(c,{...b,balance:0},'2026-12',true))
 assert.match(billMessage(c,{...b,balance:-500},'2026-12'),/Credit: ₹5.00/)
})
