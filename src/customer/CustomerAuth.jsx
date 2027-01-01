import { useRef, useState } from 'react';
import { customerSupabase as supabase } from './customerSupabase';
import WhatsAppOtp from './WhatsAppOtp';
const whatsappEnabled = import.meta.env.VITE_WHATSAPP_OTP_ENABLED === 'true';
const whatsappRegistrationEnabled = import.meta.env.VITE_WHATSAPP_OTP_REGISTRATION_ENABLED === 'true';
import { authErrorFeedback, customerAuthRedirect, confirmationLinkError } from './authFeedback';

export default function CustomerAuth({ session, recovery }) {
  const [useWhatsApp,setUseWhatsApp] = useState(whatsappEnabled);
  const [linkMobile,setLinkMobile] = useState(false);
  const [mode,setMode] = useState('login');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState(() => confirmationLinkError(window.location));
  const [showPassword,setShowPassword] = useState(false);
  const emailInput = useRef(null);
  const lock = useRef(false);
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setFeedback(null);
    try {
      const credentials = {email: email.trim(), password};
      const {error,data} = mode === 'register'
        ? await supabase.auth.signUp({...credentials,options:{emailRedirectTo:customerAuthRedirect(window.location)}})
        : await supabase.auth.signInWithPassword(credentials);
      if(error) throw error;
      setPassword('');
      setShowPassword(false);
      if (mode === 'register' && !data.session) {
        setMode('login');
        setFeedback({message:'If registration is available for this email, a confirmation link has been requested. Check your inbox and Spam folder, open the link, then sign in.',confirmationNeeded:true});
      } else {
        setFeedback({message:'Signed in.',confirmationNeeded:false});
      }
    } catch(error) { setFeedback(authErrorFeedback(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  async function resendConfirmation() {
    if (lock.current || !emailInput.current?.reportValidity()) return;
    lock.current = true;
    setBusy(true); setFeedback(null);
    try {
      const {error} = await supabase.auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:customerAuthRedirect(window.location)}});
      if(error) throw error;
      setFeedback({message:'If confirmation is still required, a new link has been requested. Check your inbox and Spam folder.',confirmationNeeded:true});
    } catch(error) {
      setFeedback({...authErrorFeedback(error),confirmationNeeded:true});
    } finally { lock.current = false; setBusy(false); }
  }
  async function resetPassword() {
    if(lock.current || !emailInput.current?.reportValidity()) return;
    lock.current=true; setBusy(true); setFeedback(null);
    try {
      const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:customerAuthRedirect(window.location)});
      if(error) throw error;
      setFeedback({message:'If an account exists for this email, a password reset link has been requested. Check your inbox and Spam folder.',confirmationNeeded:false});
    } catch(error) {
      setFeedback(error?.status===429?authErrorFeedback(error):{message:'Unable to request a reset link. Please try again later.',confirmationNeeded:false});
    } finally {lock.current=false;setBusy(false);}
  }
  async function updatePassword(e) {
    e.preventDefault();
    if(lock.current || !recovery || !session) return;
    lock.current=true;setBusy(true);setFeedback(null);
    try {
      const {error}=await supabase.auth.updateUser({password});
      if(error) throw error;
      setPassword('');
      const {error:signOutError}=await supabase.auth.signOut({scope:'local'});
      if(signOutError) throw signOutError;
      setMode('login');
      setFeedback({message:'Password updated. Sign in with your new password.',confirmationNeeded:false});
    } catch(error) {setFeedback(authErrorFeedback(error));}
    finally {lock.current=false;setBusy(false);}
  }
  async function logout() {
    setBusy(true);
    try { const {error} = await supabase.auth.signOut({scope:'local'}); if(error) throw error; setFeedback(null); }
    catch { setFeedback({message:'Sign out failed. Please retry.',confirmationNeeded:false}); }
    finally { setBusy(false); }
  }
  function switchMode() {
    setMode(mode==='register'?'login':'register');
    setFeedback(null);setPassword('');setShowPassword(false);
  }
  if(session && recovery) return <section className="customer-card customer-auth">
    <p className="auth-kicker">Account recovery</p><h2>Reset your password</h2><p className="auth-intro">Choose a new password to secure your account.</p>
    <form onSubmit={updatePassword}><label>New password <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={busy}>Update password</button></form>
    <button className="auth-link" disabled={busy} onClick={logout}>Cancel and sign out</button>
    <p className="auth-feedback" role="status">{feedback?.message}</p></section>;
  if(session && whatsappEnabled && linkMobile && !session.user.phone_confirmed_at) return <section className="customer-card customer-auth"><WhatsAppOtp link onBack={()=>setLinkMobile(false)}/></section>;
  if(session) return <section className="customer-card customer-session"><div><small>Signed in as</small><strong>{session.user.email || session.user.phone}</strong></div>{whatsappEnabled && !session.user.phone_confirmed_at && <button className="auth-link" type="button" onClick={()=>setLinkMobile(true)}>Link WhatsApp number</button>}<button className="auth-link" disabled={busy} onClick={logout}>Sign out</button><p className="auth-feedback" role="status">{feedback?.message}</p></section>;
  if(whatsappEnabled && useWhatsApp) return <section className="customer-card customer-auth" id="customer-auth"><WhatsAppOtp registrationEnabled={whatsappRegistrationEnabled} onBack={()=>setUseWhatsApp(false)}/></section>;
  return <section className="customer-card customer-auth" id="customer-auth">
    <p className="auth-kicker">Your daily dairy</p>
    <h2>{mode==='register'?'Create customer account':'Customer sign in'}</h2>
    <p className="auth-intro">{mode==='register'?'Join Aikya Farms and request your milk subscription.':'Welcome back. Manage your milk deliveries and bills.'}</p>
    <form onSubmit={submit}>
      <label htmlFor="customer-email">Email</label>
      <input id="customer-email" ref={emailInput} type="email" placeholder="name@example.com" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/>
      <label htmlFor="customer-password">Password</label>
      <div className="customer-password">
        <input id="customer-password" type={showPassword?'text':'password'} placeholder={mode==='register'?'At least 8 characters':'Enter your password'} autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?8:undefined} required value={password} onChange={e=>setPassword(e.target.value)}/>
        <button className="password-visibility" type="button" aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide password':'Show password'}</button>
      </div>
      {mode==='register'&&<p className="auth-help">Use at least 8 characters. Confirm your email before signing in.</p>}
      {mode==='login'&&<button className="auth-link forgot-link" type="button" disabled={busy} onClick={resetPassword}>Forgot password?</button>}
      <button type="submit" disabled={busy}>{busy?'Please wait…':mode==='register'?'Register':'Sign in'}</button>
    </form>
    <p className="auth-feedback" role="status" aria-live="polite">{feedback?.message}</p>
    <div className="auth-actions">
      {whatsappEnabled&&<button type="button" className="auth-switch" disabled={busy} onClick={()=>{setPassword('');setFeedback(null);setUseWhatsApp(true);}}>Sign in with WhatsApp</button>}
      {(mode==='login'||feedback?.confirmationNeeded)&&<button className="auth-link" type="button" disabled={busy} onClick={resendConfirmation}>Resend confirmation email</button>}
      <button className="auth-switch" type="button" disabled={busy} onClick={switchMode}>{mode==='register'?'Already registered? Sign in':'Create an account'}</button>
    </div>
  </section>;
}
