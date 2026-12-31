import { useState } from 'react';
import './customer.css';

const products = [
  { id: 'milk-1l', name: 'Buffalo Milk', size: '1 litre' },
  { id: 'milk-500ml', name: 'Buffalo Milk', size: '500 ml' },
];

export default function CustomerPortal() {
  const [cart, setCart] = useState({});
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
    <p role="status">Development preview — prices, availability and ordering are not yet connected.</p>
    <h2>Our milk</h2>
    <section className="customer-products">
      {products.map(p => <article key={p.id}>
        <h3>{p.name}</h3><p>{p.size}</p>
        <div className="customer-quantity">
          <button aria-label={'Remove '+p.size} disabled={!cart[p.id]} onClick={() => change(p.id,-1)}>−</button>
          <span aria-live="polite">{cart[p.id] || 0}</span>
          <button aria-label={'Add '+p.size} onClick={() => change(p.id,1)}>+</button>
        </div>
      </article>)}
    </section>
    <section><h2>Your basket</h2><p>{count} items selected</p>
      <button disabled>Checkout — coming soon</button>
    </section>
  </main>;
}
