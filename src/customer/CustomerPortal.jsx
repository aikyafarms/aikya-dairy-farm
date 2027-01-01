import { useEffect, useState, useRef, useCallback } from 'react';
import './customer.css';
import Brand from '../brand/Brand';
import CustomerAuth from './CustomerAuth';
import CustomerDetails from './CustomerDetails';
import { customerSupabase as supabase } from './customerSupabase';
import { CITIES, cityRate, packPrice, basketTotal, monthBill } from './pricing';
import { localDay, money } from '../domain/business';
import { loadCustomerPortal, loadMonth, submitPortalRequest } from './customerAccountService';

function addDays(day,days) {
  const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
function MilkPrices({city}) {
  return <div className="customer-products">{(city?[city]:CITIES).map(c=><article key={c}>
    <h3>{c}</h3><p className="price">{money(cityRate(c))}<small> / litre</small></p><p>500 ml — {money(packPrice(c,'500 ml'))}</p>
  </article>)}</div>;
}
function Billing({account}) {
  const [month,setMonth]=useState(localDay().slice(0,7));
  const [result,setResult]=useState(null);const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    if(!/^\d{4}-\d{2}$/.test(month))return;
    loadMonth(account.id,month).then(data=>{if(active){setResult({month,data});setError('');}}).catch(()=>{if(active)setError('Unable to load monthly billing.');});
    return ()=>{active=false;};
  },[account.id,month]);
  const current=result?.month===month?result.data:null;
  const bill=current?monthBill(current.deliveries,current.payments):null;
  return <section className="customer-card" id="milk-bill"><h2>Monthly milk bill</h2>
    <label>Billing month <input type="month" value={month} min="2020-01" max={localDay().slice(0,7)} onChange={e=>{setMonth(e.target.value);setError('');}}/></label>
    {error?<p role="alert">{error}</p>:bill?<><div className="customer-products"><article>Delivered milk <strong>{bill.litres} L</strong></article><article>Billed <strong>{money(bill.billed)}</strong></article><article>Paid <strong>{money(bill.paid)}</strong></article><article>Balance <strong>{money(bill.balance)}</strong></article></div>
    <p>Only delivered milk is billed, at its recorded rate. One-time orders are tracked separately.</p>
    <details><summary>Daily delivery records</summary>{current.deliveries.length===0?<p>No deliveries for this month.</p>:current.deliveries.map(d=><p key={d.id}>{d.delivery_date} · {d.quantity} L · {d.status}</p>)}</details></>:<p>Loading bill…</p>}
  </section>;
}
function Workspace({session,initialCity}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [one,setOne]=useState(0),[half,setHalf]=useState(0),[quantity,setQuantity]=useState(1);
  const [date,setDate]=useState(localDay());
  const attempt=useRef(null),lock=useRef(false),active=useRef(true);
  const reload=useCallback(async()=>{
    const next=await loadCustomerPortal(session.user.id);
    if(active.current)setData(next);
  },[session.user.id]);
  useEffect(()=>{
    active.current=true;
    reload().catch(()=>{if(active.current)setError('Unable to load customer data. Retry after the portal is configured.');});
    return ()=>{active.current=false;};
  },[reload]);
  async function refresh(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await reload();}catch{setError('Unable to refresh. Please try again.');}finally{lock.current=false;setBusy(false);}}
  async function send(fields) {
    if(lock.current)return;
    lock.current=true;setBusy(true);setMessage('');setError('');
    try{
      const signature=JSON.stringify(fields);
      if(attempt.current?.signature!==signature) attempt.current={signature,id:crypto.randomUUID()};
      await submitPortalRequest({id:attempt.current.id,...fields});
      attempt.current=null;
      setMessage('Request received. Our farm will review availability and confirm.');
      if(fields.kind==='order'){setOne(0);setHalf(0);}
      try{await reload();}catch{setError('Request saved. Refresh to load the latest status.');}
    }catch(e){setError(e.message);}
    finally{lock.current=false;setBusy(false);}
  }
  const account=data?.account;
  const city=account?.portal_city;
  const pending=kind=>data?.requests.some(r=>r.kind===kind&&r.status==='Pending');
  const available=pack=>Number(data?.catalogue.find(p=>p.pack===pack)?.stock||0);
  const rate=city?cityRate(city):null;
  return <>
    <div className="portal-toolbar"><h2>My account</h2><button className="secondary-action" disabled={busy} onClick={refresh}>Refresh</button></div>
    {data&&<nav className="customer-nav" aria-label="Customer account sections">
      <a href="#milk-plan">My milk</a>
      {city&&account.status==='Active'&&<a href="#milk-order">Order</a>}
      {city&&<a href="#milk-bill">Bills</a>}
      <a href="#request-history">History</a>
    </nav>}
    {error&&<p role="alert" className="customer-notice">{error}</p>}{message&&<p role="status" className="customer-notice">{message}</p>}
    {!data?<p>Loading your account…</p>:<>
      {!city?<div id="milk-plan">{pending('registration')?<section className="customer-card"><h2>Registration pending</h2><p>Our team will verify your delivery details. We have not started billing or delivery.</p></section>:<CustomerDetails initialCity={initialCity} account={account} busy={busy} onSubmit={send}/>}</div>:
        <>
          <section className="customer-card" id="milk-plan"><h2>Welcome, {account.name}</h2><p>{city} · {account.status}</p><p>{account.address}</p><MilkPrices city={city}/>
          <h3>Subscription schedule</h3>{data.plans.length?data.plans.map(p=><p key={p.id}>{p.effective_date}{p.end_date?' – '+p.end_date:''} · {p.quantity} L · {money(Number(p.rate_paise))}/L · {p.frequency}, {p.slot} · {p.status}</p>):<p>{account.quantity} L/day · {money(Number(account.rate_paise))}/L · From {account.start_date}</p>}
          {account.status==='Active'&&<form onSubmit={e=>{e.preventDefault();send({kind:'subscription',daily_quantity:Number(quantity)});}}>
          <label>Change daily quantity (litres) <input required type="number" min="0.5" max="5" step="0.5" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
          <p>New plan: {money(rate)}/L · {money(rate*Number(quantity))}/day. Starts after approval; existing delivery charges are unchanged.</p>
          <button disabled={busy||pending('subscription')}>{pending('subscription')?'Plan request pending':'Request plan change'}</button></form>}
          </section>
          {account.status==='Active'&&<section className="customer-card" id="milk-order"><h2>One-time milk order</h2><p>Stock is reserved only when the farm approves your request.</p>
          <form onSubmit={e=>{e.preventDefault();send({kind:'order',one_litre:one,half_litre:half,delivery_date:date});}}>
          <div className="customer-products">{[['1 litre',one,setOne],['500 ml',half,setHalf]].map(([pack,n,set])=><article className="milk-pack" key={pack}><div className="milk-pack-image" aria-hidden="true" /><h3>{pack}</h3><p className="price">{money(packPrice(city,pack))}</p><p>{available(pack)>0?'Available':'Out of stock'}</p><div className="customer-quantity"><button type="button" aria-label={'Remove '+pack} disabled={busy||n===0} onClick={()=>set(n-1)}>−</button><strong>{n}</strong><button type="button" aria-label={'Add '+pack} disabled={busy||one+half>=20||n>=available(pack)} onClick={()=>set(n+1)}>+</button></div></article>)}</div>
          <label>Delivery date <input type="date" required min={localDay()} max={addDays(localDay(),7)} value={date} onChange={e=>setDate(e.target.value)}/></label>
          <p className="price">Order estimate: {money(basketTotal(city,one,half))}</p><p>Pay manually; no online payment required.</p>
          <button disabled={busy||one+half===0||one>available('1 litre')||half>available('500 ml')}>Request order</button>
          </form></section>}
          <Billing account={account}/>
          <section className="customer-card"><h2>Recent orders</h2>{!data.orders.length?<p>No confirmed orders.</p>:data.orders.map(o=><article className="order-row" key={o.id}><strong>{o.order_date} — {o.status}</strong><p>{(o.order_items||[]).map(i=>i.quantity+' × '+i.pack).join(', ')}</p><p>{money(Number(o.total_paise))} · Paid {money(Number(o.paid_paise||0))}</p></article>)}</section>
        </>
      }
      <section className="customer-card" id="request-history"><h2>Request history</h2>{!data.requests.length?<p>No requests yet.</p>:data.requests.map(r=><div className="order-row" key={r.id}><strong>{r.kind==='order'?'One-time order':r.kind==='registration'?'Registration':'Subscription change'}</strong> · {r.status}<p>{r.delivery_date||new Date(r.created_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}{r.daily_quantity?' · '+r.daily_quantity+' L/day':''}{r.kind==='order'?' · '+r.one_litre+' × 1 L, '+r.half_litre+' × 500 ml':''}</p></div>)}</section>
    </>}
  </>;
}
export default function CustomerPortal() {
  const [session,setSession]=useState(null),[ready,setReady]=useState(false),[city,setCity]=useState('');
  const [recovery,setRecovery]=useState(false);
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,current)=>{if(event==='PASSWORD_RECOVERY')setRecovery(true);if(event==='SIGNED_OUT')setRecovery(false);setSession(current);setReady(true);});
    return ()=>subscription.unsubscribe();
  },[]);
  return <main className={'customer-portal'+(session&&!recovery?' customer-portal--signed-in':'')}>
    <header className="customer-header"><Brand subtitle="Farm fresh dairy"/><small>Avanigadda · Vijayawada</small></header>
    {!ready?<p className="customer-card" role="status">Loading secure session…</p>:<>
      {!session&&!recovery?<div className="customer-landing">
        <section className="customer-hero">
          <div className="customer-hero-copy"><p>Premium farm-fresh buffalo milk</p><h1>Rooted in nature.<br/><em>Delivered with love.</em></h1><p>Daily delivery, flexible quantities and simple monthly billing.</p><a href="#milk-prices">See milk prices</a></div>
        </section>
        <CustomerAuth session={session} recovery={recovery}/>
        <section className="customer-card customer-price-card" id="milk-prices"><div><h2>Milk prices</h2><p>Choose your delivery location to see the correct price.</p></div><label>Delivery city <select value={city} onChange={e=>setCity(e.target.value)}><option value="">Compare cities</option>{CITIES.map(c=><option key={c}>{c}</option>)}</select></label><MilkPrices city={city}/></section>
      </div>:<>
        <CustomerAuth session={session} recovery={recovery}/>
        {session&&!recovery&&<Workspace key={session.user.id} session={session} initialCity={city}/>}
      </>}
    </>}
    <footer>AIKYA FARMS · Monthly billing · Delivery subject to availability</footer>
  </main>;
}
