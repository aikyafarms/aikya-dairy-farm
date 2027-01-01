import {useState} from 'react'
import {localDay,planFor,scheduled} from '../domain/business'
import './Subscriptions.css'
export {localDay,planFor,scheduled}
export default function Subscriptions({customers,onSave,busy,initialCustomerId=null}) {
  const today=localDay()
  const initial=customers.find(c=>c.id===initialCustomerId)
  function formFor(c,p=planFor(c,today)) {
    const effective=p.effective>=today?p.effective:(c.startDate>today?c.startDate:today)
    return {...p,status:['Active','Paused','Cancelled'].includes(p.status)?p.status:'Cancelled',effective,endDate:p.endDate>=effective?p.endDate:''}
  }
  const [selected,setSelected]=useState(initial?.id??null),[form,setForm]=useState(()=>initial?formFor(initial):{})
  const active=customers.filter(c=>scheduled(c,today)),change=(k,v)=>setForm(f=>({...f,[k]:v}))
  const customer=customers.find(c=>c.id===selected)
  function edit(c,p=planFor(c,today)) {
    setSelected(c.id)
    setForm(formFor(c,p))
  }
  async function save(e) {
    e.preventDefault()
    if(await onSave(customer,form))setSelected(null)
  }
  return <section className="subscription-page">
    <h2>Subscription Management</h2><p>Schedule effective-dated changes; existing deliveries retain their saved rates.</p>
    <div className="subscription-stats"><article className="panel">Scheduled today<h2>{active.length}</h2></article><article className="panel">Milk required today<h2>{active.reduce((s,c)=>s+planFor(c,today).quantity,0)} L</h2></article><article className="panel">Paused today<h2>{customers.filter(c=>planFor(c,today).status==='Paused').length}</h2></article></div>
    <section className="panel"><h3>Customer Subscriptions</h3><div className="table-wrap"><table><thead><tr>{['Customer','Quantity','Rate/L','Frequency','Slot','Status','Action'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{customers.map(c=>{const p=planFor(c,today);return <tr key={c.id}><td>{c.name}</td><td>{p.quantity} L</td><td>₹{p.rate}</td><td>{p.frequency}</td><td>{p.slot}</td><td>{c.startDate>today?'Not started':p.status}</td><td><button className="primary-btn" disabled={busy} onClick={()=>edit(c)}>Manage</button></td></tr>})}</tbody></table></div></section>
    {customer&&<form className="panel subscription-form" onSubmit={save}><h3>Manage subscription — {customer.name}</h3><div className="form-grid">
      <label>Effective date<input required type="date" min={customer.startDate>today?customer.startDate:today} value={form.effective} onChange={e=>change('effective',e.target.value)}/></label>
      <label>Status<select value={form.status} onChange={e=>change('status',e.target.value)}>{['Active','Paused','Cancelled'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Quantity (L)<input required type="number" min="0.25" step="0.25" value={form.quantity} onChange={e=>change('quantity',e.target.value)}/></label>
      <label>Price per litre<input required type="number" min="1" step="0.01" value={form.rate} onChange={e=>change('rate',e.target.value)}/></label>
      <label>Delivery frequency<select value={form.frequency} onChange={e=>change('frequency',e.target.value)}><option>Daily</option><option>Weekly</option></select></label>
      <label>Delivery slot<select value={form.slot} onChange={e=>change('slot',e.target.value)}><option>Morning</option><option>Evening</option></select></label>
      <label>End date (optional)<input type="date" min={form.effective} value={form.endDate} onChange={e=>change('endDate',e.target.value)}/></label>
    </div><p>Saving an existing effective date replaces that plan. Later scheduled changes still apply.</p><div className="form-actions"><button type="button" className="cancel-btn" onClick={()=>setSelected(null)}>Cancel</button><button className="primary-btn" disabled={busy}>Save subscription</button></div></form>}
    <section className="panel"><h3>Scheduled changes</h3>{customers.flatMap(c=>(c.plans||[]).filter(p=>p.effective>today).map(p=><div className="overview-row" key={p.id}><span>{c.name} — {p.effective}: {p.status}, {p.quantity} L, {p.slot}</span><button className="cancel-btn" disabled={busy} onClick={()=>edit(c,p)}>Edit</button></div>))}</section>
  </section>
}
