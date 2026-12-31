import { useRef, useState } from 'react';
import { customerSupabase as supabase } from './customerSupabase';
import { authErrorFeedback, customerAuthRedirect, confirmationLinkError } from './authFeedback';

export default function CustomerAuth({ session }) {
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
  if(session) return <section className="customer-card"><p>Signed in as {session.user.email}</p><button disabled={busy} onClick={logout}>Sign out</button><p role="status">{feedback?.message}</p></section>;
  return <section className="customer-card"><h2>{mode==='register'?'Create customer account':'Customer sign in'}</h2>
    <form onSubmit={submit}>
      <label>Email <input ref={emailInput} type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Password <input type={showPassword?'text':'password'} autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?8:undefined} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {mode==='register'&&<p>Use at least 8 characters. Confirm your email before signing in.</p>}
      <button type="button" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide password':'Show password'}</button>
      <button type="submit" disabled={busy}>{busy?'Please wait…':mode==='register'?'Register':'Sign in'}</button>
    </form>
    <p role="status" aria-live="polite">{feedback?.message}</p>
    {(mode==='login'||feedback?.confirmationNeeded)&&<button type="button" disabled={busy} onClick={resendConfirmation}>Resend confirmation email</button>}
    <button type="button" disabled={busy} onClick={switchMode}>{mode==='register'?'Already registered? Sign in':'Create an account'}</button>
  </section>;
}
