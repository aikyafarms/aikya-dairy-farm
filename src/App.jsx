import SupabasePreview from './components/SupabasePreview';
import Backup from './components/Backup';
import AuthGuard from './components/AuthGuard';
import Reports from './components/Reports'
import WhatsApp from './components/WhatsApp';
import Calendar from './components/Calendar';
import Orders from './components/Orders';
import Products from './components/Products'
import Subscriptions from './components/Subscriptions'

import { useEffect, useState } from 'react'
import './App.css'
import Payments from "./components/Payments";
import Deliveries from "./components/Deliveries";

function App({ session, logout }) {
  const [page, setPage] = useState('Dashboard')
  const [customers, setCustomers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('aikya-customers') || '[]')
    } catch {
      return []
    }
  })
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    quantity: '1',
    rate: '120',
    startDate: new Date().toISOString().slice(0, 10),
  })

  useEffect(() => {
    localStorage.setItem('aikya-customers', JSON.stringify(customers))
  }, [customers])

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
  ]

  function addCustomer(e) {
    e.preventDefault()

    const newCustomer = {
      id: Date.now(),
      ...form,
      quantity: Number(form.quantity),
      rate: Number(form.rate),
      status: 'Active',
    }

    setCustomers(previous => [...previous, newCustomer])
    setForm({
      name: '',
      phone: '',
      address: '',
      quantity: '1',
      rate: '120',
      startDate: new Date().toISOString().slice(0, 10),
    })
    setShowForm(false)
  }

  function deleteCustomer(id) {
    if (window.confirm('Are you sure you want to delete this customer?')) {
      setCustomers(previous => previous.filter(c => c.id !== id))
    }
  }

  const filteredCustomers = customers.filter(customer =>
    customer.name.toLowerCase().includes(search.toLowerCase()) ||
    customer.phone.includes(search)
  )

  const todayQuantity = customers.reduce(
    (total, customer) => total + customer.quantity, 0
  )

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">🥛</span>
          <div>
            <h2>Aikya Dairy</h2>
            <small>Farm Management</small>
          </div>
        </div>

        <p className="menu-label">MAIN MENU</p>

        <nav>
          {menu.map((item, index) => (
            <button
              key={item}
              className={page === item ? 'active' : ''}
              onClick={() => {
                setPage(item)
                setShowForm(false)
              }}
            >
              {['▦', '👥', '🥛', '📅', '💳', '🚚', '🧀', '🗓', '💬', '📊', '💾', '🗄️'][index]}
              {' '}{item}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <small>Admin Panel</small>
          <strong>Aikya Dairy Farm</strong>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{page}</h1>
            <p>Aikya Dairy Farm Management System</p>
          </div>
          <div className="admin-profile">
          <span>👤</span>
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

        {page === 'Dashboard' && (
          <>
            <section className="welcome">
              <div>
                <h2>Welcome to Aikya Dairy Farm! 🐃</h2>
                <p>Manage your customers, milk orders, deliveries and payments.</p>
              </div>
              <span className="welcome-icon">🥛</span>
            </section>

            <section className="stats-grid">
              {[
                ['Total Customers', customers.length, '👥'],
                ["Today's Orders", '0', '🥛'],
                ['Monthly Revenue', '₹0', '💰'],
                ['Pending Payments', '₹0', '⏳'],
              ].map(([title, value, icon]) => (
                <article className="stat-card" key={title}>
                  <div className="stat-top">
                    <span>{title}</span>
                    <span className="stat-icon">{icon}</span>
                  </div>
                  <h2>{value}</h2>
                  <small>Business overview</small>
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
                  <strong>Milk, Curd, Ghee</strong>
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
              <button className="primary-btn" onClick={() => setShowForm(!showForm)}>
                + Add Customer
              </button>
            </section>

            {showForm && (
              <form className="panel customer-form" onSubmit={addCustomer}>
                <h3>Register New Customer</h3>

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
                  <button type="submit" className="primary-btn">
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
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.map(customer => (
                        <tr key={customer.id}>
                          <td>{customer.name}</td>
                          <td>{customer.phone}</td>
                          <td>{customer.quantity} L</td>
                          <td>₹{customer.quantity * customer.rate}</td>
                          <td>{customer.startDate}</td>
                          <td>
                            <button
                              className="delete-btn"
                              onClick={() => deleteCustomer(customer.id)}
                            >
                              Delete
                            </button>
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
          <Deliveries customers={customers} />
        )}

        {page === 'Payments' && <Payments customers={customers} />}

        {page === 'Subscriptions' && <Subscriptions customers={customers} setCustomers={setCustomers} />}

        {page === 'Products' && <Products />}
        {page === 'Milk Orders' && <Orders customers={customers} />}
        {page === 'Calendar' && <Calendar customers={customers} />}

        {page === 'WhatsApp' && <WhatsApp customers={customers} />}
        {page === 'Reports' && <Reports customers={customers} />}
        {page === 'Backup & Restore' && <Backup />}
        {page === 'Supabase Preview' && <SupabasePreview />}

        {!['Dashboard', 'Customers', 'Deliveries', 'Payments', 'Subscriptions', 'Products', 'Milk Orders', 'Calendar', 'WhatsApp', 'Reports', 'Backup & Restore', 'Supabase Preview'].includes(page) && (
          <section className="panel coming-soon">
            <span>🚧</span>
            <h2>{page}</h2>
            <p>This module will be developed in our next phases.</p>
          </section>
        )}

        <footer>© 2026 Aikya Dairy Farm. All rights reserved.</footer>
      </main>
    </div>
  )
}

export default function ProtectedApp() {
  return (
    <AuthGuard>
      {({ session, logout }) => (
        <App session={session} logout={logout} />
      )}
    </AuthGuard>
  );
}