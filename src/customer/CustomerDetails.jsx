import { useState } from 'react';
import { CITIES, cityRate } from './pricing';
import { money } from '../domain/business';
export default function CustomerDetails({ initialCity, account, busy, onSubmit }) {
  const [name,setName]=useState(account?.name||'');
  const [phone,setPhone]=useState(account?.phone||'');
  const [address,setAddress]=useState(account?.address||'');
  const [city,setCity]=useState(initialCity||'');
  const [quantity,setQuantity]=useState(1);
  return <section className="customer-card">
    <h2>Request a milk subscription</h2>
    <p>We will verify your address and delivery availability before activating your subscription.</p>
    <form onSubmit={e=>{e.preventDefault();onSubmit({kind:'registration',name:name.trim(),phone,city,address:address.trim(),daily_quantity:Number(quantity)});}}>
      <label>Full name <input required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Mobile number <input required type="tel" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <label>Delivery city <select required value={city} onChange={e=>setCity(e.target.value)}><option value="">Select city</option>{CITIES.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Full delivery address <textarea required autoComplete="street-address" maxLength={500} value={address} onChange={e=>setAddress(e.target.value)}/></label>
      <label>Daily milk (litres) <input required type="number" min="0.5" max="5" step="0.5" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
      {city&&<p className="price">{money(cityRate(city))}/litre · {money(cityRate(city)*Number(quantity))}/day</p>}
      <button disabled={busy}>{busy?'Submitting…':'Request subscription'}</button>
    </form>
  </section>;
}
