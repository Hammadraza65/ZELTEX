import { z } from 'zod';
import { cuts, sizes } from './catalog.js';

const text = (min, max) => z.string().trim().min(min).max(max);
const slug = z.string().max(70).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const quantity = z.number().int().min(1).max(10);
const image = text(1, 500).refine((value) => {
  if (/^\/images\/[a-z0-9-]+\.(png|webp|jpg|jpeg)$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Choose a local catalog image or an HTTPS image URL.');

export const credentials = z.object({
  email: z.email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(512),
});

export const productInput = z.object({
  slug,
  name: text(2, 90),
  cut: z.enum(cuts),
  color: text(2, 40),
  tone: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  price: z.number().int().min(100).max(10000000),
  image,
  description: text(12, 1300),
  details: text(12, 1300),
  stock: z.record(z.enum(sizes), z.number().int().min(0).max(9999)),
  active: z.boolean(),
  position: z.number().int().min(0).max(999),
  revision: z.number().int().nonnegative().optional(),
});

export const orderInput = z.object({
  key: z.uuid(),
  method: z.enum(['cod', 'card']),
  items: z.array(z.object({ slug, size: z.enum(sizes), quantity })).min(1).max(20),
  customer: z.object({
    name: text(2, 100),
    email: z.email().max(254),
    phone: text(5, 30),
    address: text(4, 160),
    city: text(2, 80),
    region: text(1, 80),
    postalCode: text(2, 24),
    country: z.string().regex(/^[A-Z]{2}$/),
  }),
}).superRefine(({ items }, ctx) => {
  if (new Set(items.map((item) => `${item.slug}:${item.size}`)).size !== items.length) {
    ctx.addIssue({ code: 'custom', path: ['items'], message: 'Combine duplicate items.' });
  }
});

export const fulfillmentInput = z.object({ status: z.enum(['shipped', 'delivered', 'canceled']) });

export class StoreError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
