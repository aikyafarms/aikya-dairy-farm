import {useState} from 'react'
import {localDay,deliveryRows,deliveryPaise,money} from '../domain/business'
import './Deliveries.css'
export default function Deliveries({customers=[],deliveries=[],onSave,busy}){
  const [date,setDate]=useState(localDay),[drafts,setDrafts]=useState({})
  const rows=deliveryRows(customers,deliveries,date)
  const delivered=rows.filter(r=>r.status==='Delivered'),due=rows.filter(r=>r.status==='Delivered'||(r.eligible&&r.status==='Pending'))
  const total=rs=>rs.reduce((s,r)=>s+deliveryPaise(r),0)
  const stats=[['Total Milk Required',due.reduce((s,r)=>s+Number(r.quantity),0)+' L'],['Expected Revenue',money(total(due))],['Delivered',delivered.length],['Pending',rows.filter(r=>r.status==='Pending').length],['Skipped',rows.filter(r=>r.status==='Skipped').length],['Delivered Milk Value',money(total(delivered))]]
  async function update(r,status){
    if(r.status!=='Pending'&&status!==r.status&&!window.confirm('Change this completed delivery? This changes the bill and is blocked if a payment has been recorded.'))return
    if(await onSave(r,status,drafts[r.customerId]??r.quantity))setDrafts(d=>{const n={...d};delete n[r.customerId];return n})
  }
  return <div className="delivery-page"><div className="delivery-header"><div><h2>Daily Milk Deliveries</h2><p>Pending deliveries are calculated from subscriptions; explicitly save actual outcomes.</p></div><label>Delivery date<input type="date" value={date} onChange={e=>{if(e.target.value){setDate(e.target.value);setDrafts({})}}}/></label></div>
  <div className="delivery-stats">{stats.map(([label,value])=><div className="delivery-card" key={label}><span>{label}</span><h2>{value}</h2></div>)}</div>
  <div className="delivery-table-panel"><h3>Customer Delivery List</h3><div className="delivery-table-wrap"><table className="delivery-table"><thead><tr>{['Customer','Mobile','Slot','Quantity (L)','Amount','Status','Action'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
  {rows.map(r=><tr key={r.customerId}><td>{r.customerName}</td><td>{r.phone}</td><td>{r.slot||'Not recorded'}</td><td><input className="quantity-input" type="number" min="0.25" step="0.25" value={drafts[r.customerId]??r.quantity} disabled={busy||date>localDay()||r.status!=='Pending'||!r.eligible} onChange={e=>setDrafts(d=>({...d,[r.customerId]:e.target.value}))}/></td><td>{money(r.status==='Skipped'?0:deliveryPaise(r))}</td><td><span className={'delivery-status '+r.status.toLowerCase()}>{r.status}</span>{!r.eligible&&r.status==='Pending'&&<small> No longer scheduled</small>}</td><td><div className="delivery-actions">
  {date>localDay()?<span>Planning only</span>:<>{r.eligible&&r.status==='Pending'&&<><button className="deliver-btn" disabled={busy} onClick={()=>update(r,'Delivered')}>Deliver</button><button className="skip-btn" disabled={busy} onClick={()=>update(r,'Skipped')}>Skip</button><button className="reset-btn" disabled={busy} onClick={()=>update(r,'Pending')}>Save quantity</button></>}{r.id&&r.status!=='Pending'&&r.eligible&&<button className="reset-btn" disabled={busy} onClick={()=>update(r,'Pending')}>Reset</button>}</>}
  </div></td></tr>)}</tbody></table>{!rows.length&&<p>No scheduled deliveries for this date.</p>}</div></div></div>
}
