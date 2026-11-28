import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Box, ChevronRight, ClipboardList, LogOut, Package, Plus, RefreshCw, X } from 'lucide-react';
import { money, request, sizes, useShop } from './shop.jsx';

const blank = {
  name: '', slug: '', cut: 'Biker', color: '', tone: '#272423', price: 0, image: '', description: '', details: '',
  stock: Object.fromEntries(sizes.map((size) => [size, 0])), position: 0, active: true,
};
const labels = { awaiting_payment: 'Awaiting payment', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled' };

function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      onLogin(await request('/admin/login', { method: 'POST', body: JSON.stringify({ ...data, email: data.email.trim() }) }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="admin-login">
      <Link className="admin-brand" to="/"><img src="/images/mark.png" alt="" />ZELTEX</Link>
      <div className="login-panel"><p className="eyebrow eyebrow-line">Store administration</p><h1>Sign in.</h1>
        <form onSubmit={submit}><label>Email<input name="email" type="email" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button primary full" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
      <Link to="/" className="back-link">Return to ZELTEX <ArrowUpRight size={14} /></Link>
    </main>
  );
}

function ProductEditor({ record, onClose, onSave, adminRequest }) {
  const editing = Boolean(record._id);
  const [form, setForm] = useState({ ...record, price: record.price ? (record.price / 100).toFixed(2) : '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const update = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const derivedSlug = form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70).replace(/-$/, '');

  async function submit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const payload = { ...form, slug: form.slug || derivedSlug, price: Math.round(Number(form.price) * 100) };
      const result = await adminRequest(editing ? `/admin/products/${record._id}` : '/admin/products', {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload),
      });
      onSave(result.product);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="admin-panel edit-panel" aria-label={editing ? 'Edit jacket' : 'Add jacket'}>
      <div className="panel-heading"><h2>{editing ? `Edit ${record.name}` : 'Add jacket'}</h2><button onClick={onClose} className="icon-button" aria-label="Close editor"><X size={19} /></button></div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>Name<input autoFocus required value={form.name} maxLength={90} onChange={(event) => update('name', event.target.value)} /></label>
          <label>URL slug<input value={form.slug} placeholder={derivedSlug || 'jacket-name'} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={70} onChange={(event) => update('slug', event.target.value)} /></label>
          <label>Silhouette<select value={form.cut} onChange={(event) => update('cut', event.target.value)}>{['Biker', 'Bomber', 'Racer'].map((cut) => <option key={cut}>{cut}</option>)}</select></label>
          <label>Color name<input value={form.color} onChange={(event) => update('color', event.target.value)} maxLength={40} required /></label>
          <label>3D color<input type="color" value={form.tone} onChange={(event) => update('tone', event.target.value)} /></label>
          <label>Price (USD)<input type="number" step=".01" min="1" max="100000" required value={form.price} onChange={(event) => update('price', event.target.value)} /></label>
          <label className="field-wide">Product image URL<input required value={form.image} onChange={(event) => update('image', event.target.value)} placeholder="https://… or /images/jacket.webp" maxLength={500} /></label>
          <label className="field-wide">Description<textarea required rows={3} minLength={12} maxLength={1300} value={form.description} onChange={(event) => update('description', event.target.value)} /></label>
          <label className="field-wide">Details<textarea required rows={2} minLength={12} maxLength={1300} value={form.details} onChange={(event) => update('details', event.target.value)} /></label>
          <label>Collection position<input type="number" min="0" max="999" required value={form.position} onChange={(event) => update('position', Number(event.target.value))} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={form.active} onChange={(event) => update('active', event.target.checked)} /> Visible in store</label>
        </div>
        <fieldset className="inventory"><legend>Stock by size</legend><div>{sizes.map((size) => <label key={size}>{size}<input type="number" required min="0" max="9999" value={form.stock[size] ?? 0} onChange={(event) => update('stock', { ...form.stock, [size]: Number(event.target.value) })} /></label>)}</div></fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={pending}>{pending ? 'Saving…' : 'Save jacket'}</button>
      </form>
    </section>
  );
}

function Orders({ records, more, page, setPage, updateOrder, busy }) {
  return <div className="admin-panel">
    <div className="panel-heading"><h2>Orders</h2></div>
    {!records.length && <p className="admin-empty">No orders on this page.</p>}
    {records.map((order) => (
      <details className="admin-order" key={order._id}>
        <summary><span><strong>{order.reference}</strong><small>{new Date(order.createdAt).toLocaleDateString()}</small></span><span>{money(order.total)}</span><span className={`status status-${order.status}`}>{labels[order.status]}</span><ChevronRight size={16} /></summary>
        <div className="order-admin-details">
          <div><strong>{order.customer.name}</strong><p>{order.customer.email} · {order.customer.phone}</p><p>{order.customer.address}, {order.customer.city}, {order.customer.region} {order.customer.postalCode}, {order.customer.country}</p></div>
          <div>{order.items.map((item) => <p key={`${item.slug}:${item.size}`}>{item.name} · {item.size} · Qty {item.quantity}</p>)}<p>{order.method === 'cod' ? 'Cash on delivery' : 'Card'}</p></div>
          <div className="order-actions">
            {order.status === 'processing' && <button className="button outlined" disabled={busy} onClick={() => updateOrder(order, 'shipped')}>Mark shipped</button>}
            {order.status === 'shipped' && <button className="button outlined" disabled={busy} onClick={() => updateOrder(order, 'delivered')}>Mark delivered</button>}
            {((order.status === 'processing' && order.method === 'cod') || (order.status === 'awaiting_payment' && !order.stripeSessionId && Date.now() - new Date(order.createdAt).getTime() >= 3600000)) && <button className="button outlined" disabled={busy} onClick={() => updateOrder(order, 'canceled')}>Cancel order</button>}
          </div>
        </div>
      </details>
    ))}
    {(page > 1 || more) && <div className="pagination"><button className="quiet-button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className="quiet-button" disabled={!more} onClick={() => setPage(page + 1)}>Next</button></div>}
  </div>;
}

function Dashboard({ session, setSession }) {
  const { refreshProducts } = useShop();
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [records, setRecords] = useState({ orders: [], more: false });
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function adminRequest(...args) {
    try {
      return await request(...args);
    } catch (failure) {
      if (failure.status === 401) setSession(null);
      throw failure;
    }
  }

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      if (tab === 'products') {
        const data = await adminRequest('/admin/products');
        setProducts(data.products);
      } else {
        setRecords(await adminRequest(`/admin/orders?page=${page}`));
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { refresh(); }, [tab, page]);

  async function updateOrder(order, status) {
    setBusy(true);
    setFeedback('');
    setError('');
    try {
      const result = await adminRequest(`/admin/orders/${order._id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setRecords((current) => ({ ...current, orders: current.orders.map((item) => item._id === order._id ? result.order : item) }));
      setFeedback(`${order.reference} updated.`);
      refreshProducts();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await adminRequest('/admin/logout', { method: 'POST' });
      setSession(null);
    } catch (failure) {
      setError(failure.message);
    }
  }

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link className="admin-brand" to="/"><img src="/images/mark.png" alt="" />ZELTEX</Link>
      <nav aria-label="Administration"><button aria-current={tab === 'products' ? 'page' : undefined} onClick={() => { setTab('products'); setFeedback(''); }}><Package size={17} /> Jackets</button><button aria-current={tab === 'orders' ? 'page' : undefined} onClick={() => { setTab('orders'); setFeedback(''); }}><ClipboardList size={17} /> Orders</button></nav>
      <Link to="/" className="admin-store-link">View storefront <ArrowUpRight size={15} /></Link>
    </aside>
    <main className="admin-main">
      <header className="admin-header"><div><p className="eyebrow">Store administration</p><h1>{tab === 'products' ? 'Jackets' : 'Orders'}</h1></div><div className="admin-user"><span>{session.email}</span><button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut size={19} /></button></div></header>
      <div className="admin-tools"><button className="button outlined" onClick={refresh} disabled={loading}><RefreshCw size={15} /> Refresh</button>{tab === 'products' && <button className="button primary" onClick={() => { setEditor(blank); setFeedback(''); }}><Plus size={17} /> Add jacket</button>}</div>
      {feedback && <p className="success-banner" role="status">{feedback}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {tab === 'products' && editor && <ProductEditor key={editor._id || 'new'} record={editor} onClose={() => setEditor(null)} adminRequest={adminRequest} onSave={(product) => {
        setEditor(null);
        setFeedback(`${product.name} saved.`);
        refresh();
        refreshProducts();
      }} />}
      {loading ? <p role="status" className="admin-empty">Loading…</p> : tab === 'products' ? <section className="admin-panel"><div className="panel-heading"><h2>Leather jackets</h2><span>{products.length} {products.length === 1 ? 'jacket' : 'jackets'}</span></div>
        {products.map((product) => <div className="admin-product" key={product._id}><img src={product.image} alt="" /><div><strong>{product.name}</strong><small>{product.cut} · {product.color}</small></div><span>{money(product.price)}</span><span className="admin-stock">{Object.values(product.stock).reduce((sum, stock) => sum + stock, 0)} in stock</span><span className={`status ${product.active ? 'status-processing' : ''}`}>{product.active ? 'Live' : 'Hidden'}</span><button className="quiet-button" onClick={() => { setEditor(product); setFeedback(''); }}>Edit<span className="sr-only"> {product.name}</span></button></div>)}
        {!products.length && !error && <p className="admin-empty"><Box size={17} /> Your catalog is empty.</p>}
      </section> : <Orders records={records.orders} more={records.more} page={page} setPage={setPage} updateOrder={updateOrder} busy={busy} />}
    </main>
  </div>;
}

export default function Admin() {
  const [session, setSession] = useState(undefined);
  useEffect(() => { request('/admin/session').then(setSession).catch(() => setSession(null)); }, []);
  if (session === undefined) return <main className="admin-login" role="status">Opening admin…</main>;
  return session ? <Dashboard session={session} setSession={setSession} /> : <Login onLogin={setSession} />;
}
