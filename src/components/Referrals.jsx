import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase'
import {verifyAdministrator} from '../services/database'
import {money} from '../domain/business'

export default function Referrals({customers,busy:parentBusy}) {
  const [rows,setRows]=useState([]),[referrer,setReferrer]=useState(''),[referred,setReferred]=useState('')
  const [methods,setMethods]=useState({}),[ack,setAck]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState(false)
  const lock=useRef(false)
  const refresh=useCallback(async()=>{
    await verifyAdministrator()
    const all=[]
    for(let offset=0;;offset+=500){
      const {data,error}=await supabase.from('referral_rewards').select('*').order('created_at',{ascending:false}).order('id').range(offset,offset+499)
      if(error)throw error
      all.push(...data)
      if(data.length<500)break
    }
    const next=await Promise.all(all.map(async row=>{
      if(row.settled_at)return {...row,eligibility:'Settled'}
      const {data,error}=await supabase.rpc('aikya_referral_eligibility',{p_customer_id:row.referred_id})
      if(error)throw error
      return {...row,eligibility:data}
    }))
    setRows(next);setLoaded(true)
  },[])
  async function run(task){
    if(lock.current||parentBusy)return
    lock.current=true;setBusy(true);setError('')
    try{await task();await refresh()}
    catch(e){setError(e.message||'Referral operation failed. Refresh and check before retrying.');setLoaded(false)}
    finally{lock.current=false;setBusy(false)}
  }
  useEffect(()=>{run(async()=>{})},[])
  async function register(e){
    e.preventDefault()
    if(!referrer||!referred||referrer===referred)return
    await run(async()=>{
      const {error}=await supabase.from('referral_rewards').insert({referrer_id:referrer,referred_id:referred})
      if(error)throw error
      setReferrer('');setReferred('')
    })
  }
  async function settle(row){
    if(!ack[row.id]||!methods[row.id]||row.eligibility!=='Eligible')return
    await run(async()=>{
      const {error,data}=await supabase.from('referral_rewards').update({settlement_method:methods[row.id]}).eq('id',row.id).is('settled_at',null).select('id').single()
      if(error||!data)throw error||new Error('Reward not updated; refresh the ledger.')
      setAck(v=>({...v,[row.id]:false}))
    })
  }
  const display=id=>customers.find(c=>String(c.id)===String(id))?.name||'Customer '+id
  const blocked=busy||parentBusy||!loaded
  return <section className="panel">
    <div className="customer-toolbar"><div><h2>Referral rewards</h2><p>₹500 for referring a new customer who completes and pays their first service month.</p></div><button className="cancel-btn" onClick={()=>run(async()=>{})} disabled={busy||parentBusy}>Refresh referrals</button></div>
    <p>Register genuine referrals from 1 January 2027. Rewards become eligible only after the first service month and its billing cycles are complete and paid.</p>
    <p>This ledger records cash or bill discounts already granted by the farm. It does not send money, collect payments, or automatically change invoices.</p>
    {error&&<p role="alert">{error}</p>}
    {!loaded&&!busy&&<p>Referral database unavailable. Existing farm functions are not affected.</p>}
    <form onSubmit={register} className="customer-form">
      <label>Referring customer<select required value={referrer} onChange={e=>setReferrer(e.target.value)}><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>New referred customer<select required value={referred} onChange={e=>setReferred(e.target.value)}><option value="">Select customer</option>{customers.filter(c=>String(c.id)!==String(referrer)&&!rows.some(r=>String(r.referred_id)===String(c.id))).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <button className="primary-btn" disabled={blocked||!referrer||!referred||referrer===referred}>Register referral</button>
    </form>
    {loaded&&rows.length===0&&<p>No referrals registered.</p>}
    {rows.map(row=><article className="panel" key={row.id}>
      <h3>{display(row.referrer_id)} → {display(row.referred_id)}</h3>
      <p>{money(row.reward_paise)} · {row.eligibility}</p>
      {row.settled_at?<p>Recorded: {row.settlement_method} · {new Date(row.settled_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</p>:row.eligibility==='Eligible'&&<>
        <label>Reward already granted<select value={methods[row.id]||''} onChange={e=>setMethods(s=>({...s,[row.id]:e.target.value}))}><option value="">Select method</option><option>Cash</option><option>Bill discount</option></select></label>
        <label><input type="checkbox" checked={!!ack[row.id]} onChange={e=>setAck(s=>({...s,[row.id]:e.target.checked}))}/> I verified the full first month of service and payment, and already granted the ₹500 reward.</label>
        <button className="primary-btn" disabled={blocked||!methods[row.id]||!ack[row.id]} onClick={()=>settle(row)}>Record settlement</button>
      </>}
    </article>)}
  </section>
}
