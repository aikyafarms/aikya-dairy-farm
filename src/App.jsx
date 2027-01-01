import AuthGuard from './components/AuthGuard';
import Brand from './brand/Brand';
import CustomerRequests, { resolvePortalRequest } from './components/CustomerRequests';

import { useEffect, useState, useRef, lazy, Suspense } from 'react'
import {createCustomer,updateCustomer} from './services/customerService'
import {loadCoreData,saveSubscription,saveDelivery,recordPayment} from './services/coreService'
import {localDay,planFor,scheduled,monthlyBills,money,auditLegacy} from './domain/business'
import './App.css'
import {auditOperations} from './domain/operationsAudit'
import {loadOperations,saveProduct,createOrder,changeOrder,saveExpense,voidExpense,saveCalendar,changeCalendarStatus} from './services/operationsService'

const SupabasePreview = lazy(()=>import('./components/SupabasePreview.jsx'))
const Backup = lazy(()=>import('./components/Backup.jsx'))
const Reports = lazy(()=>import('./components/Reports.jsx'))
const WhatsApp = lazy(()=>import('./components/WhatsApp.jsx'))
const Calendar = lazy(()=>import('./components/Calendar.jsx'))
const Orders = lazy(()=>import('./components/Orders.jsx'))
const Products = lazy(()=>import('./components/Products.jsx'))
const Subscriptions = lazy(()=>import('./components/Subscriptions.jsx'))
const Payments = lazy(()=>import('./components/Payments.jsx'))
const Referrals = lazy(()=>import('./components/Referrals.jsx'))
const Deliveries = lazy(()=>import('./components/Deliveries.jsx'))

function App({ session, logout }) {
  const [page, setPage] = useState('Dashboard')
  const [menuOpen,setMenuOpen]=useState(false)
  const [data,setData]=useState({customers:[],deliveries:[],payments:[]})
  const {customers,deliveries,payments}=data
  const [operations,setOperations]=useState(null),[operationsError,setOperationsError]=useState(''),[operationsIssues,setOperationsIssues]=useState([])
  const operationsPages=['Products','Milk Orders','Calendar','WhatsApp','Reports']
  const {products=[],orders=[],expenses=[],tasks=[]}=operations??{}
  const operationsReady=!!operations&&!operationsError&&!operationsIssues.length
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[issues,setIssues]=useState([])
  const lock=useRef(false), mounted=useRef(true)
  const [showForm,setShowForm]=useState(false),[editing,setEditing]=useState(null)
  const [search,setSearch]=useState(''),[planCustomer,setPlanCustomer]=useState(null)
  const emptyForm=()=>({name:'',phone:'',address:'',quantity:'1',rate:'120',startDate:localDay()})
  const [form,setForm]=useState(emptyForm)
  async function load(){
    const next=await loadCoreData()
    // Record that the exact legacy snapshot was reconciled; retain original data.
    const keys=['aikya-customers','aikya-deliveries','aikya-payments']
    const raw=JSON.stringify(keys.map(k=>localStorage.getItem(k)))
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('')
    const key='aikya-core-reconciled:'+import.meta.env.VITE_SUPABASE_URL+':'+session.user.id
    const remaining=localStorage.getItem(key)===digest?[]:auditLegacy(localStorage,next.customers,next.deliveries,next.payments)
    if(!remaining.length)localStorage.setItem(key,digest)
    if(mounted.current){setData(next);setIssues(remaining);setReady(true)}
    try{
      const ops=await loadOperations()
      const operationKeys=['aikya-products','aikya-orders','aikya-expenses','aikya-calendar']
      const rawOperations=JSON.stringify(operationKeys.map(k=>localStorage.getItem(k)))
      const opsDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(rawOperations))),v=>v.toString(16).padStart(2,'0')).join('')
      const opsKey='aikya-operations-reconciled:'+import.meta.env.VITE_SUPABASE_URL+':'+session.user.id
      const conflicts=localStorage.getItem(opsKey)===opsDigest?[]:auditOperations(localStorage,ops.raw).filter(r=>r.error||r.changed||r.localOnly).map(r=>r.label+': '+(r.error||r.changed+' different, '+r.localOnly+' browser-only records'))
      if(!conflicts.length)localStorage.setItem(opsKey,opsDigest)
      if(mounted.current){setOperations(ops);setOperationsIssues(conflicts);setOperationsError('')}
    }catch(e){if(mounted.current){setOperations(null);setOperationsIssues([]);setOperationsError(e.message)}}
  }
  async function reload(){
    if(lock.current)return
    lock.current=true;setBusy(true);setError('')
    try{await load()}catch(e){if(mounted.current){setError(e.message);setReady(false)}}
    finally{lock.current=false;if(mounted.current)setBusy(false)}
  }
  useEffect(()=>{mounted.current=true;reload();return()=>{mounted.current=false}},[])
  async function mutate(action) {
    if(lock.current||!ready||issues.length)return false
    lock.current=true;setBusy(true);setError('')
    try{
      await action()
      // On successful write but failed refresh, prevent further stale writes.
      try{await load()}catch(e){setReady(false);setError('Saved, but refresh failed. Refresh cloud data before continuing: '+e.message)}
      return true
    }catch(e){setError(e.message);return false}
    finally{lock.current=false;if(mounted.current)setBusy(false)}
  }
  const menu = [
    'Dashboard',
    'Customers',
    'Milk Orders',
    'Subscriptions',
    'Payments',
    'Deliveries',
    'Products',
    'Calendar',
    'WhatsApp',
    'Reports',
    'Backup & Restore',
    'Supabase Preview',
    'Customer Requests',
    'Referrals',
  ]

  async function addCustomer(e) {
    e.preventDefault()
    if(await mutate(()=>editing===null?createCustomer(form):updateCustomer(editing,form))){
      setForm(emptyForm());setEditing(null);setShowForm(false)
    }
  }
  function editCustomer(c){setForm({...c});setEditing(c.id);setShowForm(true)}
  const today=localDay()
  const filteredCustomers=customers.filter(c=>c.name.toLowerCase().includes(search.toLowerCase())||c.phone.includes(search))
  const todayQuantity=customers.filter(c=>scheduled(c,today)).reduce((s,c)=>s+planFor(c,today).quantity,0)
  const bills=monthlyBills(customers,deliveries,payments,today.slice(0,7))
  const coreBlocked=!ready||issues.length>0
  const safePages=['Backup & Restore','Supabase Preview']
  const operationPage=operationsPages.includes(page)
  const showPage=(!coreBlocked||safePages.includes(page))&&(!operationPage||operationsReady)
  const mutateOperations=action=>operationsReady?mutate(action):Promise.resolve(false)

  return (
    <div className="app">
      <aside className={'sidebar'+(menuOpen?' menu-open':'')}>
        <div className="brand"><Brand inverse subtitle="Farm management" /></div>

        <button className="mobile-menu-toggle" aria-expanded={menuOpen} aria-controls="main-menu" onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?'Close menu':'☰ Menu'}</button>
        <p className="menu-label">WORKSPACE</p>

        <nav id="main-menu" aria-label="Main menu">
          {menu.map((item, index) => (
            <button
              key={item}
              className={page === item ? 'active' : ''}
              aria-current={page === item ? 'page' : undefined}
              onClick={() => {
                setPage(item)
                setMenuOpen(false)
                setPlanCustomer(null)
                setShowForm(false)
                setEditing(null)
              }}
            >
              <span className="menu-icon" aria-hidden="true">{['▦', '♙', '◫', '◷', '₹', '↗', '□', '▤', '◇', '▥', '↓', '◉', '⌑', '🎁'][index]}</span>
              <span>{item}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <small>Avanigadda · Vijayawada</small>
          <a href="/customer">Open customer portal ↗</a>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{page}</h1>
            <p>Farm management / {new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</p>
          </div>
          <div className="admin-profile">
          <span className="admin-avatar" aria-hidden="true">A</span>
  <div>
    <strong>Administrator</strong>
    <small>{session.user.email}</small>
  </div>

  <button
    className="logout-btn"
    onClick={logout}
  >
    Logout
  </button>
          </div>
        </header>

        <section className="panel sync-panel" style={{marginBottom:16}}>
          <div className="customer-toolbar"><strong className={ready&&!busy?'sync-ready':''}>{busy?'Synchronizing…':ready?'Supabase data loaded':'Cloud data not available'}</strong><button className="cancel-btn" disabled={busy} onClick={reload}>Refresh cloud data</button></div>
          {error&&<p role="alert">{error}</p>}
          {issues.length>0&&<div role="alert"><strong>Legacy data needs reconciliation before billing or editing.</strong><ul>{issues.map(i=><li key={i}>{i}</li>)}</ul><p>Browser records are intact. Export a backup and reconcile them with Supabase before proceeding.</p><button className="primary-btn" onClick={()=>setPage('Backup & Restore')}>Export backup</button></div>}
          {ready&&deliveries.some(r=>r.slot==null)&&<p>Some older deliveries have no recorded cloud slot. Their saved quantity, rate and status are used for billing; no slot is inferred. Legacy browser records are retained.</p>}
          {!ready&&!busy&&<p>Apply the verified core database migration and refresh. No browser data has been overwritten.</p>}
        </section>
        {operationPage&&!coreBlocked&&!operationsReady&&<section className="panel" role="alert"><h3>Operations cloud data not ready</h3><p>{busy?'Synchronizing…':operationsError||'Browser records require reconciliation before editing or reporting.'}</p>{operationsIssues.length>0&&<ul>{operationsIssues.map(i=><li key={i}>{i}</li>)}</ul>}<p>Existing browser records are retained. Export your backup and compare records before continuing.</p><button className="cancel-btn" onClick={()=>setPage('Supabase Preview')}>Compare records</button> <button className="cancel-btn" onClick={()=>setPage('Backup & Restore')}>Export backup</button></section>}
        {showPage&&<Suspense fallback={<section className="panel" role="status">Loading page…</section>}>
        {page === 'Dashboard' && (
          <>
            <section className="welcome">
              <div>
                <p className="welcome-kicker">AIKYA FARMS</p>
                <h2>Welcome to your farm.</h2>
                <p>Manage your customers, milk orders, deliveries and payments.</p>
              </div>
              <button className="welcome-action" onClick={()=>setPage('Deliveries')}>View deliveries →</button>
            </section>

            <section className="stats-grid">
              {[
                ['Total Customers', customers.length, '♙'],
                ["Today's Delivered Customers", deliveries.filter(r=>r.date===today&&r.status==='Delivered').length, '✓'],
                ['Monthly Milk Billed', money(bills.reduce((s,b)=>s+b.billed,0)), '₹'],
                ['Monthly Outstanding', money(bills.reduce((s,b)=>s+Math.max(0,b.balance),0)), '◷'],
              ].map(([title, value, icon]) => (
                <article className="stat-card" key={title}>
                  <div className="stat-top">
                    <span>{title}</span>
                    <span className="stat-icon">{icon}</span>
                  </div>
                  <h2>{value}</h2>

                </article>
              ))}
            </section>

            <section className="content-grid">
              <article className="panel">
                <h3>Recent Customers</h3>
                {customers.length === 0 ? (
                  <p>No customers registered yet.</p>
                ) : (
                  customers.slice(-5).reverse().map(customer => (
                    <div className="overview-row" key={customer.id}>
                      <span>{customer.name}</span>
                      <strong>{customer.quantity} L/day</strong>
                    </div>
                  ))
                )}
              </article>

              <article className="panel">
                <h3>Farm Overview</h3>
                <div className="overview-row">
                  <span>Registered customers</span>
                  <strong>{customers.length}</strong>
                </div>
                <div className="overview-row">
                  <span>Daily subscribed milk</span>
                  <strong>{todayQuantity} L</strong>
                </div>
                <div className="overview-row">
                  <span>Products</span>
                  <strong>{operationsReady?[...new Set(products.filter(p=>p.enabled).map(p=>p.name))].join(', ')||'None enabled':'Cloud catalogue unavailable'}</strong>
                </div>
              </article>
            </section>
          </>
        )}

        {page === 'Customers' && (
          <>
            <section className="customer-toolbar">
              <div>
                <h2>Customer Management</h2>
                <p>Register and manage your dairy customers.</p>
              </div>
              <button className="primary-btn" disabled={busy} onClick={() => {setForm(emptyForm());setEditing(null);setShowForm(true)}}>
                + Add Customer
              </button>
            </section>

            {showForm && (
              <form className="panel customer-form" onSubmit={addCustomer}>
                <h3>{editing===null?'Register New Customer':'Edit Customer Details'}</h3>{editing!==null&&<p>Change quantity, rate, status or schedule in Subscriptions to preserve history.</p>}

                <div className="form-grid">
                  <label>
                    Customer Name *
                    <input
                      required
                      value={form.name}
                      onChange={e => setForm({...form, name: e.target.value})}
                      placeholder="Enter customer name"
                    />
                  </label>

                  <label>
                    Mobile Number *
                    <input
                      required
                      type="tel"
                      pattern="[0-9]{10}"
                      title="Enter a 10-digit mobile number"
                      value={form.phone}
                      onChange={e => setForm({...form, phone: e.target.value})}
                      placeholder="10-digit mobile number"
                    />
                  </label>

                  <label>
                    Daily Milk Quantity (litres) *
                    <input
                      required
                      type="number"
                      disabled={editing!==null}
                      min="0.25"
                      step="0.25"
                      value={form.quantity}
                      onChange={e => setForm({...form, quantity: e.target.value})}
                    />
                  </label>

                  <label>
                    Price per litre (₹) *
                    <input
                      required
                      type="number"
                      disabled={editing!==null}
                      step="0.01"
                      min="1"
                      value={form.rate}
                      onChange={e => setForm({...form, rate: e.target.value})}
                    />
                  </label>

                  <label>
                    Subscription Start Date *
                    <input
                      required
                      type="date"
                      disabled={editing!==null}
                      value={form.startDate}
                      onChange={e => setForm({...form, startDate: e.target.value})}
                    />
                  </label>

                  <label className="full-width">
                    Delivery Address *
                    <textarea
                      required
                      value={form.address}
                      onChange={e => setForm({...form, address: e.target.value})}
                      placeholder="Enter complete delivery address"
                    />
                  </label>
                </div>

                <div className="form-actions">
                  <button type="button" className="cancel-btn"
                    onClick={() => setShowForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="primary-btn">
                    Save Customer
                  </button>
                </div>
              </form>
            )}

            <section className="panel">
              <div className="customer-toolbar">
                <h3>Customer List ({customers.length})</h3>
                <input
                  className="search-input"
                  placeholder="Search name or mobile..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              {filteredCustomers.length === 0 ? (
                <div className="empty-state">
                  <span>👥</span>
                  <strong>No customers found</strong>
                  <p>Add your first customer to get started.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Mobile</th>
                        <th>Quantity</th>
                        <th>Daily Amount</th>
                        <th>Start Date</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.map(customer => (
                        <tr key={customer.id}>
                          <td>{customer.name}</td>
                          <td>{customer.phone}</td>
                          <td>{planFor(customer,today).quantity} L</td>
                          <td>{money(Math.round(planFor(customer,today).quantity*planFor(customer,today).rate*100))}</td>
                          <td>{customer.startDate}</td>
                          <td>{customer.startDate>today?'Not started':planFor(customer,today).status}</td>
                          <td>
                            <button
                              className="cancel-btn" disabled={busy}
                              onClick={() => editCustomer(customer)}
                            >
                              Edit
                            </button>
                            <button className="cancel-btn" disabled={busy} onClick={()=>{setPlanCustomer(customer.id);setPage('Subscriptions')}}>Manage plan</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {page === 'Deliveries' && (
          <Deliveries customers={customers} deliveries={deliveries} busy={busy} onSave={(...args)=>mutate(()=>saveDelivery(...args))}/>
        )}

        {page === 'Payments' && <Payments customers={customers} deliveries={deliveries} payments={payments} busy={busy} onSave={(...args)=>mutate(()=>recordPayment(...args))}/>}

        {page === 'Subscriptions' && <Subscriptions customers={customers} initialCustomerId={planCustomer} busy={busy} onSave={(...args)=>mutate(()=>saveSubscription(...args))}/>}

        {page === 'Products' && <Products products={products} busy={busy} onSave={(...args)=>mutateOperations(()=>saveProduct(...args))}/>}
        {page === 'Milk Orders' && <Orders customers={customers} products={products} orders={orders} busy={busy} onCreate={(...args)=>mutateOperations(()=>createOrder(...args))} onChange={(...args)=>mutateOperations(()=>changeOrder(...args))}/>}
        {page === 'Calendar' && <Calendar customers={customers} deliveries={deliveries} orders={orders} tasks={tasks} busy={busy} onSave={(...args)=>mutateOperations(()=>saveCalendar(...args))} onStatus={(...args)=>mutateOperations(()=>changeCalendarStatus(...args))}/>}

        {page === 'WhatsApp' && <WhatsApp customers={customers} deliveries={deliveries} payments={payments} products={products} orders={orders} tasks={tasks}/>}
        {page === 'Reports' && <Reports customers={customers} deliveries={deliveries} payments={payments} products={products} orders={orders} expenses={expenses} busy={busy} onExpense={(...args)=>mutateOperations(()=>saveExpense(...args))} onVoid={(...args)=>mutateOperations(()=>voidExpense(...args))}/>}
        {page === 'Backup & Restore' && <Backup cloudData={{...data,operations:operations?.raw??null}} cloudReady={ready} operationsReady={!!operations}/>}
        {page === 'Supabase Preview' && <SupabasePreview />}
        {page === 'Referrals' && <Referrals customers={customers} busy={busy}/>}
        {page === 'Customer Requests' && <CustomerRequests customers={customers} busy={busy} onResolve={(...args)=>mutate(()=>resolvePortalRequest(...args))}/>}

        {!['Dashboard', 'Customers', 'Deliveries', 'Payments', 'Subscriptions', 'Products', 'Milk Orders', 'Calendar', 'WhatsApp', 'Reports', 'Backup & Restore', 'Supabase Preview', 'Customer Requests', 'Referrals'].includes(page) && (
          <section className="panel coming-soon">
            <span>🚧</span>
            <h2>{page}</h2>
            <p>This module will be developed in our next phases.</p>
          </section>
        )}

        </Suspense>}
        <footer>© {new Date().getFullYear()} Aikya Farms</footer>
      </main>
    </div>
  )
}

export default function ProtectedApp() {
  return (
    <AuthGuard>
      {({ session, logout }) => (
        <App key={session.user.id} session={session} logout={logout} />
      )}
    </AuthGuard>
  );
}