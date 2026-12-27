# Loom & Line clothing store

No packages to install. Needs Node 20.12 or newer.

## Run on your computer
1. Copy `.env.example` to `.env` and set your admin email and password.
2. Run `node server.js` and open http://localhost:3000
3. Sign in with the admin account, then Account > Open admin.

## Go live
1. Put the folder on a host that runs Node or Docker and has a **persistent disk** (a VPS, Render, Railway, Fly.io).
2. Set the variables from `.env.example`. `BASE_URL` must be your real https address.
3. Mount the disk at `/data` (Docker), or set `DATA_DIR` to it. Without this, orders are lost on redeploy.
4. Point your domain at the host and turn on HTTPS.

Docker: `docker build -t shop . && docker run -d -p 3000:3000 --env-file .env -v shopdata:/data shop`

## Card payments (Stripe)
Set `STRIPE_SECRET_KEY`. Add a webhook to `BASE_URL/api/stripe-webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`, then set `STRIPE_WEBHOOK_SECRET`. Test with test keys first. The code assumes a two-decimal currency.

## Before launch
- Replace sample products, pictures, policy text and the store name.
- Change the coupon and shipping rules in `server.js` (function `price`) and the matching text in `public/app.js`.
- Back up `db.json` daily.
- Not included: order emails, password reset, photo upload (put files in `public/img` and enter the path), tax calculation.
- Data is stored in one JSON file, fine for a small shop on one server. Move to a database as you grow.
- Behind a proxy, the request limit is shared by all visitors; raise it in `server.js` or limit at the proxy.
