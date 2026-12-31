import { useState } from 'react';

export default function CustomerDetails({ city, setCity }) {
  const [name,setName] = useState('');
  const [phone,setPhone] = useState('');
  const [address,setAddress] = useState('');
  return <section>
    <h2>Delivery details</h2>
    <p>Preview only. Details are not saved yet.</p>
    <form onSubmit={e=>e.preventDefault()}>
      <label>Full name <input required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Mobile number <input required type="tel" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <label>Delivery city <select required value={city} onChange={e=>setCity(e.target.value)}><option value="">Select city</option><option>Avanigadda</option><option>Vijayawada</option></select></label>
      <label>Full delivery address <textarea required autoComplete="street-address" maxLength={500} value={address} onChange={e=>setAddress(e.target.value)}/></label>
      <button type="submit" disabled>Save details — coming soon</button>
    </form>
  </section>;
}
