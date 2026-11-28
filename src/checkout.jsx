import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, CreditCard, PackageCheck } from 'lucide-react';
import { money, request, useShop } from './shop.jsx';

const displayCountry = new Intl.DisplayNames(['en'], { type: 'region' });

function CheckoutSummary({ bag, subtotal, shipping }) {
  return (
    <aside className="order-summary">
      <h2>Order summary</h2>
      {bag.map(({ slug, size, quantity, product }) => <div className={product ? 'summary-item' : 'summary-item unavailable'} key={`${slug}:${size}`}>
        {product && <img src={product.image} alt="" />}
        <div><strong>{product?.name ?? 'Unavailable jacket'}</strong><small>{size} · Qty {quantity}</small></div>
        {product && <span>{money(product.price * quantity)}</span>}
      </div>)}
      <dl className="totals"><div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div><div><dt>Delivery</dt><dd>{shipping === 0 ? 'Included' : money(shipping)}</dd></div><div><dt>Total <small>USD</small></dt><dd>{money(subtotal + shipping)}</dd></div></dl>
    </aside>
  );
}

function Field({ label, name, autoComplete, type = 'text', maxLength }) {
  return <label>{label}<input name={name} autoComplete={autoComplete} type={type} maxLength={maxLength} required /></label>;
}

function CheckoutForm({ settings }) {
  const { bag, cart, subtotal, loading, productError, clearBag, refreshProducts, setBagOpen } = useShop();
  const [method, setMethod] = useState(settings.card ? 'card' : 'cod');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const previous = useRef(null);
  const navigate = useNavigate();
  const shipping = subtotal >= settings.shippingThreshold ? 0 : settings.shippingFee;
  const unavailable = bag.some(({ product, quantity, size }) => !product || product.stock[size] < quantity);

  async function submit(event) {
    event.preventDefault();
    const customer = Object.fromEntries(new FormData(event.currentTarget));
    const payload = { customer, method, items: cart };
    const fingerprint = JSON.stringify(payload);
    const key = previous.current?.fingerprint === fingerprint ? previous.current.key : crypto.randomUUID();
    previous.current = { fingerprint, key };
    setPending(true);
    setError('');
    try {
      const result = await request('/orders', { method: 'POST', body: JSON.stringify({ ...payload, key }) });
      if (result.url) return window.location.assign(result.url);
      clearBag();
      refreshProducts();
      navigate('/order-confirmation', { state: { order: result.order }, replace: true });
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) refreshProducts();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="checkout-grid">
      <form className="checkout-form" onSubmit={submit}>
        <section><h2>Contact</h2><div className="form-grid">
          <Field label="Email" name="email" autoComplete="email" type="email" maxLength={254} />
          <Field label="Phone" name="phone" autoComplete="tel" type="tel" maxLength={30} />
        </div></section>
        <section><h2>Delivery address</h2><div className="form-grid">
          <Field label="Full name" name="name" autoComplete="name" maxLength={100} />
          <label>Country<select name="country" autoComplete="country" required>{settings.shippingCountries.map((code) => <option key={code} value={code}>{displayCountry.of(code)}</option>)}</select></label>
          <div className="field-wide"><Field label="Street address" name="address" autoComplete="street-address" maxLength={160} /></div>
          <Field label="City" name="city" autoComplete="address-level2" maxLength={80} />
          <Field label="State or region" name="region" autoComplete="address-level1" maxLength={80} />
          <Field label="ZIP or postal code" name="postalCode" autoComplete="postal-code" maxLength={24} />
        </div></section>
        <section><h2>Payment</h2><div className="payment-options">
          {settings.card && <label><input type="radio" checked={method === 'card'} onChange={() => setMethod('card')} name="payment" /><CreditCard size={20} /><span>Credit or debit card<small>Continue to Stripe’s secure checkout.</small></span></label>}
          {settings.cod && <label><input type="radio" checked={method === 'cod'} onChange={() => setMethod('cod')} name="payment" /><PackageCheck size={20} /><span>Cash on delivery<small>Pay when your jacket arrives.</small></span></label>}
        </div></section>
        {productError && <p className="error" role="alert">{productError}</p>}
        {!loading && unavailable && <p className="error" role="alert">An item in your bag is unavailable. <button type="button" className="quiet-button" onClick={() => setBagOpen(true)}>Review your bag</button></p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary full" disabled={pending || loading || unavailable || Boolean(productError)}>{pending ? 'Submitting…' : method === 'card' ? 'Continue to payment' : `Place order · ${money(subtotal + shipping)}`}</button>
      </form>
      <CheckoutSummary bag={bag} subtotal={subtotal} shipping={shipping} />
    </div>
  );
}

export function CheckoutPage() {
  const { cart } = useShop();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');

  function loadSettings() {
    setError('');
    request('/settings').then(setSettings).catch((failure) => setError(failure.message));
  }
  useEffect(loadSettings, []);

  return (
    <main id="main" className="layout checkout-page">
      <Link className="back-link" to="/#collection"><ChevronLeft size={16} /> Back to collection</Link>
      <h1>Checkout.</h1>
      {!cart.length ? <div className="message"><p>Your bag is empty.</p><Link className="button primary" to="/#collection">Shop jackets</Link></div>
        : error ? <div className="message" role="alert">{error} <button className="quiet-button" onClick={loadSettings}>Try again</button></div>
        : !settings ? <p role="status">Loading checkout…</p>
        : (!settings.card && !settings.cod) || !settings.shippingCountries.length ? <p className="message">Checkout is currently unavailable.</p>
        : <CheckoutForm settings={settings} />}
    </main>
  );
}

export function ConfirmationPage() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const session = params.get('session_id');
  const { clearBag, refreshProducts } = useShop();
  const [order, setOrder] = useState(state?.order);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    let live = true;
    request(`/orders/payment?session_id=${encodeURIComponent(session)}`)
      .then((result) => {
        if (!live) return;
        setOrder(result.order);
        clearBag();
        refreshProducts();
      })
      .catch((failure) => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [session]);

  return <main className="layout page-message confirmation" id="main">
    {order ? <><span className="confirmation-mark"><Check size={25} /></span><h1>Order received.</h1><p>Order <strong>{order.reference}</strong> · {money(order.total)}</p><p>{order.method === 'cod' ? 'Payment is due on delivery.' : 'Your payment has been confirmed.'}</p></>
      : error ? <><h1>Payment status unavailable.</h1><p role="alert">{error}</p></>
      : session ? <p role="status">Confirming your payment…</p>
      : <><h1>Order confirmation.</h1><p>Order details appear here after checkout.</p></>}
    <Link className="button primary" to="/#collection">Return to the collection</Link>
  </main>;
}
