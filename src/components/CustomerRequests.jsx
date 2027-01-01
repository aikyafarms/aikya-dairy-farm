import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { verifyAdministrator } from '../services/database';
import { money } from '../domain/business';
import { cityRate } from '../customer/pricing';

export async function resolvePortalRequest(id,action,existing=null) {
  await verifyAdministrator();
  const {error}=await supabase.rpc('aikya_resolve_portal_request',{p_id:id,p_action:action,p_existing_customer_id:existing});
  if(error)throw new Error(error.message);
}
export default function CustomerRequests({customers,busy,onResolve}) {
  const [requests,setRequests]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[links,setLinks]=useState({}),[checked,setChecked]=useState({});
  const refresh=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      await verifyAdministrator();
      const {data,error}=await supabase.from('customer_portal_requests').select('*').order('created_at',{ascending:false}).limit(200);
      if(error)throw error;
      setRequests(data);
    }catch(e){setError(e.message||'Unable to load requests.');}finally{setLoading(false);}
  },[]);
  useEffect(()=>{refresh();},[refresh]);
  async function resolve(r,action) {
    if(action==='approve'&&!checked[r.id])return;
    if(await onResolve(r.id,action,action==='approve'&&links[r.id]?Number(links[r.id]):null))await refresh();
  }
  return <section className="panel"><div className="customer-toolbar"><h2>Customer requests</h2><button className="cancel-btn" disabled={busy||loading} onClick={refresh}>Refresh requests</button></div>
    <p>Verify delivery city, identity and available milk before approval. New subscriptions begin tomorrow. Existing historical charges are not changed.</p>
    {error&&<p role="alert">{error}</p>}{loading?<p>Loading requests…</p>:!requests.length?<p>No customer requests.</p>:requests.map(r=>{
      const matches=r.kind==='registration'?customers.filter(c=>c.phone===r.phone):[];
      const linked=customers.find(c=>c.userId===r.user_id);
      return <article className="panel" key={r.id} style={{marginTop:12}}><h3>{r.name||linked?.name||r.kind} · {r.status}</h3><p>Request ID: {r.id}{linked?.portalCity?' · '+linked.portalCity:''}</p>
        {r.kind==='registration'?<><p>{r.phone} · {r.city} · {r.address}</p><p>{r.daily_quantity} L/day · {money(cityRate(r.city))}/L</p></>:r.kind==='subscription'?<p>Requested: {r.daily_quantity} L/day · {linked?.portalCity?money(cityRate(linked.portalCity))+'/L':'Approved city rate applies'}</p>:<p>{r.delivery_date} · {r.one_litre} × 1 L · {r.half_litre} × 500 ml{linked?.portalCity?' · '+money(cityRate(linked.portalCity)*(r.one_litre+r.half_litre/2)):''}</p>}
        {r.status==='Pending'&&<>
          {matches.length>0&&<label>Existing customer (verify independently before linking) <select value={links[r.id]||''} onChange={e=>setLinks(s=>({...s,[r.id]:e.target.value}))}><option value="">Select verified customer</option>{matches.map(c=><option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}</select></label>}
          <p><label><input type="checkbox" checked={!!checked[r.id]} onChange={e=>setChecked(s=>({...s,[r.id]:e.target.checked}))}/> I verified the customer, delivery city and capacity.</label></p>
          <button className="primary-btn" disabled={busy||!checked[r.id]||(matches.length>0&&!links[r.id])} onClick={()=>resolve(r,'approve')}>Approve</button>{' '}
          <button className="cancel-btn" disabled={busy} onClick={()=>resolve(r,'reject')}>Reject</button>
        </>}
      </article>;
    })}
  </section>;
}
