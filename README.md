# Rayyan Exports – backend (Node.js)

Express API for the Rayyan Exports website. It stores everything in **Firestore** (pictures included, as base64 inside the category records), checks admin logins against the Firestore **`admins`** collection, and sends email with **Resend**.

The website is a separate project (`rayyan-exports`); point its `VITE_API_URL` at this server.

## Quick start
```bash
npm install
cp .env.example .env      # fill in the values (see below)
npm run dev               # http://localhost:4000  (restarts on file changes)
npm start                 # production
```
Try it without Firebase: set `DATA_DRIVER=memory` plus `TEST_ADMIN_EMAIL` / `TEST_ADMIN_PASSWORD` in `.env`. Data is kept in memory and is lost when the server stops.

## .env
| Key | What it is |
|---|---|
| `PORT` | Port to listen on (default 4000) |
| `SITE_URL` | Website address, used for the product page links in `sitemap.xml` |
| `CORS_ORIGIN` | Website address(es) allowed to call the API, comma-separated |
| `JWT_SECRET` | Long random string that signs admin login tokens (required in production) |
| `DATA_DRIVER` | `firestore` (live) or `memory` (local testing) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | From Firebase console › Project settings › **Service accounts › Generate new private key**. Or set `GOOGLE_APPLICATION_CREDENTIALS` to the JSON file path instead |
| `RESEND_API_KEY` | From resend.com › API Keys |
| `MAIL_FROM` | Sender, on a domain verified in Resend, e.g. `Rayyan Exports <export@rayyanexports.com>`. For testing: `onboarding@resend.dev` (Resend then only delivers to your own Resend account email) |

The alert email address and which emails are sent (to the admin, to the buyer) are set in the admin panel (**Settings**) and stored in Firestore.

## Set up Firebase
1. Create a Firebase project and turn on **Firestore** (production mode). Firebase Storage, Authentication and Cloud Functions are **not** needed, and the free Spark plan is enough.
2. Download a service-account key (Project settings › Service accounts) and copy its values into `.env`.
3. Publish the included `firestore.rules` (Firebase console › Firestore › Rules, or `firebase deploy --only firestore:rules`). It blocks all direct browser access; only this backend (Admin SDK) can read and write.
4. Add your admin in the Firebase console: Firestore › **Start collection** `admins` › Auto-ID document with fields `email` (string) and `password` (string), optionally `name` (string). See "Admin login" below.
5. Sign in to the admin panel and add your categories & products, markets (countries + locations), company details and FAQ. Nothing is built in; the website shows exactly what you add.
6. Set up Resend: add and verify your domain, create an API key, and put it in `RESEND_API_KEY` with `MAIL_FROM` on that domain.

## Pictures (stored in Firestore)
There is no file storage. When an admin picks a category picture or product photo, the admin panel shrinks it in the browser (at most 640×480, about 60–90 KB as JPEG or WebP) and turns it into base64 text. That text is saved in the same Firestore category record as the rest of the category.
- Firestore allows at most **1 MiB per record**. The backend refuses a category above **950 KB**, and any single picture above 300 KB.
- The admin category editor shows a "Record size" bar and blocks the save before the limit. With typical photos, 10–12 per category fit comfortably.
- Only `data:image/jpeg|png|webp;base64,…` values (or ordinary https links) are accepted.
- `/api/content` includes the pictures, so the home page download grows with every photo. Keep photos to the ones you need.

## Admin login
Only accounts that exist in the Firestore **`admins`** collection can sign in. Nothing creates an admin automatically.

**Add an admin** (Firebase console › Firestore › `admins` › Add document, Auto-ID):
| Field | Type | Example |
|---|---|---|
| `email` | string | owner@rayyanexports.com |
| `password` | string | a strong password |
| `name` | string (optional) | Owner |
| `active` | boolean (optional) | `false` blocks the account |

- Email is matched ignoring capitals and spaces; field names may be written `Email`, `Password` etc.
- On that admin's first successful sign-in, the backend replaces `password` with a bcrypt `passwordHash`, so the password is no longer readable in Firestore.
- **Block** an admin: set `active` to `false`. **Remove**: delete the document. Both take effect on their next request, even if they are signed in.
- **Forgotten password:** delete `passwordHash` and add a new `password` field (or run `npm run create-admin -- email "new-password"`).
- Admins can change their own password in the admin panel (Settings).
- A wrong email and a wrong password get the same reply. Logins are limited to 10 attempts per 15 minutes per IP address. A successful login returns a signed token (JWT, `JWT_HOURS`, default 12).

## Firestore collections
| Collection / doc | Contents |
|---|---|
| `categories/{id}` | name, desc, highlight, `ar{}`, color, image, order, active, `products[{ name, ar, desc, descAr, moq, moqAr, photo, popular }]` – `image` and `photo` are base64 data URLs |
| `markets/{code}` | code, country, location, `ar{country, location}`, order, active |
| `site/company` | name, tagline, phone, whatsapp, email, social links, address, hours, `ar{}` |
| `site/content` | `faq[{ q, a, qAr, aAr }]` |
| `site/settings` | alert email, which emails are sent (admin / buyer) |
| `site/counters` | last enquiry / RFQ number |
| `enquiries/{RX-1001}` | quick enquiries from the website |
| `rfqs/{RQ-1001}` | quotation requests with item lines and admin prices |
| `feedback/{auto}` | customer reviews: name, company, country, rating 1–5, message, email (never shown publicly), status `pending` / `approved` / `hidden` |
| `admins/{auto}` | admin accounts (see above) |

## API
Public (used by the website):
- `GET /api/content` – active categories, markets, company details, FAQ and approved reviews (cached 60 seconds)
- `POST /api/enquiries` – new enquiry → saved, emails sent → `{ enquiry, sent }`
- `POST /api/rfqs` – new quotation request → `{ rfq, sent }`
- `POST /api/feedback` – new customer review → saved as *pending*, admin emailed (5 per 10 minutes per IP). Only reviews an admin approves are included in `/api/content`.
- `POST /api/auth/login` – `{ email, password }` → `{ token, admin }`

- `GET /sitemap.xml` – every page, category and product page (`/products/{category}/{product}`), for Google Search Console

Admin (header `Authorization: Bearer <token>`):
- `GET /api/admin/me`, `GET /api/admin/data` (everything the admin panel shows)
- `PATCH|DELETE /api/admin/enquiries/:ref`, `PATCH|DELETE /api/admin/rfqs/:ref`, `PATCH|DELETE /api/admin/feedback/:id` (status: pending / approved / hidden)
- `PUT|DELETE /api/admin/categories/:id`, `PUT|DELETE /api/admin/markets/:code`, `POST /api/admin/reorder`
- `PUT /api/admin/company`, `PUT /api/admin/faq`, `PUT /api/admin/settings`
- `PUT /api/admin/password`

Public forms are limited to 10 requests per 10 minutes per IP address. Fields the API does not expect are dropped, and lengths are capped.

## Deploying
Any Node.js 18+ host works: a VPS with PM2, Render, Railway, Hostinger/cPanel Node apps, Google Cloud Run and so on.
```bash
npm ci --omit=dev
NODE_ENV=production npm start
```
Put it behind HTTPS (for example `https://api.rayyanexports.com`), set `CORS_ORIGIN` to the website address, and set the website's `VITE_API_URL` to the API address.
