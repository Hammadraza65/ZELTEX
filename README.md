# ZELTEX

A leather-jacket storefront and administration dashboard built with MongoDB, Express, React, Node.js, Vite, and Three.js.

The storefront includes a searchable catalog, jacket details, size selection, a persistent shopping bag, and checkout. The 3D studio renders an illustrative model for each of the three silhouettes and supports drag rotation, pinch/scroll zoom, and labeled view controls. The dashboard at `/admin` manages jacket listings, size-level inventory, and order fulfillment.

## Run locally

Use Node.js 22 and a MongoDB replica set or MongoDB Atlas. Checkout uses MongoDB transactions for orders and inventory.

```sh
npm ci
cp .env.example .env
```

Set `MONGODB_URI` and `ADMIN_PASSWORD` in `.env`. The starter admin email is `admin@gmail.com`; change it with `ADMIN_EMAIL`. Start the store with:

```sh
npm run seed
npm run dev
```

Open `http://localhost:3000` for the storefront and `http://localhost:3000/admin` for the dashboard. The catalog seed inserts missing starter jackets and preserves existing product edits. Use `npm run build` to create the frontend distribution and `npm start` to serve that distribution with the API locally.

## Deploy to Vercel

1. Import this repository into Vercel. Use the Vite preset, Node.js 22, and the repository root. The tracked configuration routes storefront links to the React app and API calls to a Node function that serves Express.
2. Create a MongoDB Atlas database user with read/write access to your store database. Configure Atlas network access for your Vercel runtime, and set the Atlas connection string as `MONGODB_URI`. Set `MONGODB_DB` if you want a database name other than `zeltex`. Use a separate database for preview deployments.
3. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Vercel's server-side environment variables. Use a unique password for the deployed dashboard. Set `PUBLIC_URL` to the deployment's HTTPS origin for Stripe checkout.
4. Deploy, run `npm run seed` with the same MongoDB settings, and visit `/admin`. Review the sample photos, size guide, prices, and inventory before accepting orders. The starter catalog uses generated campaign and product imagery and illustrative 3D models.
5. Configure `SHIPPING_COUNTRIES` as comma-separated ISO country codes and change `COD_ENABLED` to `false` if you want to disable cash on delivery. The starter configuration uses USD, US delivery, and an $18 fee on orders below $400. Adjust the shipping rules in `server/orders.js` to match the business.

### Enable card checkout

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Vercel. Register the public HTTPS endpoint `/api/stripe/webhook` in Stripe for `checkout.session.completed` and `checkout.session.expired` events. Run a test-mode checkout and confirm the order changes to Processing in the dashboard before switching to live Stripe keys. An expired checkout releases its reserved inventory.

The app includes manual fulfillment, with shipment and delivery status updates in the dashboard. Tax collection, shipping-carrier purchasing, and transactional emails require their own business integrations.
