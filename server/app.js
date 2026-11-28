import express from 'express';
import cookieParser from 'cookie-parser';
import { ObjectId } from 'mongodb';
import { ZodError } from 'zod';
import { login, logout, requireAdmin } from './auth.js';
import { databaseConnection } from './db.js';
import { productInput, StoreError } from './validation.js';
import { placeOrder, storeSettings, stripeWebhook, updateFulfillment, verifyPayment } from './orders.js';

const app = express();
app.disable('x-powered-by');
if (process.env.VERCEL) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '96kb' }), stripeWebhook);
app.use(express.json({ limit: '48kb' }), cookieParser());
app.use((req, _res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.get('origin');
  const host = req.get('host');
  const expected = new Set([
    process.env.PUBLIC_URL?.replace(/\/$/, ''),
    process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
    host && `${process.env.VERCEL ? 'https' : req.protocol}://${host}`,
  ]);
  if (req.get('sec-fetch-site') === 'cross-site' || (origin && !expected.has(origin))) {
    throw new StoreError(403, 'Open ZELTEX directly to complete this action.');
  }
  next();
});

const router = express.Router();
router.get('/settings', (_req, res) => res.json(storeSettings()));
router.get('/products', async (_req, res) => {
  const { database } = await databaseConnection();
  const products = await database.collection('products').find({ active: true })
    .sort({ position: 1, name: 1 }).project({ _id: 0, revision: 0, active: 0, createdAt: 0, updatedAt: 0 }).toArray();
  res.json({ products });
});
router.post('/orders', placeOrder);
router.get('/orders/payment', verifyPayment);

router.post('/admin/login', login);
router.use('/admin', requireAdmin);
router.get('/admin/session', (_req, res) => res.json({ email: res.locals.admin.email }));
router.post('/admin/logout', logout);
router.get('/admin/products', async (_req, res) => {
  const { database } = await databaseConnection();
  const products = await database.collection('products').find().sort({ position: 1, name: 1 }).toArray();
  res.json({ products });
});
router.post('/admin/products', async (req, res) => {
  const { database } = await databaseConnection();
  const { revision: _revision, ...product } = productInput.parse(req.body);
  const record = { ...product, revision: 0, createdAt: new Date() };
  const result = await database.collection('products').insertOne(record);
  res.status(201).json({ product: { ...record, _id: result.insertedId } });
});
router.patch('/admin/products/:id', async (req, res) => {
  const { id } = req.params;
  if (!ObjectId.isValid(id)) throw new StoreError(404, 'Jacket not found.');
  const { revision, ...product } = productInput.parse(req.body);
  if (revision === undefined) throw new StoreError(400, 'Reload the jacket before saving.');
  const { database } = await databaseConnection();
  const updated = await database.collection('products').findOneAndUpdate(
    { _id: new ObjectId(id), revision },
    { $set: { ...product, updatedAt: new Date() }, $inc: { revision: 1 } },
    { returnDocument: 'after' },
  );
  if (!updated) throw new StoreError(409, 'Inventory or jacket details changed. Reload before editing.');
  res.json({ product: updated });
});
router.get('/admin/orders', async (req, res) => {
  const { database } = await databaseConnection();
  const page = typeof req.query.page === 'string' ? Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1)) : 1;
  const records = await database.collection('orders').find().sort({ createdAt: -1 }).skip((page - 1) * 30).limit(31)
    .project({ fingerprint: 0 }).toArray();
  res.json({ orders: records.slice(0, 30), page, more: records.length > 30 });
});
router.patch('/admin/orders/:id', updateFulfillment);

app.use('/api', router);
app.use((_req, res) => res.status(404).json({ error: 'That endpoint does not exist.' }));
app.use((error, _req, res, _next) => {
  if (error instanceof StoreError) return res.status(error.status).json({ error: error.message });
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const field = issue.path.join(' / ');
    return res.status(400).json({ error: field ? `${field} — ${issue.message}` : issue.message });
  }
  if (error.code === 11000) return res.status(409).json({ error: 'This entry already exists. Refresh and try again.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  console.error('ZELTEX API error', error.name, error.code || error.type || '');
  res.status(500).json({ error: 'The store could not complete that request. Please try again.' });
});

export default app;
