import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Box, ChevronRight, Menu, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { ShopProvider, useShop, money } from './shop.jsx';
import { ProductPage, StudioPage } from './product.jsx';
import { CheckoutPage, ConfirmationPage } from './checkout.jsx';
import './styles.css';

const Admin = lazy(() => import('./admin.jsx'));

function Wordmark() {
  return <Link className="wordmark" to="/" aria-label="ZELTEX home"><img src="/images/mark.png" alt="" width="26" height="26" /><span>ZELTEX</span></Link>;
}

function ScrollToPage() {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    if (hash) {
      requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash, key]);
  return null;
}

function Dialog({ open, close, className, label, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} aria-label={label} onCancel={close} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }}>
      {children}
    </dialog>
  );
}

function SearchDialog({ open, close }) {
  const [query, setQuery] = useState('');
  const { products, productError } = useShop();
  const found = products.filter((product) => `${product.name} ${product.cut} ${product.color}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Dialog open={open} close={close} className="search-dialog" label="Search jackets">
      <div className="dialog-title"><h2>Search</h2><button className="icon-button" onClick={close} aria-label="Close search"><X /></button></div>
      <label className="search-input"><Search size={19} /><input type="search" value={query} autoFocus placeholder="Find a jacket" onChange={(event) => setQuery(event.target.value)} aria-label="Find a jacket" /></label>
      <div className="search-results">
        {productError && <p role="alert">{productError}</p>}
        {found.map((product) => <Link key={product.slug} className="search-item" to={`/jackets/${product.slug}`} onClick={close}>
          <img src={product.image} alt="" /><span>{product.name}<small>{product.cut} · {product.color}</small></span><ChevronRight size={16} />
        </Link>)}
        {!found.length && !productError && <p className="muted">No jackets match your search.</p>}
      </div>
    </Dialog>
  );
}

function BagDialog({ open, close }) {
  const { bag, cart, changeQuantity, subtotal } = useShop();
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  return (
    <Dialog open={open} close={close} className="bag-dialog" label="Shopping bag">
      <div className="dialog-title"><h2>Your bag <span>({count})</span></h2><button className="icon-button" onClick={close} aria-label="Close bag"><X /></button></div>
      {!bag.length && <div className="empty-bag"><ShoppingBag size={33} strokeWidth={1.25} /><p>Your bag is empty.</p><Link to="/#collection" onClick={close} className="button primary">Explore jackets</Link></div>}
      {bag.length > 0 && <>
        <div className="bag-items">{bag.map(({ slug, size, quantity, product }) => (
          <div className="bag-item" key={`${slug}:${size}`}>
            {product && <img src={product.image} alt="" />}
            <div className="bag-item-main"><strong>{product?.name ?? 'Unavailable jacket'}</strong><span>{size}{product && ` · ${product.color}`}</span>
              <div className="quantity"><button aria-label={`Decrease ${product?.name ?? 'jacket'} quantity`} onClick={() => changeQuantity(slug, size, quantity - 1)}><Minus size={14} /></button><span>{quantity}</span><button aria-label={`Increase ${product?.name ?? 'jacket'} quantity`} disabled={!product || quantity >= Math.min(product.stock[size], 10)} onClick={() => changeQuantity(slug, size, quantity + 1)}><Plus size={14} /></button></div>
              <button className="quiet-button" onClick={() => changeQuantity(slug, size, 0)}>Remove</button>
            </div>
            {product && <span className="bag-price">{money(product.price * quantity)}</span>}
          </div>
        ))}</div>
        <div className="bag-total"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><p>Shipping calculated at checkout.</p><Link to="/checkout" className="button primary full" onClick={close}>Checkout</Link></div>
      </>}
    </Dialog>
  );
}

function Header() {
  const { cart, bagOpen, setBagOpen } = useShop();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  return (
    <>
      <header className="site-header">
        <div className="layout header-inner">
          <Wordmark />
          <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
            <Link to="/#collection" onClick={() => setMenuOpen(false)}>Collection</Link>
            <Link to="/#craft" onClick={() => setMenuOpen(false)}>Craftsmanship</Link>
            <Link to="/studio" onClick={() => setMenuOpen(false)}>3D Studio</Link>
          </nav>
          <div className="header-actions">
            <button className="icon-button" onClick={() => setSearchOpen(true)} aria-label="Search jackets"><Search size={19} /></button>
            <button className="icon-button shopping-control" onClick={() => setBagOpen(true)} aria-label={`Shopping bag, ${count} items`}><ShoppingBag size={19} /><span aria-hidden="true">{count}</span></button>
            <button className="icon-button menu-control" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
      </header>
      <SearchDialog open={searchOpen} close={() => setSearchOpen(false)} />
      <BagDialog open={bagOpen} close={() => setBagOpen(false)} />
    </>
  );
}

const cutValues = ['All Jackets', 'Biker', 'Bomber', 'Racer'];

function ProductCard({ product }) {
  return (
    <article className="product-card">
      <div className="card-image-wrap">
        <Link className="card-photo" to={`/jackets/${product.slug}`} aria-label={`View ${product.name}`}><img src={product.image} alt={`${product.color} leather ${product.cut.toLowerCase()} jacket`} width="512" height="780" loading="lazy" /></Link>
        <Link className="card-studio" to={`/studio?jacket=${product.slug}`} aria-label={`View ${product.name} in 3D`}><Box size={15} /><span>3D</span></Link>
      </div>
      <div className="card-details">
        <div><Link to={`/jackets/${product.slug}`}><h3>{product.name}</h3></Link><p>{product.cut} <span>·</span> {product.color}</p></div>
        <strong>{money(product.price)}</strong>
      </div>
    </article>
  );
}

function Home() {
  const [cut, setCut] = useState(cutValues[0]);
  const { products, loading, productError, refreshProducts } = useShop();
  const jackets = cut === cutValues[0] ? products : products.filter((product) => product.cut === cut);
  const monarch = products.find((product) => product.slug === 'the-monarch');
  return (
    <main id="main">
      <section className="hero">
        <picture className="hero-picture"><img src="/images/hero.webp" alt="Black leather biker jacket worn in an atelier campaign" width="1536" height="1024" fetchPriority="high" /></picture>
        <div className="hero-shade" />
        <div className="layout hero-inner">
          <div className="hero-copy">
            <p className="eyebrow eyebrow-line">The Leather Atelier</p>
            <h1>Leather,<br /><em>in its element.</em></h1>
            <p className="hero-description">Three signature silhouettes. A singular devotion to leather.</p>
            <div className="hero-buttons">
              <Link className="button primary" to="/#collection">Shop the collection</Link>
              <Link className="button studio-link" to="/studio"><Box size={17} /> Explore in 3D</Link>
            </div>
          </div>
          <div className="hero-foot">
            <Link className="scroll-cue" to="/#collection"><ArrowDown size={15} /><span>Scroll to explore</span></Link>
            {monarch && <Link className="hero-caption" to="/jackets/the-monarch"><span>The Monarch</span><small>Obsidian · Biker</small></Link>}
          </div>
        </div>
      </section>
      <section id="collection" className="collection layout">
        <div className="collection-head">
          <div><p className="eyebrow eyebrow-line">The Collection</p><h2>Signature jackets.</h2></div>
          <div className="filters" aria-label="Filter jackets">{cutValues.map((value) => <button key={value} aria-pressed={cut === value} onClick={() => setCut(value)}>{value}</button>)}</div>
        </div>
        {loading && <p className="message" role="status">Loading the collection…</p>}
        {productError && <div className="message" role="alert">{productError} <button className="quiet-button" onClick={refreshProducts}>Try again</button></div>}
        {!loading && !productError && !jackets.length && <p className="message">No jackets are available in this collection.</p>}
        <div className="product-grid">{jackets.map((product) => <ProductCard key={product.slug} product={product} />)}</div>
      </section>
      <section id="craft" className="craft">
        <div className="layout craft-inner">
          <img src="/images/craft.webp" width="1040" height="693" alt="A close look at the grain, stitched seam and metal hardware of black leather" loading="lazy" />
          <div className="craft-copy"><p className="eyebrow eyebrow-line">Craftsmanship</p><h2>Character in<br /><em>every detail.</em></h2><p>From a double rider’s asymmetric zip to a racer’s close-cut collar, every detail changes how a jacket sits and moves. Step into the studio for a closer look.</p><Link className="button outlined" to="/studio"><Box size={17} /> Visit the 3D Studio</Link></div>
        </div>
      </section>
    </main>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="layout footer-inner">
        <Wordmark />
        <nav aria-label="Footer navigation"><Link to="/#collection">Collection</Link><Link to="/#craft">Craftsmanship</Link><Link to="/studio">3D Studio</Link><Link to="/admin">Admin <ArrowUpRight size={13} /></Link></nav>
        <p>© {new Date().getFullYear()} ZELTEX</p>
      </div>
    </footer>
  );
}

function Storefront() {
  return <><a className="skip-link" href="#main">Skip to content</a><Header /><Routes>
    <Route index element={<Home />} />
    <Route path="/jackets/:slug" element={<ProductPage />} />
    <Route path="/studio" element={<StudioPage />} />
    <Route path="/checkout" element={<CheckoutPage />} />
    <Route path="/order-confirmation" element={<ConfirmationPage />} />
    <Route path="*" element={<main id="main" className="layout page-message"><h1>Page unavailable.</h1><Link className="button primary" to="/">Back to ZELTEX</Link></main>} />
  </Routes><Footer /></>;
}

function App() {
  return <BrowserRouter><ScrollToPage /><ShopProvider><Routes>
    <Route path="/admin/*" element={<Suspense fallback={<main className="layout page-message">Opening admin…</main>}><Admin /></Suspense>} />
    <Route path="*" element={<Storefront />} />
  </Routes></ShopProvider></BrowserRouter>;
}

createRoot(document.getElementById('root')).render(<App />);
