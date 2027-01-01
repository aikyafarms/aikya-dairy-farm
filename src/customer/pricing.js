export const CITIES = ['Avanigadda','Vijayawada'];
export const CITY_RATES = Object.freeze({Avanigadda:10000,Vijayawada:12000});
export function cityRate(city) {
  if (!Object.hasOwn(CITY_RATES,city)) throw new Error('Select a delivery city.');
  return CITY_RATES[city];
}
export function packPrice(city,pack) {
  if (!['1 litre','500 ml'].includes(pack)) throw new Error('Unsupported milk pack.');
  return cityRate(city)/(pack==='500 ml'?2:1);
}
export function basketTotal(city,one,half) {
  if (![one,half].every(n=>Number.isInteger(n)&&n>=0&&n<=20)||one+half>20) throw new Error('Select up to 20 packs.');
  return one*packPrice(city,'1 litre')+half*packPrice(city,'500 ml');
}
export function monthBill(deliveries,payments) {
  const delivered=deliveries.filter(d=>d.status==='Delivered');
  const billed=delivered.reduce((sum,d)=>sum+Math.round(Number(d.quantity)*Number(d.rate_paise)),0);
  const paid=payments.reduce((sum,p)=>sum+Number(p.amount_paise),0);
  return {billed,paid,balance:billed-paid,litres:delivered.reduce((sum,d)=>sum+Number(d.quantity),0)};
}
