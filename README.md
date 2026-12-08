# Maison Atlas — Bilingual (FR/AR) Perfume Store

A production-ready, bilingual (**French / Arabic** with full **RTL/LTR** mirroring) luxury perfume e-commerce web application built with **Node.js, Express, EJS, Neon Serverless Postgres, and Cloudinary**, optimized for **Heroku** deployment.

## Key Features

- **Bilingual & RTL Engine (`FR` / `AR`)**: Persists language preference via cookie & `localStorage`, toggles `<html lang="fr" dir="ltr">` / `<html lang="ar" dir="rtl">`, and mirrors layout spacing, slide-out cart drawer direction, and directional icons.
- **Luxury Storefront**: Category filtering (`Oriental`, `Femme`, `Homme`, `Unisexe`), live search across French/Arabic titles and olfactory notes, bottle volume variant selector (`30ml`, `50ml`, `100ml`) with live price updates and out-of-stock badges, Quick View modal, and dedicated product pages (`/product/:id`).
- **Dual Checkout (No Online Payment Gateways)**:
  - **Submit Order Form**: Server-authoritative price & city delivery fee calculation saved to Neon Postgres with a generated `ORD-XXXX` code.
  - **Order via WhatsApp**: Dynamically builds a localized itemized `https://wa.me/<number>?text=...` receipt in the active language.
- **Persistent Slide-Out Cart**: Stored in `localStorage` with `+/-` quantity controls, item removal, and dynamic city-based delivery fees (`0 = Free Delivery`).
- **Admin Dashboard (`/admin`)**:
  - Session-based authentication (`express-session` + `connect-pg-simple` stored in Neon Postgres) validated against `ADMIN_PASSWORD`.
  - Full **Products & Volume Variants CRUD** with direct image uploads to **Cloudinary** (falls back to `/public/uploads` locally when `CLOUDINARY_URL` is omitted).
  - **Store Branding & City Shipping Settings**: Bilingual store copy, logo upload, WhatsApp number, and Moroccan city delivery rates.
  - **Orders Management**: Filterable by status & search query with one-click status updates (`pending`, `confirmed`, `delivered`, `cancelled`).

## Project Structure

```text
storeparfum/
├── config/
│   ├── db.js                  # Neon Postgres Pool (max: 5, SSL, idle/cold-start tolerant)
│   └── upload.js              # Multer + CloudinaryStorage (local /public/uploads fallback)
├── db/
│   ├── init.js                # Startup schema & idempotent seed runner with retry
│   ├── schema.sql             # PostgreSQL DDL (settings, cities, products, product_variants, orders, user_sessions)
│   └── seed.sql               # Idempotent Moroccan cities & 6 bilingual perfumes seed
├── middleware/
│   ├── auth.js                # Timing-safe ADMIN_PASSWORD verification & requireAdmin guard
│   └── i18n.js                # FR/AR dictionary, cookie persistence, RTL & pick() helpers
├── public/
│   ├── css/
│   │   ├── admin.css
│   │   └── storefront.css
│   ├── images/                # Bespoke SVG perfume bottle illustrations
│   ├── js/
│   │   ├── admin.js
│   │   └── storefront.js
│   └── uploads/               # Local fallback directory when CLOUDINARY_URL is unset
├── routes/
│   ├── admin.js               # Protected /admin CRUD & settings routes
│   └── storefront.js          # Storefront catalog, /product/:id & POST /api/orders
├── views/
│   ├── admin/
│   │   ├── dashboard.ejs
│   │   ├── login.ejs
│   │   ├── orders.ejs
│   │   ├── product-form.ejs
│   │   ├── products.ejs
│   │   └── settings.ejs
│   ├── partials/
│   │   ├── admin-layout-end.ejs
│   │   ├── admin-layout-start.ejs
│   │   ├── cart-drawer.ejs
│   │   ├── footer.ejs
│   │   ├── head.ejs
│   │   └── header.ejs
│   └── storefront/
│       ├── index.ejs
│       ├── not-found.ejs
│       └── product.ejs
├── .env.example
├── .gitignore
├── package.json
├── Procfile
├── README.md
└── server.js
```

## Local Development

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `ADMIN_PASSWORD` (leave `CLOUDINARY_URL` empty to use `/public/uploads` locally):
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server (automatically creates tables & seeds sample Moroccan cities and perfumes on first run):
   ```bash
   npm run dev
   ```
4. Visit `http://localhost:3000` (Storefront) or `http://localhost:3000/admin` (Admin Dashboard).

## Heroku Deployment & Config Vars Checklist

Set these Config Vars in your Heroku App (**Settings → Reveal Config Vars** or via `heroku config:set`):

- `DATABASE_URL` — Your Neon pooled connection string (e.g., `postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`)
- `ADMIN_PASSWORD` — Password for `/admin`
- `SESSION_SECRET` — Any random secret string
- `CLOUDINARY_URL` — From your Cloudinary dashboard (`cloudinary://api_key:api_secret@cloud_name`)
- `NODE_ENV` — `production`
