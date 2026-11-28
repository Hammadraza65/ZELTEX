import { createHash } from 'node:crypto';
import Stripe from 'stripe';
import { databaseConnection } from './db.js';
import { orderInput, fulfillmentInput, StoreError } from './validation.js';

const currency = 'usd';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shippingFee = (subtotal) => subtotal >= 40000 ? 0 : 1800;
const paymentStates = new Map([
  ['checkout.session.completed', 'paid'],
  ['checkout.session.expired', 'canceled'],
]);

function publicUrl() {
  return process.env.PUBLIC_URL?.replace(/\/$/, '');
}

function stripeClient() {
  return process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && publicUrl()
    ? new Stripe(process.env.STRIPE_SECRET_KEY, { maxNetworkRetries: 1, timeout: 10000 })
    : null;
}

export function storeSettings() {
  return {
    currency,
    shippingCountries: [...new Set((process.env.SHIPPING_COUNTRIES || 'US').split(',').map((value) => value.trim().toUpperCase()).filter((value) => /^[A-Z]{2}$/.test(value)))],
    cod: process.env.COD_ENABLED !== 'false',
    card: Boolean(stripeClient()),
    shippingThreshold: 40000,
    shippingFee: 1800,
  };
}

function publicOrder(order) {
  return { reference: order.reference, total: order.total, status: order.status, method: order.method };
}

async function reserveOrder(input) {
  const { database, client } = await databaseConnection();
  const orders = database.collection('orders');
  const products = database.collection('products');
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const session = client.startSession();
  try {
    return await session.withTransaction(async () => {
      const existing = await orders.findOne({ _id: input.key }, { session });
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new StoreError(409, 'Checkout details changed. Submit the updated order again.');
        return existing;
      }
      const items = [];
      for (const request of input.items) {
        const field = `stock.${request.size}`;
        const product = await products.findOneAndUpdate(
          { slug: request.slug, active: true, [field]: { $gte: request.quantity } },
          { $inc: { [field]: -request.quantity, revision: 1 } },
          { session },
        );
        if (!product) throw new StoreError(409, 'A jacket or size in your bag is no longer available in that quantity.');
        items.push({ ...request, productId: product._id, name: product.name, price: product.price });
      }
      const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const shipping = shippingFee(subtotal);
      const order = {
        _id: input.key,
        reference: `ZT-${input.key.slice(0, 8).toUpperCase()}`,
        fingerprint,
        customer: input.customer,
        items,
        subtotal,
        shipping,
        total: subtotal + shipping,
        method: input.method,
        status: input.method === 'card' ? 'awaiting_payment' : 'processing',
        createdAt: new Date(),
      };
      await orders.insertOne(order, { session });
      return order;
    });
  } finally {
    await session.endSession();
  }
}

async function releaseStock(database, order, session) {
  for (const item of order.items) {
    await database.collection('products').updateOne(
      { _id: item.productId },
      { $inc: { [`stock.${item.size}`]: item.quantity, revision: 1 } },
      { session },
    );
  }
}

async function recordCardState(id, status, sessionId) {
  if (!uuid.test(id ?? '')) return;
  const { database, client } = await databaseConnection();
  const orders = database.collection('orders');
  const session = client.startSession();
  try {
    return await session.withTransaction(async () => {
      const order = await orders.findOne({ _id: id, method: 'card' }, { session });
      if (!order || (order.stripeSessionId && order.stripeSessionId !== sessionId)) return;
      if (order.status !== 'awaiting_payment') return order;
      const updated = await orders.findOneAndUpdate(
        { _id: id },
        { $set: { status, stripeSessionId: sessionId, updatedAt: new Date(), ...(status === 'processing' && { paidAt: new Date() }) } },
        { session, returnDocument: 'after' },
      );
      if (status === 'canceled') await releaseStock(database, order, session);
      return updated;
    });
  } finally {
    await session.endSession();
  }
}

export async function placeOrder(req, res) {
  const input = orderInput.parse(req.body);
  const settings = storeSettings();
  if (!settings.shippingCountries.includes(input.customer.country)) throw new StoreError(400, 'Delivery is unavailable in that country.');
  const stripe = stripeClient();
  if ((input.method === 'cod' && !settings.cod) || (input.method === 'card' && !stripe)) {
    throw new StoreError(400, 'Choose an available payment method.');
  }
  const order = await reserveOrder(input);
  if (order.status === 'canceled') throw new StoreError(409, 'This checkout expired. Change an order detail to start a new checkout.');
  if (order.method === 'cod' || order.status !== 'awaiting_payment') return res.json({ order: publicOrder(order) });

  const expiresAt = Math.floor(order.createdAt.getTime() / 1000) + 3600;
  if (!order.stripeSessionId && expiresAt - Date.now() / 1000 < 31 * 60) {
    throw new StoreError(409, 'This checkout can no longer be resumed. Change an order detail to start a new checkout.');
  }
  const checkout = order.stripeSessionId
    ? await stripe.checkout.sessions.retrieve(order.stripeSessionId)
    : await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: order.customer.email,
      metadata: { orderId: order._id },
      expires_at: expiresAt,
      line_items: [
        ...order.items.map((item) => ({
          quantity: item.quantity,
          price_data: { currency, unit_amount: item.price, product_data: { name: `${item.name} / ${item.size}` } },
        })),
        ...(order.shipping ? [{ quantity: 1, price_data: { currency, unit_amount: order.shipping, product_data: { name: 'Shipping' } } }] : []),
      ],
      success_url: `${publicUrl()}/order-confirmation?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicUrl()}/checkout`,
    }, { idempotencyKey: order._id });

  if (checkout.payment_status === 'paid') {
    const updated = await recordCardState(order._id, 'processing', checkout.id);
    return res.json({ order: publicOrder(updated) });
  }
  if (checkout.status === 'expired') {
    await recordCardState(order._id, 'canceled', checkout.id);
    throw new StoreError(409, 'This checkout expired. Change an order detail to start a new checkout.');
  }
  const { database } = await databaseConnection();
  await database.collection('orders').updateOne({ _id: order._id }, { $set: { stripeSessionId: checkout.id } });
  res.json({ url: checkout.url });
}

export async function stripeWebhook(req, res) {
  const stripe = stripeClient();
  if (!stripe) throw new StoreError(503, 'Card payments are unavailable.');
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new StoreError(400, 'Invalid webhook signature.');
  }
  const state = paymentStates.get(event.type);
  const checkout = event.data.object;
  if (state === 'canceled' || (state === 'paid' && checkout.payment_status === 'paid')) {
    await recordCardState(checkout.metadata?.orderId, state === 'paid' ? 'processing' : 'canceled', checkout.id);
  }
  res.json({ received: true });
}

export async function verifyPayment(req, res) {
  const id = req.query.session_id;
  if (typeof id !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]{15,200}$/.test(id)) throw new StoreError(400, 'The payment reference is invalid.');
  const stripe = stripeClient();
  if (!stripe) throw new StoreError(503, 'Card payments are unavailable.');
  const checkout = await stripe.checkout.sessions.retrieve(id);
  if (checkout.payment_status !== 'paid') throw new StoreError(409, 'Payment is still pending.');
  const order = await recordCardState(checkout.metadata?.orderId, 'processing', checkout.id);
  if (!order) throw new StoreError(404, 'Order not found.');
  res.json({ order: publicOrder(order) });
}

export async function updateFulfillment(req, res) {
  const { id } = req.params;
  const { status } = fulfillmentInput.parse(req.body);
  if (!uuid.test(id)) throw new StoreError(404, 'Order not found.');
  const { database, client } = await databaseConnection();
  const orders = database.collection('orders');
  const session = client.startSession();
  try {
    const updated = await session.withTransaction(async () => {
      const order = await orders.findOne({ _id: id }, { session });
      if (!order) throw new StoreError(404, 'Order not found.');
      if (order.status === status) return order;
      const cancelCod = status === 'canceled' && order.method === 'cod' && order.status === 'processing';
      const cancelUnstartedCard = status === 'canceled' && order.method === 'card' &&
        order.status === 'awaiting_payment' && !order.stripeSessionId && Date.now() - order.createdAt.getTime() >= 3600000;
      const allowed = (status === 'shipped' && order.status === 'processing') ||
        (status === 'delivered' && order.status === 'shipped') || cancelCod || cancelUnstartedCard;
      if (!allowed) throw new StoreError(409, 'This order cannot be moved to that status.');
      if (status === 'canceled') await releaseStock(database, order, session);
      return orders.findOneAndUpdate(
        { _id: id }, { $set: { status, updatedAt: new Date() } }, { session, returnDocument: 'after' },
      );
    });
    res.json({ order: updated });
  } finally {
    await session.endSession();
  }
}
