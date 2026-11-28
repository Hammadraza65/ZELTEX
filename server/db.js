import 'dotenv/config';
import { MongoClient } from 'mongodb';

let connection;
let client;

async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI must be set');
  client = new MongoClient(process.env.MONGODB_URI, {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB || 'zeltex');
    await Promise.all([
      database.collection('products').createIndex({ slug: 1 }, { unique: true }),
      database.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      database.collection('loginLimits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      database.collection('orders').createIndex({ createdAt: -1 }),
    ]);
    return { database, client };
  } catch (error) {
    await client.close().catch(() => {});
    throw error;
  }
}

export function databaseConnection() {
  connection ??= connect().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function closeDatabase() {
  await client?.close();
}
