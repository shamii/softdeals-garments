# Garment Shop Management & Billing

A full-stack web app for a clothing store: products, inventory, POS billing, A4 and 80mm thermal invoices, customers and loyalty points, and sales reports.

| Layer | Stack |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS v4, React Router, Recharts, react-hot-toast |
| Backend | Node.js 22+, Express 4, Mongoose 8, zod validation, JWT, bcrypt, multer |
| Database | MongoDB 6+ (replica set / Atlas recommended for transactions) |

```
garment-shop/
├── backend/            REST API (Express + MongoDB)
│   ├── src/
│   │   ├── config/        env + DB connection (detects transaction support)
│   │   ├── models/        Mongoose schemas
│   │   ├── services/      business rules: billing, sales, stock, product codes
│   │   ├── controllers/   request handlers
│   │   ├── routes/        route table + zod input schemas
│   │   ├── middleware/    auth (JWT), validation, uploads, error handler
│   │   ├── utils/         transaction helper, errors, helpers
│   │   └── scripts/       seed, demo data, in-memory dev server
│   └── tests/          end-to-end API tests (replica set + standalone)
└── frontend/           React SPA
    └── src/
        ├── api/           axios client (token, 401 handling)
        ├── context/       auth + shop settings
        ├── components/    UI kit, layout, invoice templates, modals, charts
        ├── pages/         Dashboard, POS, Products, Inventory, Sales, Invoice,
        │                  Customers, Reports, Settings, Login
        └── utils/         formatting, bill calculation preview
```

---

## Quick start

### Option A: try it with no MongoDB installed

```bash
cd backend && npm install && npm run dev:memory     # API on :5000, in-memory DB + demo data
cd frontend && npm install && npm run dev           # UI on http://localhost:5173
```
Log in with **admin@shop.com / Admin@123**. Data is lost when the backend stops.

### Option B: real database

1. **MongoDB.** Either:
   - **MongoDB Atlas** (free tier): create a cluster, add a database user, allow your IP, and copy the `mongodb+srv://...` URI; or
   - **Local**: install MongoDB Community. For transactions, run it as a single-node replica set:
     ```bash
     mongod --replSet rs0 --dbpath /path/to/data
     mongosh --eval "rs.initiate()"
     # URI: mongodb://127.0.0.1:27017/garment_shop?replicaSet=rs0
     ```
     A plain standalone `mongod` also works (see *Data integrity* below).
2. **Backend**
   ```bash
   cd backend
   cp .env.example .env        # set MONGODB_URI, JWT_SECRET, ADMIN_* values
   npm install
   npm run seed                # creates the admin user + default settings
   # or: npm run seed:demo     # also adds sample products, customers, a month of sales
   npm run dev                 # http://localhost:5000/api
   ```
3. **Frontend**
   ```bash
   cd frontend
   cp .env.example .env        # defaults are fine for local dev
   npm install
   npm run dev                 # http://localhost:5173 (proxies /api to :5000)
   ```
4. Sign in, open **Settings** and enter your shop name, logo, address, GSTIN and GST rate. These appear on every invoice.

### Option C: deploy everything on Vercel

Frontend, API and images all run on Vercel; the database is MongoDB Atlas. Local development is unchanged.

| Piece | Where it runs |
|---|---|
| React app | Vercel static hosting (`frontend/dist`) |
| API | One Vercel serverless function, [api/index.js](api/index.js), running the same Express app |
| Images | Vercel Blob (used automatically when `BLOB_READ_WRITE_TOKEN` is set) |
| Database | MongoDB Atlas (Vercel cannot reach a database on your PC) |

1. **MongoDB Atlas**: create a free cluster and a database user, allow access from `0.0.0.0/0`, and copy the URI with the database name, e.g. `mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/garment_shop`.
2. **Vercel project**: from the `garment-shop` folder run `npx vercel` (or import the Git repo with the project root as the Root Directory). [vercel.json](vercel.json) sets the build; no framework preset is needed.
3. **Blob store**: in the Vercel project, Storage → Create → Blob, and connect it to the project. This adds `BLOB_READ_WRITE_TOKEN`.
4. **Environment variables** (Project → Settings → Environment Variables):
   `MONGODB_URI` (Atlas URI), `JWT_SECRET` (64+ random characters, different from local), `NODE_ENV=production`, `APP_TIMEZONE=Asia/Kolkata`.
5. **Copy local data** (products, customers, sales, settings, users and images), once:
   ```bash
   cd backend
   TARGET_MONGODB_URI="<atlas uri>" BLOB_READ_WRITE_TOKEN="<token>" npm run migrate:cloud
   ```
   Or start empty: `MONGODB_URI="<atlas uri>" npm run seed`.
6. **Deploy**: `npx vercel --prod`. Log in and change the admin password.

Notes: Atlas runs as a replica set, so sales use real transactions there. The login rate limit is kept per function instance, so it is weaker on Vercel than on a single server.

### Tests
```bash
cd backend && npm test
```
28 end-to-end tests run against an in-memory replica set and a standalone server. They cover: product code generation (including under concurrency), validation, server-side bill totals and GST, oversell protection, concurrent checkout of the last units, price changes not affecting old invoices, restock/adjust history, cancellation with stock restoration, soft delete, reports and logout.

---

## Subscriptions (multi-shop SaaS)

Each garment shop is a separate **subscriber**. A shop sees only its own products, stock, bills, customers, offers, reports, settings, product codes and invoice numbers.

| Plan | Price | Period |
| --- | --- | --- |
| Monthly | ₹499 | 1 month |
| Quarterly | ₹1,299 (save 13%) | 3 months |
| Yearly | ₹4,999 (save 17%) | 12 months |

- **Sign up:** `/signup`. Choose a plan, enter the shop and login details, then pay with Razorpay. The shop opens as soon as the payment is verified (HMAC signature check on the server).
- **Renew or change plan:** `/subscription`. Paying early adds the new period after the current one. A reminder shows in the last 7 days. When a plan (and any grace days) ends, the shop's data is kept but locked (the API answers `402 SUBSCRIPTION_REQUIRED`) until it is renewed.
- **Razorpay keys:**
  - Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `backend/.env`, and on Vercel.
  - Without them, checkout runs in **test mode**: payments are marked as paid without charging. Add the keys before going live.
- **Super admin (platform owner):**
  - Set `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD`. The account is created on startup.
  - Sign in with it to reach `/platform`, the only page it can open.
  - **Subscribers:** every shop with its plan, status (active, grace, pending, expired, suspended), valid-till date, payments and user count. Filters include "ending within 7 days".
  - **Grace days:** "Manage" → give 1 to 90 free days. They start when the plan (or an earlier grace) ends. The shop keeps working with a "grace period" banner, and the grace ends as soon as the shop pays.
  - **Extend:** add 1, 3 or 12 months for an offline or complimentary payment.
  - **Suspend:** a reason is required. The shop's users are signed out and see the reason at sign-in. Their data is kept, and "Reactivate" restores access. Every action is logged on the shop with who did it.
  - **Offers:** send a message, with an optional % discount on chosen plans, to all subscribers, a status group, or selected shops, valid for 3 to 90 days. Recipients see it as a banner in their app and on the Subscription page. The discount is applied automatically at checkout. The list shows how many shops paid with each offer, and an offer can be ended early.
  - No products, bills, inventory, customers or reports: the API refuses all shop data to this account (403), and the subscriber list shows no shop business figures.
- **Demo:** the quick demo buttons on the login page open a shared demo shop with sample data, separate from every real shop.
- **Existing data:** on the first start after the upgrade, data from before subscriptions moves into one shop ("default"), active for 12 months.
- **Isolation:**
  - Implemented once, in `backend/src/utils/tenant.js`. A Mongoose plugin adds the signed-in user's shop to every query, aggregate and new document.
  - A query that runs without a shop context throws instead of returning other shops' data.

## Business rules and how they are enforced

| Rule | Implementation |
|---|---|
| Unique product codes like `P5425` | Atomic counter (`counters` collection, `$inc`) starting at 5424, plus a **unique index** on `code`. On a rare duplicate the create retries with the next number. Codes are `immutable` and never reused, even after deletion. |
| Never sell more than stock | Stock is decremented with a conditional update `{ quantity: { $gte: qty } }`, so two tills cannot both sell the last item. The API returns `409 Insufficient stock`. |
| Every sale updates inventory | Sale, stock decrements, stock ledger entries and customer totals are written in **one MongoDB transaction**. |
| Price updates don't change old invoices | Each invoice line stores a snapshot: name, code, size, color, rate, purchase price and discount. Invoices never read live product data. |
| Deleting a product keeps history | Products are **soft-deleted** (`isDeleted`). They disappear from listings and the POS, but invoices and stock history stay intact. |
| Server is the source of truth for money | The client sends only product ids, quantities and discounts. Prices come from the DB, and totals, GST and round-off are recomputed in `services/billing.js`. |
| Cancellations restore stock with an audit trail | `POST /sales/:id/cancel` (admin only, reason required) marks the bill `CANCELLED`, restocks every item (`SALE_CANCEL` ledger entries), reverses customer spend and points, and appends to the invoice `auditLog`. A sale can be cancelled only once. |
| Stock history | Every quantity change writes a `StockMovement` record (type, signed change, before → after, reference, user, note). |
| Validation | Every route validates params, query and body with zod. Errors return `400` with field details. Mongoose schema validators are a second layer. |

**Data integrity without a replica set.** Standalone MongoDB cannot run multi-document transactions. The backend detects this at startup and falls back to the same atomic conditional updates, registering a compensating undo for each step; if a later step fails, the earlier ones are rolled back. Both modes run the full test suite. For production, use a replica set or Atlas.

---

## Data model (MongoDB collections)

- **users**: name, email (unique), password (bcrypt, 12 rounds), role `admin|staff`, `tokenVersion` (for logout and revocation), lastLoginAt
- **products**: code (unique, immutable), name, category, brand, size `S|M|L|XL|XXL|Free Size`, color, purchasePrice, sellingPrice, discount %, quantity (integer ≥ 0), lowStockThreshold, image, description, priceHistory[], isDeleted/deletedAt/deletedBy, createdBy
- **stockmovements**: product, productCode, productName, type `INITIAL|RESTOCK|SALE|SALE_CANCEL|ADJUSTMENT_IN|ADJUSTMENT_OUT`, quantity (signed), before, after, reference, sale, note, performedBy, createdAt
- **sales**: invoiceNo (unique, `INV-2026-000001`), items[] (snapshot: product, code, name, size, color, rate, purchasePrice, quantity, discountType/value/amount, gross, total), customer + name/mobile snapshot, subtotal, itemDiscountTotal, overall discount, taxableAmount, gstRate, cgst, sgst, gstAmount, roundOff, grandTotal, totalQuantity, costTotal, paymentMethod `CASH|UPI|CARD|OTHER`, paymentReference, amountReceived, changeReturned, loyaltyPointsEarned, status `COMPLETED|CANCELLED`, cancel info, createdBy, auditLog[]
- **customers**: name, mobile (unique), email, address, notes, loyaltyPoints, totalPurchases, totalSpent, lastPurchaseAt
- **settings** (single document): shop profile, logo, GSTIN, GST default and rate, invoice prefix, footer, return policy, default print format, loyalty settings, default low-stock level
- **counters**: `product` and `invoice-<year>` sequences

---

## REST API

Base URL `/api`. Every route except `/health` and `/auth/login` requires `Authorization: Bearer <token>`. Routes marked 🔒 are **admin only**. Responses look like `{ success, data, meta?, message? }`; errors look like `{ success: false, message, details? }`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check |
| **Auth** | | |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` (rate-limited: 20 per 15 min) |
| GET | `/auth/me` | Current user |
| POST | `/auth/logout` | Revokes all of this user's tokens |
| PUT | `/auth/password` | `{ currentPassword, newPassword }` → new token |
| **Products** | | |
| GET | `/products` | `?search=&category=&size=&stock=in\|low\|out&sort=&page=&limit=` |
| GET | `/products/lookup?q=` | POS search: exact code match first, then name/code/brand |
| GET | `/products/categories` | Distinct categories |
| GET | `/products/:id` | Product + recent stock movements + price history |
| POST | `/products` 🔒 | multipart: fields + optional `image`. Code is auto-generated. `quantity` = opening stock |
| PUT | `/products/:id` 🔒 | Update details (not code or stock). multipart, `removeImage=true` to clear |
| PATCH | `/products/:id/price` 🔒 | `{ purchasePrice?, sellingPrice?, discount? }`, recorded in priceHistory |
| DELETE | `/products/:id` 🔒 | Soft delete |
| **Inventory** | | |
| GET | `/inventory/summary` | Units, cost and retail value, low and out counts |
| GET | `/inventory/low-stock` | Products at or below their threshold |
| GET | `/inventory/movements` | `?product=&type=&search=&from=&to=&page=` |
| POST | `/inventory/:id/restock` 🔒 | `{ quantity, purchasePrice?, note? }` |
| POST | `/inventory/:id/adjust` 🔒 | `{ direction: IN\|OUT, quantity, reason }` (never below 0) |
| **Sales** | | |
| POST | `/sales` | Create a bill (see example below) |
| GET | `/sales` | `?search=&from=&to=&status=&paymentMethod=&customer=&page=` (+ revenue in `meta`) |
| GET | `/sales/:idOrInvoiceNo` | Invoice detail |
| POST | `/sales/:id/cancel` 🔒 | `{ reason }` |
| **Customers** | | |
| GET | `/customers` | `?search=&sort=recent\|spent\|name\|newest&page=` |
| GET | `/customers/mobile/:mobile` | Lookup (used by the POS) |
| GET | `/customers/:id` | Customer + purchase history |
| POST / PUT | `/customers`, `/customers/:id` | `{ name, mobile, email?, address?, notes?, whatsappOptIn? }` |
| **WhatsApp offers** 🔒 | | |
| GET | `/offers/config` | `{ apiEnabled, optedIn, totalCustomers }` |
| GET | `/offers/audience` | `?audience=all\|top\|inactive\|loyal&minSpent=&inactiveDays=&minPoints=` → `{ count, sample }` (opted-in only) |
| GET / POST | `/offers` | List offers / create `{ title, message, validTill?, audience, … }` |
| GET / DELETE | `/offers/:id` | Offer + recipients with ready wa.me links / delete |
| POST | `/offers/:id/recipients/:rid` | `{ status: pending\|opened\|sent }` (click-to-send progress) |
| POST | `/offers/:id/send-api` | Sends the next 25 through the WhatsApp Cloud API, `{ retryFailed? }` → `{ sent, failed, remaining }` |
| DELETE | `/customers/:id` 🔒 | Only if the customer has no purchases |
| **Reports** | | |
| GET | `/reports/dashboard` | KPIs, 14-day trend, low stock, recent bills, top items, payment split |
| GET | `/reports/sales` | `?period=daily\|weekly\|monthly&from=&to=`: grouped rows, summary, payments, top products, categories |
| **Settings** | | |
| GET | `/settings` | Shop settings |
| PUT | `/settings` 🔒 | multipart: fields + optional `logo` |

**Create a sale:**
```json
POST /api/sales
{
  "items": [
    { "productId": "665f…", "quantity": 2, "discountType": "percent", "discountValue": 10 },
    { "productId": "665f…", "quantity": 1, "discountType": "flat", "discountValue": 50 }
  ],
  "customer": { "mobile": "9876543210", "name": "Ravi" },
  "overallDiscountType": "flat", "overallDiscountValue": 100,
  "gstEnabled": true, "gstRate": 5,
  "paymentMethod": "CASH", "amountReceived": 3000
}
```
Calculation: line gross = rate × qty → minus item discount → minus bill discount = taxable amount → plus GST (split into CGST and SGST) → rounded to the nearest rupee (the round-off is shown on the invoice). Customers are matched by mobile number and created automatically if new. Loyalty: 1 point per ₹`loyaltyAmountPerPoint` (default 100).

---

## Using the app

- **POS (New Bill):** scan or type a code such as `P5425` and press **Enter** to add it, or tap a product card. Adjust quantity with ±, and click `%` to switch an item discount to a ₹ amount. Enter the customer's mobile to link the bill and award points. **F9** completes the sale. After checkout, print an **80mm receipt** or an **A4 invoice**.
- **Printing:** print uses the browser dialog with the right paper size set automatically (80mm roll or A4). For thermal printers, set margins to *None* and scale to 100%. **Download / PDF:** choose *Save as PDF* in the print dialog.
- **Inventory:** use *Restock* to add new stock (optionally updating the purchase price) and *Adjust* for damage, loss or recount (a reason is required). *Stock history* shows the full ledger.
- **WhatsApp offers (admin):** first record consent: edit a customer and tick *Agreed to receive offers on WhatsApp* once they say yes. Only these customers ever receive offers. Under **WhatsApp Offers**, pick a template or write your own message (`{name}`, `{shop}` and `{valid_till}` are filled in for each customer), choose who to send it to (all, top spenders, customers who haven't visited recently, or customers with loyalty points), then click *Prepare offer*. On the offer page:
  - **Click-to-send (free, works now):** *Send next* or *Open WhatsApp* opens a chat with the message already typed. Press Send in WhatsApp, then tick ✓ to mark it sent.
  - **Automatic sending (optional):** set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_TEMPLATE_NAME` (see `backend/.env.example`). In Meta Business Manager, create and get approval for a MARKETING template whose body has 3 variables, for example `Hello {{1}}, {{2}} – {{3}}. Reply STOP to opt out.` ({{1}} is the first name, {{2}} the offer text, {{3}} the shop name). A *Send all automatically* button then appears. It sends in batches of 25, and failed numbers can be retried. On Vercel, add the variables under Project → Settings → Environment Variables and redeploy. Meta charges per marketing message.
  - **Or send through Twilio:** set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_WHATSAPP_FROM`. If both are set, Twilio is used instead of Meta. The From number must be a WhatsApp sender in Twilio (Messaging → Senders → WhatsApp senders; this needs an upgraded account), or the sandbox number `+14155238886` for testing, where each phone first sends the sandbox's `join <code>` message. For offers to reach customers who haven't messaged you in the last 24 hours, create a Content template in Twilio with `{{1}}` name, `{{2}}` offer and `{{3}}` shop, get it approved by WhatsApp, and set `TWILIO_CONTENT_SID`. Delivery failures that Twilio reports later appear on the offer page, with the reason.
  - The country code added to 10-digit numbers is set in **Settings → WhatsApp offers** (default 91).
- **Roles:** `admin` can do everything. A `staff` role exists in the model and API (billing, viewing and customers only). Create staff users in the database or extend the seed script.

---

## Mobile app (Android and iOS)

`mobile/` contains a React Native (Expo) app with the same features as the website: billing with barcode scanning, invoices as PDF, products, inventory, customers, reports, WhatsApp offers and settings. It uses the same API.

```bash
cd mobile && npm install && npx expo start   # scan the QR code with Expo Go
```

See [mobile/README.md](mobile/README.md) for building installable apps with EAS.

---

## Deployment

**Single server (simplest).** Build the frontend and let Express serve it:
```bash
cd frontend && npm ci && npm run build
cd ../backend && npm ci --omit=dev
# .env: NODE_ENV=production, SERVE_CLIENT=true, MONGODB_URI=<Atlas>, JWT_SECRET=<48+ random chars>,
#       CLIENT_ORIGIN=https://your-domain
npm run seed && npm start          # use pm2 / systemd / Docker to keep it running
```
Put Nginx or Caddy in front for HTTPS and proxy everything to `localhost:5000`.

**Split hosting.** Deploy `backend/` to Render, Railway or a VPS, and `frontend/` to Vercel or Netlify:
- Frontend env: `VITE_API_URL=https://api.your-domain.com`. Add an SPA rewrite (all paths → `/index.html`).
- Backend env: `CLIENT_ORIGIN=https://your-frontend-domain`.
- Uploaded images live in `backend/uploads/`. Use a persistent disk (or swap `middleware/upload.js` for S3 or Cloudinary) on hosts with ephemeral filesystems.

**Production checklist:** a strong `JWT_SECRET`; change the seeded admin password (Settings → Change password); Atlas or a replica set (transactions); HTTPS; regular `mongodump` backups; set `APP_TIMEZONE` to the shop's timezone.
