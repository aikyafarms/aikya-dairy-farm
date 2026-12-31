import {money, validDate} from './business.js'

export function whatsappNumber(phone) {
  const number=String(phone??'').replace(/[\s()+-]/g,'')
  if(/^[6-9]\d{9}$/.test(number)) return '91'+number
  return /^91[6-9]\d{9}$/.test(number)?number:''
}
export function billMessage(customer,bill,month,reminder=false) {
  if(!customer || String(customer.id)!==String(bill.id) || !/^\d{4}-\d{2}$/.test(month) || !validDate(month+'-01')) throw new Error('Select a valid customer and billing month.')
  if(reminder && bill.balance<=0) throw new Error('No outstanding milk bill for this month.')
  return [
    'Dear '+customer.name+',','',
    'AIKYA DAIRY FARM',
    (reminder?'Payment reminder — ':'Monthly milk bill — ')+month,
    'Milk delivered: '+bill.litres.toFixed(2)+' L',
    'Total bill: '+money(bill.billed),
    'Paid: '+money(bill.paid),
    bill.balance<0?'Credit: '+money(-bill.balance):'Outstanding: '+money(bill.balance),
    ...(reminder?['','Please arrange payment at your convenience.']:[]),
    '','Thank you,','Aikya Dairy Farm'
  ].join('\n')
}
export function whatsappLink(phone,message) {
  const number=whatsappNumber(phone)
  if(!number || !message?.trim()) return ''
  return 'https://wa.me/'+number+'?text='+encodeURIComponent(message)
}
