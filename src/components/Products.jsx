import {useState,useEffect} from 'react';
import './Products.css';
const initial=[['Buffalo Milk','1 litre',120],['Buffalo Milk','500 ml',60],['Curd','1 kg',''],['Ghee','1 kg',''],['Buttermilk','1 litre','']].map(([name,pack,price],i)=>({id:i+1,name,pack,price,stock:0,description:'',image:'',enabled:true}));
const blank={name:'',pack:'',price:'',stock:0,description:'',image:'',enabled:true};
export default function Products(){
 const [products,setProducts]=useState(()=>{try{return JSON.parse(localStorage.getItem('aikya-products')||'null')||initial}catch{return initial}});
 const [search,setSearch]=useState(''); const [form,setForm]=useState(null); const [error,setError]=useState('');
 useEffect(()=>{try{localStorage.setItem('aikya-products',JSON.stringify(products));setError('')}catch{setError('Unable to save products. Browser storage may be full.')}},[products]);
 const available=p=>p.enabled&&p.stock>0&&p.price!=='';
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 function save(e){e.preventDefault();const p={...form,name:form.name.trim(),pack:form.pack.trim(),price:form.price===''?'':Number(form.price),stock:Number(form.stock)};if(!p.name||!p.pack)return;setProducts(old=>p.id?old.map(x=>x.id===p.id?p:x):[...old,{...p,id:Date.now()}]);setForm(null)}
 return <section className="products-page"><div className="products-heading"><div><h2>Product Management</h2><p>Manage your dairy catalog, prices and stock.</p></div><button className="primary-btn" onClick={()=>setForm({...blank})}>+ Add Product</button></div>
 {error&&<p role="alert">{error}</p>}
 <div className="products-stats">{[['Total Products',products.length],['Available',products.filter(available).length],['Out of Stock',products.filter(p=>p.stock===0).length]].map(([label,value])=><div className="panel" key={label}><small>{label}</small><h2>{value}</h2></div>)}</div>
 {form&&<form className="panel products-form" onSubmit={save}><h3>{form.id?'Edit Product':'Add Product'}</h3><div className="products-fields">
 <label>Product name<input required value={form.name} onChange={e=>update('name',e.target.value)}/></label>
 <label>Package size<input required placeholder="e.g. 500 ml" value={form.pack} onChange={e=>update('pack',e.target.value)}/></label>
 <label>Price per package (₹)<input type="number" min="0.01" step="0.01" value={form.price} onChange={e=>update('price',e.target.value)}/></label>
 <label>Stock (number of packages)<input required type="number" min="0" step="1" value={form.stock} onChange={e=>update('stock',e.target.value)}/></label>
 <label>Image URL (optional)<input type="url" value={form.image} onChange={e=>update('image',e.target.value)}/></label>
 <label>Description<textarea value={form.description} onChange={e=>update('description',e.target.value)}/></label>
 <label className="products-check"><input type="checkbox" checked={form.enabled} onChange={e=>update('enabled',e.target.checked)}/> Enabled for sale</label></div><div className="products-actions"><button type="button" className="cancel-btn" onClick={()=>setForm(null)}>Cancel</button><button className="primary-btn" type="submit">Save Product</button></div></form>}
 <input className="products-search" placeholder="Search products..." value={search} onChange={e=>setSearch(e.target.value)}/>
 <div className="products-grid">{products.filter(p=>`${p.name} ${p.pack}`.toLowerCase().includes(search.toLowerCase())).map(p=><article className="panel product-card" key={p.id}>{p.image&&/^https?:\/\//i.test(p.image)?<img src={p.image} alt={p.name} onError={e=>{e.currentTarget.style.display='none'}}/>:<div className="product-placeholder">{p.name==='Ghee'?'🫙':p.name==='Curd'?'🥣':'🥛'}</div>}<h3>{p.name}</h3><p>{p.pack}</p><strong>{p.price===''?'Price not set':`₹${Number(p.price).toFixed(2)}`}</strong><p>Stock: {p.stock} packages</p><span className={available(p)?'product-available':'product-unavailable'}>{!p.enabled?'Disabled':p.price===''?'Price required':p.stock===0?'Out of stock':'Available'}</span>{p.description&&<p>{p.description}</p>}<div className="products-actions"><button className="primary-btn" onClick={()=>setForm({...p})}>Edit</button><button className="delete-btn" onClick={()=>{if(window.confirm('Delete this product?')){setProducts(old=>old.filter(x=>x.id!==p.id));if(form?.id===p.id)setForm(null)}}}>Delete</button></div></article>)}</div></section>
}