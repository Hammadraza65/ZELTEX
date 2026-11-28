import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const ShopContext = createContext();
export const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 2 });
export const money = (cents) => dollars.format(cents / 100);

export async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    ...(options.body && { headers: { 'Content-Type': 'application/json', ...options.headers } }),
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw Object.assign(new Error(result?.error || 'The store is unavailable. Try again shortly.'), { status: response.status });
  return result;
}

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('zeltex-bag'));
    if (Array.isArray(saved)) return saved.filter((item) =>
      typeof item?.slug === 'string' && sizes.includes(item.size) &&
      Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 10).slice(0, 20);
  } catch {
    // Browser storage can be unavailable in private or restricted settings.
  }
  return [];
}

export function ShopProvider({ children }) {
  const [cart, setCart] = useState(readCart);
  const [bagOpen, setBagOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productError, setProductError] = useState('');
  const refreshProducts = useCallback(async () => {
    setLoading(true);
    setProductError('');
    try {
      const result = await request('/products');
      setProducts(result.products);
    } catch (error) {
      setProductError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshProducts(); }, [refreshProducts]);
  useEffect(() => {
    try { localStorage.setItem('zeltex-bag', JSON.stringify(cart)); } catch { /* Keep the in-memory bag available. */ }
  }, [cart]);

  const bag = cart.map((item) => ({ ...item, product: products.find((product) => product.slug === item.slug) }));
  const subtotal = bag.reduce((total, item) => total + (item.product?.price ?? 0) * item.quantity, 0);

  function changeQuantity(slug, size, quantity) {
    setCart((current) => quantity <= 0
      ? current.filter((item) => item.slug !== slug || item.size !== size)
      : current.map((item) => item.slug === slug && item.size === size ? { ...item, quantity } : item));
  }

  function addProduct(product, size) {
    setCart((current) => {
      const index = current.findIndex((item) => item.slug === product.slug && item.size === size);
      if (index === -1) return [...current, { slug: product.slug, size, quantity: 1 }];
      return current.map((item, itemIndex) => itemIndex === index
        ? { ...item, quantity: Math.min(item.quantity + 1, product.stock[size], 10) }
        : item);
    });
    setBagOpen(true);
  }

  return <ShopContext.Provider value={{
    products, loading, productError, refreshProducts, cart, bag, subtotal, bagOpen, setBagOpen, changeQuantity, addProduct,
    clearBag: () => setCart([]),
  }}>{children}</ShopContext.Provider>;
}

export function useShop() {
  return useContext(ShopContext);
}
