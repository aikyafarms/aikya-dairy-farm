import {useState} from 'react'
import {localDay,monthlyBills,money,paise} from '../domain/business'
import './Payments.css'
import BillShare from './BillShare'
export default function Payments({customers=[],deliveries=[],payments=[],onSave,busy}) {
  const [month,setMonth]=useState(localDay().slice(0,7)),[selected,setSelected]=useState(null),[amount,setAmount]=useState(''),[method,setMethod]=useState('Cash'),[error,setError]=useState(''),[sharing,setSharing]=useState(false)
  const bills=monthlyBills(customers,deliveries,payments,month),bill=bills.find(b=>b.id===selected),monthly=payments.filter(p=>p.month===month).sort((a,b)=>b.date.localeCompare(a.date))
  const sum=k=>bills.reduce((s,b)=>s+b[k],0)
  async function save(e) {
    e.preventDefault()
    try {
      const p=paise(amount);if(!bill||p>bill.balance)throw new Error('Enter a valid amount within the outstanding balance.')
      const key=JSON.stringify([bill.id,month,p,method])
      const storageKey='aikya-payment-attempt:'+key
      const id=sessionStorage.getItem(storageKey)||crypto.randomUUID()
      sessionStorage.setItem(storageKey,id)
      if(await onSave(bill.id,month,amount,method,id)){sessionStorage.removeItem(storageKey);setSelected(null);setAmount('');setError('');setSharing(false)}
    }catch(e){setError(e.message)}
  }
  return <section className="payments-page"><div className="payment-heading"><div><h2>Monthly Billing &amp; Payments</h2><p>Live milk bills calculated from saved delivered quantities and rates. No skipped or pending deliveries are charged.</p></div><label>Billing month <input type="month" max={localDay().slice(0,7)} value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setSelected(null);setError('');setSharing(false)}}}/></label></div>
  <div className="payment-stats">{[['Total billed',sum('billed')],['Payments received',sum('paid')],['Outstanding',bills.reduce((s,b)=>s+Math.max(0,b.balance),0)]].map(([label,value])=><article className="panel" key={label}><span>{label}</span><h2>{money(value)}</h2></article>)}</div>
  <section className="panel"><h3>Customer Monthly Bills</h3><div className="table-wrap"><table><thead><tr>{['Customer','Days','Milk (L)','Bill','Paid','Balance','Action'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{bills.map(b=><tr key={b.id}><td>{b.name}</td><td>{b.days}</td><td>{b.litres.toFixed(2)}</td><td>{money(b.billed)}</td><td>{money(b.paid)}</td><td>{money(b.balance)} {b.balance<0?'(credit)':''}</td><td><button className="primary-btn" onClick={()=>{setSelected(b.id);setSharing(false);setAmount(String(Math.max(0,b.balance)/100));setError('')}}>View bill</button></td></tr>)}</tbody></table>{!bills.length&&<p>No customers found.</p>}</div></section>
  {bill&&<section className="panel payment-invoice"><h2>Aikya Dairy Farm</h2><h3>Monthly milk bill</h3><p>Customer: {bill.name}</p><p>Billing month: {month}</p><p>Delivered days: {bill.days}</p><p>Milk delivered: {bill.litres.toFixed(2)} L</p><p>Total bill: {money(bill.billed)}</p><p>Paid: {money(bill.paid)}</p><p>Balance: {money(bill.balance)}</p><button className="cancel-btn" onClick={()=>window.print()}>Print bill</button>{customers.some(c=>String(c.id)===bill.id)&&<button className="primary-btn share-bill-btn" onClick={()=>setSharing(v=>!v)}>{sharing?'Close WhatsApp preview':'Share bill on WhatsApp'}</button>}{sharing&&customers.some(c=>String(c.id)===bill.id)&&<BillShare key={bill.id+month} customer={customers.find(c=>String(c.id)===bill.id)} bill={bill} month={month}/>}
  {bill.balance>0&&<form className="payment-form" onSubmit={save}><h3>Record payment</h3><label>Amount (₹)<input required type="number" min="0.01" step="0.01" max={bill.balance/100} value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Payment method<select value={method} onChange={e=>setMethod(e.target.value)}><option>Cash</option><option>UPI</option><option>Bank transfer</option></select></label><button className="primary-btn" disabled={busy}>Save payment</button>{error&&<p role="alert">{error}</p>}</form>}</section>}
  <section className="panel payment-history"><h3>Payment History</h3><div className="table-wrap"><table><thead><tr>{['Date','Customer','Method','Amount'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{monthly.map(p=><tr key={p.id}><td>{p.date}</td><td>{p.customerName}</td><td>{p.method}</td><td>{money(p.amount)}</td></tr>)}</tbody></table>{!monthly.length&&<p>No payments recorded for this month.</p>}</div></section></section>
}
