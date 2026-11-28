import React, { lazy, Suspense, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Box, ChevronLeft, ShoppingBag } from 'lucide-react';
import { jacketModels } from '../shared/jacket-models.js';
import { money, sizes, useShop } from './shop.jsx';

const JacketViewer = lazy(() => import('./viewer.jsx'));
const chest = ['32–34', '35–37', '38–40', '41–43', '44–46', '47–49'];

function ProductUnavailable() {
  const { loading, productError, refreshProducts } = useShop();
  if (loading) return <main className="layout page-message" id="main" role="status">Loading jackets…</main>;
  if (productError) return <main className="layout page-message" id="main"><h1>Collection unavailable.</h1><p>{productError}</p><button className="button primary" onClick={refreshProducts}>Try again</button></main>;
  return <main className="layout page-message" id="main"><h1>Jacket unavailable.</h1><Link className="button primary" to="/#collection">Explore the collection</Link></main>;
}

function ProductDetails({ product }) {
  const [size, setSize] = useState('');
  const { addProduct, cart } = useShop();
  const available = size && Number(product.stock[size]) > 0;
  const quantity = cart.find((item) => item.slug === product.slug && item.size === size)?.quantity ?? 0;
  const limit = available && quantity >= Math.min(product.stock[size], 10);
  return (
    <div className="product-spec">
      <p className="eyebrow eyebrow-line">{product.cut} jacket</p>
      <h1>{product.name}</h1><p className="detail-price">{money(product.price)}</p>
      <p className="description">{product.description}</p>
      <div className="color-line"><span className="swatch" style={{ backgroundColor: product.tone }} />{product.color}</div>
      <fieldset className="size-field"><legend>Select size</legend><div className="size-options">{sizes.map((value) => <label key={value} className={!product.stock[value] ? 'sold-out' : ''}><input type="radio" name="size" value={value} checked={size === value} disabled={!product.stock[value]} onChange={() => setSize(value)} /><span>{value}</span></label>)}</div></fieldset>
      <button className="button primary full add-button" disabled={!available || limit} onClick={() => addProduct(product, size)}><ShoppingBag size={18} />{limit ? 'Maximum quantity in bag' : 'Add to bag'}</button>
      <Link className="button outlined full" to={`/studio?jacket=${product.slug}`}><Box size={17} /> View in 3D</Link>
      <details><summary>Jacket details</summary><p>{product.details}</p></details>
      <details><summary>Size guide</summary><p>Measure around the fullest part of your chest. Ranges are body measurements in inches.</p><table className="size-chart"><tbody><tr><th>Size</th>{sizes.map((value) => <th key={value}>{value}</th>)}</tr><tr><th>Chest</th>{chest.map((value) => <td key={value}>{value}</td>)}</tr></tbody></table></details>
    </div>
  );
}

export function ProductPage() {
  const { slug } = useParams();
  const { products } = useShop();
  const product = products.find((item) => item.slug === slug);
  if (!product) return <ProductUnavailable />;
  return (
    <main className="layout detail-page" id="main">
      <Link className="back-link" to="/#collection"><ChevronLeft size={16} /> All jackets</Link>
      <div className="detail-grid">
        <div className="detail-image"><img src={product.image} alt={`${product.name} in ${product.color}`} width="512" height="780" /></div>
        <ProductDetails key={product.slug} product={product} />
      </div>
    </main>
  );
}

export function StudioPage() {
  const [params, setParams] = useSearchParams();
  const { products, loading, productError, refreshProducts } = useShop();
  const hasListings = products.length > 0;
  const jackets = hasListings ? products : jacketModels;
  const product = jackets.find((item) => item.slug === params.get('jacket')) ?? jackets[0];
  return (
    <main className="layout studio-page" id="main">
      <Link className="back-link" to="/#collection"><ChevronLeft size={16} /> The collection</Link>
      <div className="studio-heading"><p className="eyebrow eyebrow-line">Three-dimensional view</p><h1>3D Studio.</h1></div>
      <div className="studio-grid">
        <Suspense fallback={<div className="jacket-viewer viewer-placeholder" role="status">Opening the 3D studio…</div>}><JacketViewer key={product.slug} product={product} /></Suspense>
        <aside className="studio-aside">
          <label htmlFor="studio-jacket">Choose a jacket</label>
          <select id="studio-jacket" value={product.slug} onChange={(event) => setParams({ jacket: event.target.value }, { preventScrollReset: true })}>{jackets.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select>
          <h2>{product.name}</h2>
          <div className="color-line"><span className="swatch" style={{ backgroundColor: product.tone }} />{product.color} · {product.cut}</div>
          <p>{product.description}</p>
          <p className="studio-note">Illustrative 3D model. Drag to rotate and scroll or pinch to zoom.</p>
          {hasListings && <Link className="button primary full" to={`/jackets/${product.slug}`}>View jacket and sizes</Link>}
          {!hasListings && <div>
            <p className="studio-note" role="status">{loading
              ? 'Loading store listings. You can explore the sample jackets now.'
              : productError ? 'The store catalog is temporarily unavailable. These jackets are studio samples.'
                : 'These jackets are studio samples. The store has no live listings yet.'}</p>
            {productError && <button className="quiet-button" onClick={refreshProducts}>Retry catalog</button>}
          </div>}
        </aside>
      </div>
    </main>
  );
}
