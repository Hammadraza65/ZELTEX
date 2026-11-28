import { catalog } from './catalog.js';
import { databaseConnection, closeDatabase } from './db.js';

try {
  const { database } = await databaseConnection();
  const result = await database.collection('products').bulkWrite(catalog.map((product) => ({
    updateOne: {
      filter: { slug: product.slug },
      update: { $setOnInsert: { ...product, revision: 0, createdAt: new Date() } },
      upsert: true,
    },
  })));
  console.log(`Catalog ready. ${result.upsertedCount} jackets added.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
