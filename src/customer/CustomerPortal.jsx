import { useEffect, useState } from 'react';
import './customer.css';
import CustomerAuth from './CustomerAuth';
import CustomerDetails from './CustomerDetails';
import { supabase } from '../lib/supabase';

const products = [
  { id: 'milk-1l', name: 'Buffalo Milk', size: '1 litre', price: 100 },
  { id: 'milk-500ml', name: 'Buffalo Milk', size: '500 ml', price: 50 },
];

export default function CustomerPortal() {
  const [cart, setCart] = useState({});
  const [session, setSession] = useState(null);
  useEffect(() => {
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => subscription.unsubscribe();
  }, []);
  const [city, setCity] = useState('');
  const total = products.reduce((sum,p) => sum + p.price * (cart[p.id] || 0), 0);
  const count = Object.values(cart).reduce((a,b) => a+b, 0);
  function change(id, delta) {
    setCart(old => ({...old, [id]: Math.max(0, (old[id] || 0) + delta)}));
  }
  return <main className="customer-portal">
    <header><strong>AIKYA FARMS</strong><span>Basket: {count}</span></header>
    <section className="customer-hero">
      <p>FROM OUR FARM TO YOUR HOME</p>
      <h1>Fresh milk. Every day.</h1>
      <p>Discover our buffalo milk and plan your daily delivery.</p>
    </section>
    <p role="status">Development preview — displayed prices are proposed catalogue values; live availability and ordering are not yet connected.</p>
    <label htmlFor="delivery-city">Delivery location </label><select id="delivery-city" value={city} onChange={e => setCity(e.target.value)}><option value="">Select location</option><option>Avanigadda</option><option>Vijayawada</option></select>
    <CustomerAuth session={session}/>
    {session && <CustomerDetails key={session.user.id} city={city} setCity={setCity}/>}
    <h2>Our milk</h2>
    <section className="customer-products">
      {products.map(p => <article key={p.id}>
        <h3>{p.name}</h3><p>{p.size} · ₹{p.price}</p>
        <div className="customer-quantity">
          <button aria-label={'Remove '+p.size} disabled={!cart[p.id]} onClick={() => change(p.id,-1)}>−</button>
          <span aria-live="polite">{cart[p.id] || 0}</span>
          <button aria-label={'Add '+p.size} onClick={() => change(p.id,1)}>+</button>
        </div>
      </article>)}
    </section>
    <section><h2>Your basket</h2><p>{count} items selected · ₹{total} per delivery</p><p>Monthly billing based on actual deliveries. Estimated 30-day total: ₹{total * 30}.</p>
      <button disabled>Checkout — coming soon</button>
    </section>
  </main>;
}
