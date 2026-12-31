import { useState } from 'react';
import { customerSupabase as supabase } from './customerSupabase';

export default function CustomerAuth({ session }) {
  const [mode,setMode] = useState('login');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMessage('');
    try {
      const credentials = {email: email.trim(), password};
      const {error,data} = mode === 'register'
        ? await supabase.auth.signUp({...credentials,options:{emailRedirectTo:window.location.origin+'/customer.html'}})
        : await supabase.auth.signInWithPassword(credentials);
      if(error) throw error;
      setPassword('');
      setMessage(mode === 'register' && !data.session ? 'Check your email to confirm registration.' : 'Signed in.');
    } catch { setMessage('Unable to complete authentication. Check your details or try again later.'); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try { const {error} = await supabase.auth.signOut({scope:'local'}); if(error) throw error; setMessage(''); }
    catch { setMessage('Sign out failed. Please retry.'); }
    finally { setBusy(false); }
  }
  if(session) return <section className="customer-card"><p>Signed in as {session.user.email}</p><button disabled={busy} onClick={logout}>Sign out</button><p role="status">{message}</p></section>;
  return <section className="customer-card"><h2>{mode==='register'?'Create customer account':'Customer sign in'}</h2>
    <form onSubmit={submit}>
      <label>Email <input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Password <input type="password" autoComplete={mode==='register'?'new-password':'current-password'} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button disabled={busy}>{busy?'Please wait…':mode==='register'?'Register':'Sign in'}</button>
    </form>
    <button disabled={busy} onClick={()=>{setMode(mode==='register'?'login':'register');setMessage('');setPassword('');}}>{mode==='register'?'Already registered? Sign in':'Create an account'}</button>
    <p role="status">{message}</p>
  </section>;
}
