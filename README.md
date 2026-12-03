# Time2Cart E-Book Library

*Read More. Discover More. Learn Everywhere.*

A full-stack digital library: public catalogue, secure online PDF/EPUB reader, Razorpay subscriptions, admin-managed member access ("My Library"), and a separate admin panel.

* **Frontend** – React 18 + Vite + Tailwind, React Router, Axios, PDF.js, EPUB.js, Recharts (`client/`)
* **Backend** – Node.js + Express + Mongoose (`server/`)
* **Database** – MongoDB Atlas (dev fallback: auto-started local MongoDB)
* **Storage** – private AWS S3 bucket (dev fallback: private local folder, never served statically)
* **Payments** – Razorpay (dev fallback: built-in mock gateway)

## Quick start (development)

```bash
# 1. API  (http://localhost:5000)
cd server
cp .env.example .env        # already created for you
npm install
npm start                   # first start downloads a local MongoDB (~250 MB) when MONGODB_URI is empty

# 2. Website (http://localhost:5173)
cd client
npm install
npm run dev
```

* Public site: <http://localhost:5173>
* Admin panel: <http://localhost:5173/admin> (not linked anywhere on the public site)
  Default admin from `server/.env`: `admin@time2cart.com` / `ChangeMe@12345` — **change it** (`ADMIN_EMAIL`, `ADMIN_PASSWORD`) before first run in production.
* `DEMO_DATA=true` (default in dev `.env`) creates six sample PDF books so you can try the reader immediately.

## No login / registration — how members work

There are no login, signup or password pages. Personalised features ("My Library": reading history, bookmarks, downloads, subscription, payments, notifications) use **private access links**:

1. **Admin-invited:** Admin → *Subscription Users* → *Add user* creates the user and shows a one-time link `/access/<token>`. The admin shares it privately. *Manage → New access link* replaces (invalidates) a link.
2. **After purchase:** a visitor buys a plan (name + email in checkout). Once the payment is verified, a subscriber with no link yet receives theirs on the success screen and this browser is signed in. If the email already has a link, the subscription is simply added to that account (the link is never re-issued, so nobody can take over an account by paying with its email).

Opening the link exchanges the token for a 30-day session (`/api/library/access/exchange`). Only a SHA-256 hash of the token is stored. Anonymous visitors can still browse and read free books (progress/bookmarks stay in the browser).

## Configuration (`server/.env`)

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string (required in production) |
| `JWT_SECRET` | 32+ char random secret (required in production) |
| `CLIENT_URL` | Public URL of the site (CORS + access links) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First admin, created if none exists |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Live payments. Webhook URL: `POST /api/payments/webhook` (events `payment.captured`, `payment.failed`) |
| `AWS_S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Private S3 storage (bucket must have *Block all public access* on) |
| `MAX_UPLOAD_MB` | Upload size limit (default 200) |

Client: set `VITE_API_URL` (e.g. `https://api.example.com`) when the API is on another origin; otherwise the dev proxy / same-host serving is used. After `npm run build` in `client/`, the API serves `client/dist` automatically (single-host deployment); or deploy `client/dist` to Vercel and the API to Render/AWS.

## Security design

* **Private storage** – originals live in private S3 (or a non-public folder). There is no public file URL anywhere.
* **Secure streaming** – the reader calls `POST /api/books/:id/read-session`; the server checks access (free / active subscription / allowed category / blocked) and returns a **3-minute signed stream token**. The file is streamed from `/api/stream/:token` with `no-store` headers.
* **Downloads** – `POST /api/library/downloads` re-checks the subscription *on the server*, enforces plan download limits atomically, records the request (verified / denied) and returns a **2-minute, single-use** link. Admin can revoke any record; revoked/used links stop working.
* **Payments** – orders are created server-side; the Razorpay signature (`HMAC_SHA256(order|payment)`) is verified (timing-safe) before a subscription is activated; activation is idempotent and webhook-backed.
* **Auth** – bcrypt (cost 12) admin passwords, separate JWT audiences (`admin`, `user`, `stream`, `download`), login rate limiting, blocked users rejected on every request.
* **Hardening** – Helmet, CORS allow-list, global + route rate limits, NoSQL-operator stripping, regex escaping, upload validation by **magic bytes** (PDF/EPUB/JPG/PNG/WebP), size limits, admin audit log.
* **Subscription state is never trusted from the browser** – every check hits the database. An hourly job marks expired subscriptions and sends expiring/expired notifications.

### Content protection — what it can and cannot do

The reader disables right-click, text selection, drag, copy/cut, print and save/inspect shortcuts, hides the page when the tab is hidden/blurred or PrintScreen is pressed, renders PDFs to a canvas (no text layer), and stamps a **user-specific watermark** (email/ID/time, or a guest code) both as an overlay and burned into each page canvas.

**These are deterrents, not guarantees.** A browser cannot prevent screenshots, OS screen recording, phone-camera capture, or a determined user using developer tools/network inspection to capture the streamed bytes. The watermark exists so any leak can be traced to an account. For stronger protection you would need DRM (e.g. Widevine-based) or a native app.

"My Downloads" stores **access records** (book, date, status). A downloaded file, once saved by the browser, is outside the server's control — if books must never reach device storage, don't enable downloads on that content (set it free/subscription for reading only and use short plans with `downloadLimit` = 1+ as needed; downloads require an explicit request and subscription).

## Project structure

```
server/src  config.js db.js seed.js seedDemo.js jobs.js index.js
            models/index.js            # all 12 collections (+ ContactMessages)
            routes/{public,library,payments,admin}.js
            middleware/auth.js  utils/{helpers,storage}.js
client/src  pages/ (Home, Explore, Categories, BookDetails, Plans, Reader, Static, Access)
            library/Library.jsx        # My Library
            admin/*                    # admin panel (/admin)
            components/ session.jsx api.js
```

## MongoDB collections

Users, Admins, Books, Categories, SubscriptionPlans, Subscriptions, Payments, ReadingHistories, Bookmarks, DownloadHistories, Notifications, AdminActivityLogs (+ ContactMessages).
