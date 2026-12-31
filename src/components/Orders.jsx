import {useState} from 'react';
import './Orders.css';
import {localDay} from '../domain/business';
import {attemptId} from '../domain/operations';
const day=localDay;
const money=n=>`₹${Number(n).toFixed(2)}`;
export default function Orders({customers=[],orders=[],products=[],busy,onCreate,onChange}){
 const [customer,setCustomer]=useState(''); const [date,setDate]=useState(day);
 const [cart,setCart]=useState({}); const [search,setSearch]=useState(''); const [filter,setFilter]=useState('All'); const [message,setMessage]=useState('');
 const available=products.filter(p=>p.enabled&&Number(p.price)>0&&p.stock>0);
 const items=available.filter(p=>Number(cart[p.id])>0).map(p=>({productId:p.id,name:p.name,pack:p.pack,price:Number(p.price),quantity:Number(cart[p.id])}));
 const total=items.reduce((s,p)=>s+p.price*p.quantity,0);
 async function create(e){
   e.preventDefault();setMessage('');
   try{
     if(!customer||!items.length||date<day())throw Error('Select a customer, products and valid date.');
     const attempt=attemptId('order',[customer,date,items.map(i=>[i.productId,i.quantity,i.price]).sort((a,b)=>a[0]-b[0])]);
     if(await onCreate(attempt.id,customer,date,items)){attempt.finish();setCart({});setMessage('Order saved. Stock reserved in Supabase.')}
   }catch(e){setMessage(e.message)}
 }
 async function change(o,action,method=null){
   if(action==='cancel'&&!window.confirm('Cancel order and restore reserved stock?'))return;
   if(await onChange(o.id,action,method))setMessage('Order updated in Supabase.');
 }
 function receipt(o){const w=window.open('','_blank');if(!w){setMessage('Allow pop-ups to print receipts.');return}const pre=w.document.createElement('pre');pre.textContent=['AIKYA DAIRY FARM','Order '+o.id,'Customer: '+o.customerName,'Delivery: '+o.date,...o.items.map(i=>`${i.name} ${i.pack} x ${i.quantity}: ${money(i.price*i.quantity)}`),'Total: '+money(o.total),'Paid: '+money(o.paid),'Status: '+o.status].join('\n');w.document.body.append(pre);w.print()}
 return <section className="orders-page"><h2>Order Management</h2><p>Create customer orders and manage cloud inventory. Stock reservations and order records are saved together.</p>{message&&<p role="status">{message}</p>}<div className="orders-stats">{[['Total Orders',orders.length],['Confirmed',orders.filter(o=>o.status==='Confirmed').length],['Order Value',money(orders.filter(o=>o.status!=='Cancelled').reduce((s,o)=>s+o.total,0))]].map(([k,v])=><article className="panel" key={k}><small>{k}</small><h2>{v}</h2></article>)}</div><form className="panel orders-form" onSubmit={create}><h3>Create Order</h3><label>Customer<select aria-label="Customer" required value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Delivery date<input required type="date" min={day()} value={date} onChange={e=>setDate(e.target.value)}/></label><h3>Available products</h3>{available.map(p=><label className="order-line" key={p.id}><span>{p.name} — {p.pack} · {money(p.price)} · Stock {p.stock}</span><input aria-label={`${p.name} ${p.pack} quantity`} type="number" min="0" max={p.stock} step="1" value={cart[p.id]||0} onChange={e=>setCart({...cart,[p.id]:e.target.value})}/></label>)}{!available.length&&<p>No available products. Update stock in Products.</p>}<h3>Total: {money(total)}</h3><button className="primary-btn" disabled={busy||!items.length}>Confirm Order</button></form><div className="panel orders-form"><h3>Order History</h3><input placeholder="Search customer or order ID" value={search} onChange={e=>setSearch(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Pending','Confirmed','Delivered','Cancelled'].map(s=><option key={s}>{s}</option>)}</select>{orders.filter(o=>(filter==='All'||o.status===filter)&&`${o.customerName} ${o.id}`.toLowerCase().includes(search.toLowerCase())).map(o=><article className="order-record" key={o.id}><h3>{o.customerName} — {o.status}</h3><p>{o.date} · {money(o.total)} · Paid {money(o.paid)}</p>{o.items.map(i=><p key={i.id??i.productId}>{i.name} {i.pack} × {i.quantity}</p>)}{['Confirmed','Pending'].includes(o.status)&&o.stockReserved!==true&&<p>Legacy reservation unknown — review stock before changing delivery or cancellation.</p>}{o.paid>0&&o.paid<o.total&&<p>Historical partial payment requires reconciliation.</p>}<div className="order-actions">{o.status==='Confirmed'&&o.stockReserved===true&&<><button className="primary-btn" disabled={busy||o.date>day()} onClick={()=>change(o,'deliver')}>Mark Delivered</button><button className="delete-btn" disabled={busy||o.paid>0} onClick={()=>change(o,'cancel')}>Cancel Order</button></>}{['Confirmed','Delivered'].includes(o.status)&&!o.paid&&o.total>0&&['Cash','UPI','Bank transfer'].map(m=><button key={m} className="cancel-btn" disabled={busy} onClick={()=>{if(window.confirm(`Record full payment of ${money(o.total)} by ${m}?`))change(o,'pay',m)}}>Paid via {m}</button>)}<button className="cancel-btn" onClick={()=>receipt(o)}>Print Receipt</button></div></article>)}</div></section>
}