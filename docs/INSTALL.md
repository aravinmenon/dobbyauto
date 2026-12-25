# TN RIDE — Installation & Testing Guide

This repository implements TN RIDE as a working Customer, Driver, and Admin platform.

The product spec suggested PHP + MySQL + XAMPP. This codebase uses the stack already in the repo:

- Frontend: React 18 + Vite (`customer-web`, `driver-web`, `admin-web`)
- Backend: Node.js 20 + Express + Socket.IO
- Database: in-memory demo store by default; optional PostgreSQL
- Maps: OpenStreetMap / Leaflet, with optional Google Maps key
- OTP, live tracking, cash / UPI / online payment states

XAMPP is not required.

## 1. Prerequisites

- Node.js 20 or later
- npm
- Optional: PostgreSQL 14+ if you turn `DEMO_MODE` off

## 2. Configuration

```bash
copy backend\.env.example backend\.env
```

Keep secrets in `backend/.env`. Do not commit API keys.

Important local values:

```
PORT=4000
DEMO_MODE=true
AUTH_MODE=dev
NOTIFY_MODE=mock
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
GOOGLE_MAPS_API_KEY=
FACEBOOK_APP_ID=
FACEBOOK_PAGE_URL=
INSTAGRAM_URL=
YOUTUBE_URL=
```

Create the TN Ride Facebook page, Instagram profile, and YouTube channel from https://dobbyauto.onrender.com/setup/social, then paste the live URLs into Render Environment.

`DEMO_MODE=true` runs without PostgreSQL and seeds Tamil Nadu cities, fares, coupons, packages, customers, drivers, and sample bookings.

For PostgreSQL:

1. Create database `dobbyauto`
2. Apply `backend/sql/001_init.sql` through `005_tn_ride_spec.sql`
3. Set `DEMO_MODE=false` and `DATABASE_URL=postgresql://...`

## 3. Install and run

```bash
cd backend && npm install && npm start
cd customer-web && npm install && npm run dev
cd driver-web && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

| App | URL |
|---|---|
| Customer | http://localhost:5174 |
| Driver | http://localhost:5175 |
| Admin | http://localhost:5173 |
| API | http://localhost:4000 |

## 4. Test accounts

| Role | Phone | Login |
|---|---|---|
| Customer | `9876543210` or `9597072006` | Live 4-digit OTP by SMS, WhatsApp, or email |
| Driver (approved) | `9111111111` | Live 4-digit OTP by SMS, WhatsApp, or email |
| Driver (pending) | `9333333333` | Live 4-digit OTP by SMS, WhatsApp, or email |
| Admin | `9000000001` | Password `admin1234` |

Admin password recovery: Forgot password → Send reset OTP → enter the live OTP → set a new password of at least 8 characters. Free invoice send is available from History: Email, WhatsApp, or SMS.

Coupons: `TNRIDE50`, `FIRST20`, `OUTSTATION150`.

## 5. Suggested test flow

1. Customer login, set pickup/drop, compare Auto / Mini / Sedan / SUV / Van / Tempo fares, apply `TNRIDE50`, book with cash/UPI/online.
2. Open Ride to watch driver search, OTP, tracking, SOS, invoice, and rating.
3. Driver login as `9111111111`, go online, accept the request, mark arrived, enter the 6-digit trip OTP, complete and collect payment.
4. Admin login, approve drivers, assign bookings, edit fares, manage cities/packages/coupons, refund a payment, export CSV, print PDF.
5. Switch customer and driver apps to Tamil with the language toggle.

## 6. Automated tests

```bash
cd backend && npm test
```

## 7. Security notes

- Login OTP is 4 digits; trip start OTP is 6 digits and stored as a hash.
- Driver documents are served only to authenticated admins.
- Keep JWT, SMS, WhatsApp, and Maps keys in environment variables.
