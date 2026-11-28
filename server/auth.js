import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { databaseConnection } from './db.js';
import { credentials, StoreError } from './validation.js';

const cookieName = 'zeltex_admin';
const ttl = 8 * 60 * 60 * 1000;
const windowMs = 15 * 60 * 1000;
const digest = (value) => createHash('sha256').update(value).digest();
const hash = (value) => digest(value).toString('hex');

function cookieSettings() {
  return { httpOnly: true, sameSite: 'lax', secure: Boolean(process.env.VERCEL || process.env.PUBLIC_URL?.startsWith('https://')), path: '/api' };
}

export async function login(req, res) {
  const candidate = credentials.parse(req.body);
  const { database } = await databaseConnection();
  const password = process.env.ADMIN_PASSWORD;
  const email = (process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase();
  if (!password) throw new StoreError(503, 'Admin access has not been configured.');
  const id = hash(`${req.ip}:${Math.floor(Date.now() / windowMs)}`);
  const attempts = await database.collection('loginLimits').findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + windowMs) } },
    { upsert: true, returnDocument: 'after' },
  );
  if (attempts.count > 12) throw new StoreError(429, 'Too many attempts. Try again in 15 minutes.');
  const passwordMatches = timingSafeEqual(digest(candidate.password), digest(password));
  if (!passwordMatches || candidate.email !== email) throw new StoreError(401, 'Email or password is incorrect.');
  const token = randomBytes(32).toString('hex');
  const sessions = database.collection('sessions');
  const previous = req.cookies[cookieName];
  if (previous) await sessions.deleteOne({ _id: hash(previous) });
  await sessions.insertOne({ _id: hash(token), email, expiresAt: new Date(Date.now() + ttl) });
  await database.collection('loginLimits').deleteOne({ _id: id });
  res.cookie(cookieName, token, { ...cookieSettings(), maxAge: ttl }).json({ email });
}

export async function requireAdmin(req, res, next) {
  const token = req.cookies[cookieName];
  if (!token) throw new StoreError(401, 'Sign in to access the dashboard.');
  const { database } = await databaseConnection();
  const session = await database.collection('sessions').findOne({ _id: hash(token), expiresAt: { $gt: new Date() } });
  if (!session) throw new StoreError(401, 'Your session has ended. Sign in again.');
  res.locals.admin = session;
  next();
}

export async function logout(req, res) {
  const { database } = await databaseConnection();
  await database.collection('sessions').deleteOne({ _id: res.locals.admin._id });
  res.clearCookie(cookieName, cookieSettings()).status(204).end();
}
