import { useRef, useState } from 'react';
import { indianMobile, validOtp, requestWhatsAppOtp, verifyWhatsAppOtp } from './whatsappOtp';
import { customerSupabase as supabase } from './customerSupabase';

export default function WhatsAppOtp({ link = false, registrationEnabled = false, onBack }) {
  const [phone,setPhone] = useState('');
  const [sentPhone,setSentPhone] = useState('');
  const [token,setToken] = useState('');
  const [register,setRegister] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [complete,setComplete] = useState(false);
  const lock = useRef(false);
  const nextSend = useRef(0);
  async function send(e) {
    e.preventDefault();
    if(lock.current) return;
    if(Date.now()<nextSend.current) {setMessage('Please wait 60 seconds between code requests.');return;}
    const normalized = indianMobile(phone);
    if(!normalized) {setMessage('Enter a valid Indian mobile number.');return;}
    nextSend.current=Date.now()+60000;
    lock.current=true;setBusy(true);setMessage('');
    try {
      await requestWhatsAppOtp(supabase.auth, normalized, {link,register:registrationEnabled&&register});
      setSentPhone(normalized);setToken('');setMessage('Check WhatsApp for your verification code.');
    } catch {setMessage('Unable to request a code. Please wait and retry, or use email sign-in. Existing customers can link a mobile number after signing in.');}
    finally{lock.current=false;setBusy(false);}
  }
  async function verify(e) {
    e.preventDefault();if(lock.current||!validOtp(token)||!sentPhone)return;
    lock.current=true;setBusy(true);setMessage('');
    try {await verifyWhatsAppOtp(supabase.auth,sentPhone,token,{link});setToken('');setComplete(true);setMessage(link?'Your mobile number is verified. You can use it to sign in next time.':'Signed in.');}
    catch {setMessage('Code could not be verified. Check the code or request another after 60 seconds.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <div className="customer-auth">
    <h2>{link?'Link your WhatsApp number':'Sign in with WhatsApp'}</h2>
    <p>{link?'Verify your mobile number on this existing account. Your account and delivery history stay unchanged.':'Receive a one-time sign-in code on WhatsApp.'}</p>
    {!link&&<p className="auth-help">Already registered by email? Sign in with email first and link your mobile number.</p>}
    {!complete&&(!sentPhone?<form onSubmit={send}>
      <label htmlFor="customer-mobile">Indian mobile number (+91)</label><input id="customer-mobile" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="10-digit mobile number" maxLength={18}/>
      {!link&&registrationEnabled&&<label><input type="checkbox" checked={register} onChange={e=>setRegister(e.target.checked)}/> I am a new customer, without an existing Aikya Farms login.</label>}
      <p className="auth-help">By requesting a code, you agree to receive this authentication message on WhatsApp.</p><button disabled={busy}>{busy?'Please wait…':'Send WhatsApp code'}</button>
    </form>:<form onSubmit={verify}>
      <label htmlFor="whatsapp-code">6-digit code</label><input id="whatsapp-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={token} onChange={e=>setToken(e.target.value.replace(/\D/g,''))}/>
      <button disabled={busy||!validOtp(token)}>Verify code</button><button type="button" className="auth-link" disabled={busy} onClick={send}>Resend (after 60 seconds)</button><button type="button" className="auth-link" disabled={busy} onClick={()=>{setSentPhone('');setToken('');setMessage('');}}>Change number</button>
    </form>)}
    <p role="status" aria-live="polite">{message}</p><button className="auth-link" type="button" disabled={busy} onClick={onBack}>{link?'Back to account':'Use email instead'}</button>
  </div>;
}
