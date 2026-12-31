import test from 'node:test';
import assert from 'node:assert/strict';
import { cityRate, packPrice, basketTotal, monthBill } from '../src/customer/pricing.js';
test('confirmed city rates and pack sizes',()=>{
 assert.equal(cityRate('Avanigadda'),10000); assert.equal(cityRate('Vijayawada'),12000);
 assert.equal(packPrice('Avanigadda','500 ml'),5000);assert.equal(packPrice('Vijayawada','500 ml'),6000);
 assert.equal(basketTotal('Avanigadda',1,1),15000);assert.equal(basketTotal('Vijayawada',1,1),18000);
});
test('reject unknown city and invalid cart',()=>{
 assert.throws(()=>cityRate('Other'));assert.throws(()=>basketTotal('Vijayawada',20,1));assert.throws(()=>basketTotal('Avanigadda',-1,1));
});
test('billing preserves each delivery rate and skips skipped milk',()=>{
 assert.deepEqual(monthBill([{status:'Delivered',quantity:'1',rate_paise:12000},{status:'Delivered',quantity:0.5,rate_paise:10000},{status:'Skipped',quantity:1,rate_paise:12000}],[{amount_paise:7000}]),{billed:17000,paid:7000,balance:10000,litres:1.5});
});
