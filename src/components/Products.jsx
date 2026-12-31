import {useState} from 'react';
import {attemptId} from '../domain/operations';
import './Products.css';
const blank={name:'',pack:'',price:'',stock:0,description:'',image:'',enabled:true};
export default function Products({products=[],onSave,busy}){
 const [search,setSearch]=useState(''); const [form,setForm]=useState(null); const [error,setError]=useState('');
 const available=p=>p.enabled&&p.stock>0&&Number(p.price)>0;
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 async function save(e){
   e.preventDefault();setError('');
   try{
     const attempt=form.id?null:attemptId('product',[form.name,form.pack,form.price,form.stock,form.description,form.image,form.enabled]);
     if(await onSave(form,attempt?.id)){attempt?.finish();setForm(null)}
   }catch(e){setError(e.message)}
 }
 async function disable(p){if(window.confirm('Disable this product for future sales? Existing orders remain unchanged.'))await onSave({...p,enabled:false},null)}
 return <section className="products-page"><div className="products-heading"><div><h2>Product Management</h2><p>Manage your cloud dairy catalog, prices and stock.</p></div><button className="primary-btn" disabled={busy} onClick={()=>setForm({...blank})}>+ Add Product</button></div>
 {error&&<p role="alert">{error}</p>}
 <div className="products-stats">{[['Total Products',products.length],['Available',products.filter(available).length],['Out of Stock',products.filter(p=>!(p.stock>0)).length]].map(([label,value])=><div className="panel" key={label}><small>{label}</small><h2>{value}</h2></div>)}</div>
 {form&&<form className="panel products-form" onSubmit={save}><h3>{form.id?'Edit Product':'Add Product'}</h3><div className="products-fields">
 <label>Product name<input required value={form.name} onChange={e=>update('name',e.target.value)}/></label>
 <label>Package size<input required placeholder="e.g. 500 ml" value={form.pack} onChange={e=>update('pack',e.target.value)}/></label>
 <label>Price per package (₹)<input type="number" min="0.01" step="0.01" value={form.price} onChange={e=>update('price',e.target.value)}/></label>
 <label>Stock (number of packages)<input required type="number" min="0" step="1" value={form.stock??''} onChange={e=>update('stock',e.target.value)}/></label>
 <label>Image URL (optional)<input type="url" placeholder="https://" value={form.image} onChange={e=>update('image',e.target.value)}/></label>
 <label>Description<textarea value={form.description} onChange={e=>update('description',e.target.value)}/></label>
 <label className="products-check"><input type="checkbox" checked={form.enabled} onChange={e=>update('enabled',e.target.checked)}/> Enabled for sale</label></div><div className="products-actions"><button type="button" className="cancel-btn" onClick={()=>setForm(null)}>Cancel</button><button className="primary-btn" disabled={busy} type="submit">Save Product</button></div></form>}
 <input className="products-search" placeholder="Search products..." value={search} onChange={e=>setSearch(e.target.value)}/>
 <div className="products-grid">{products.filter(p=>`${p.name} ${p.pack}`.toLowerCase().includes(search.toLowerCase())).map(p=><article className="panel product-card" key={p.id}>{p.image&&/^https?:\/\//i.test(p.image)?<img src={p.image} alt={p.name} onError={e=>{e.currentTarget.style.display='none'}}/>:<div className="product-placeholder">{p.name==='Ghee'?'🫙':p.name==='Curd'?'🥣':'🥛'}</div>}<h3>{p.name}</h3><p>{p.pack}</p><strong>{p.price===''?'Price not set':`₹${Number(p.price).toFixed(2)}`}</strong><p>Stock: {p.stock??'Not set'} packages</p><span className={available(p)?'product-available':'product-unavailable'}>{!p.enabled?'Disabled':!(Number(p.price)>0)?'Price required':!(p.stock>0)?'Out of stock':'Available'}</span>{p.description&&<p>{p.description}</p>}<div className="products-actions"><button className="primary-btn" disabled={busy} onClick={()=>setForm({...p})}>Edit</button>{p.enabled&&<button className="cancel-btn" disabled={busy} onClick={()=>disable(p)}>Disable</button>}</div></article>)}</div></section>
}