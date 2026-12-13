import { useState } from 'react'
import './Payments.css'

const money = n => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(n)
const today = () => new Date().toLocaleDateString('en-CA')
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback } catch { return fallback } }
const cents = n => Math.round(Number(n)*100)

export default function Payments({customers = []}) {
  const [month, setMonth] = useState(today().slice(0,7))
  const [payments, setPayments] = useState(() => read('aikya-payments', []))
  const [selected, setSelected] = useState(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Cash')
  const [error, setError] = useState('')
  const records = Object.values(read('aikya-deliveries', {})).filter(r => r.status === 'Delivered' && r.date?.startsWith(month+'-'))
  const monthlyPayments = payments.filter(p => p.month === month)
  const people = new Map(customers.map(c => [String(c.id), c.name]))
  records.forEach(r => { if (!people.has(String(r.customerId))) people.set(String(r.customerId), r.customerName) })
  monthlyPayments.forEach(p => { if (!people.has(p.customerId)) people.set(p.customerId,p.customerName) })
  const bills = Array.from(people, ([id,name]) => {
    const rows = records.filter(r => String(r.customerId) === id)
    const billed = rows.reduce((s,r) => s+cents(r.quantity*r.rate),0)
    const paid = monthlyPayments.filter(p => p.customerId === id).reduce((s,p) => s+p.amount,0)
    return {id,name,days:new Set(rows.map(r=>r.date)).size,litres:rows.reduce((s,r)=>s+Number(r.quantity),0),billed,paid,balance:billed-paid}
  })
  const bill = bills.find(b=>b.id===selected)
  const sum = key => bills.reduce((s,b)=>s+b[key],0)/100
  function save(e) {
    e.preventDefault()
    const value = cents(amount)
    if (!bill || !Number.isFinite(value) || value<=0 || value>bill.balance) {setError('Enter a valid amount within the outstanding balance.');return}
    const next = [...payments,{id:crypto.randomUUID(),customerId:bill.id,customerName:bill.name,month,amount:value,method,date:today()}]
    try {localStorage.setItem('aikya-payments',JSON.stringify(next));setPayments(next);setAmount('');setError('');setSelected(null)} catch {setError('Payment could not be saved. Check browser storage.')}
  }
  return <section className="payments-page">
    <div className="payment-heading"><div><h2>Monthly Billing & Payments</h2><p>Manage bills based on actual milk deliveries.</p></div><label>Billing month <input type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setSelected(null);setError('')}}}/></label></div>
    <div className="payment-stats">{[['Total billed',sum('billed')],['Payments received',sum('paid')],['Outstanding',bills.reduce((s,b)=>s+Math.max(0,b.balance),0)/100]].map(([label,value])=><article className="panel" key={label}><span>{label}</span><h2>{money(value)}</h2></article>)}</div>
    <section className="panel"><h3>Customer Monthly Bills</h3><div className="table-wrap"><table><thead><tr><th>Customer</th><th>Days</th><th>Milk (L)</th><th>Bill</th><th>Paid</th><th>Balance</th><th>Action</th></tr></thead><tbody>{bills.map(b=><tr key={b.id}><td>{b.name}</td><td>{b.days}</td><td>{b.litres.toFixed(2)}</td><td>{money(b.billed/100)}</td><td>{money(b.paid/100)}</td><td>{money(b.balance/100)} {b.balance<0?'(credit)':''}</td><td><button className="primary-btn" onClick={()=>{setSelected(b.id);setAmount(String(Math.max(0,b.balance)/100));setError('')}}>View bill</button></td></tr>)}</tbody></table>{!bills.length&&<p>No customers found.</p>}</div></section>
    {bill&&<section className="panel payment-invoice"><h2>Aikya Dairy Farm</h2><h3>Monthly milk bill</h3><p>Customer: {bill.name}</p><p>Billing month: {month}</p><p>Delivered days: {bill.days}</p><p>Milk delivered: {bill.litres.toFixed(2)} L</p><p>Total bill: {money(bill.billed/100)}</p><p>Paid: {money(bill.paid/100)}</p><p>Balance: {money(bill.balance/100)}</p><button className="cancel-btn" onClick={()=>window.print()}>Print bill</button>{bill.balance>0&&<form className="payment-form" onSubmit={save}><h3>Record payment</h3><label>Amount (₹)<input required type="number" min="0.01" step="0.01" max={bill.balance/100} value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Payment method<select value={method} onChange={e=>setMethod(e.target.value)}><option>Cash</option><option>UPI</option><option>Bank transfer</option></select></label><button className="primary-btn" type="submit">Save payment</button>{error&&<p role="alert">{error}</p>}</form>}</section>}
    <section className="panel payment-history"><h3>Payment History</h3><div className="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Method</th><th>Amount</th></tr></thead><tbody>{monthlyPayments.slice().reverse().map(p=><tr key={p.id}><td>{p.date}</td><td>{p.customerName}</td><td>{p.method}</td><td>{money(p.amount/100)}</td></tr>)}</tbody></table>{!monthlyPayments.length&&<p>No payments recorded for this month.</p>}</div></section>
  </section>
}