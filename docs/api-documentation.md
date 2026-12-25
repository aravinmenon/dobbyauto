# TN RIDE — API Documentation & Setup Guide

## Technology Stack
- **Frontend**: React 18 + Vite (`customer-web`, `driver-web`, `admin-web`)
- **Backend**: Node.js + Express + Socket.IO (`backend`)
- **Database**: PostgreSQL (`backend/sql/*.sql`) with built-in Demo Store (`DEMO_MODE=true`)

See [INSTALL.md](./INSTALL.md) for local setup, test accounts, and the ride test flow.

## Test Accounts
| Role | Phone | Password / OTP |
|---|---|---|
| Customer | `9876543210` / `9597072006` | OTP `1234` |
| Driver | `9111111111` / `9333333333` | OTP `1234` |
| Admin | `9000000001` | `admin1234` |

## Key REST Endpoints (`/api/v1`)

### Public & Auth
- `GET /public/home-data` — Tamil Nadu cities, destinations, vehicle categories, travel packages, banners, coupons, landmarks
- `POST /auth/send-otp` — Send 4-digit login OTP
- `POST /auth/login` — Verify OTP and issue JWT (`role`: `customer` | `driver`)
- `POST /auth/admin-login` — Admin login with phone & password
- `POST /auth/admin-forgot` — Send admin password-reset OTP
- `POST /auth/admin-reset` — Reset admin password with OTP
- `GET /auth/me` — Current authenticated profile
- `GET /auth/notifications` — Fetch user notifications
- `POST /auth/notifications/read` — Mark notifications as read
- `GET/POST /auth/favourites` — List or save favourite addresses
- `DELETE /auth/favourites/:id` — Remove a favourite

### Customer Trips & Invoices
- `POST /trips/estimate` — Fare estimate for `auto`, `mini`, `sedan`, `suv`, `van`, `tempo`
- `POST /trips/validate-coupon` — Validate coupon code (`TNRIDE50`, `FIRST20`, `OUTSTATION150`)
- `POST /trips` — Create booking (`local`, `outstation`, `oneway`, `roundtrip`, `rental`, `airport`, `scheduled`)
- `GET /trips/active` — Active trip status & live driver details
- `GET /trips/history` — Past trips
- `GET /trips/:id/invoice` — Structured trip invoice
- `GET /trips/:id/status-history` — Booking status timeline
- `POST /trips/:id/rate` — Submit driver rating
- `POST /trips/:id/sos` — Trigger emergency SOS
- `POST /trips/complaints` — Open a support ticket

### Driver Operations
- `GET /driver/profile` & `POST /driver/profile` — Vehicle, bank, UPI, and license details
- `POST /driver/documents` — Upload KYC (`dl`, `rc`, `insurance`, `fitness`, `gov_id`, `photo`)
- `PATCH /driver/status` — Toggle Online / Offline + GPS coordinates
- `GET /driver/trips/open` — Pending ride requests
- `POST /driver/trips/:id/accept` — Accept booking & issue 6-digit trip OTP to customer
- `POST /driver/trips/:id/reject` — Reject booking request
- `POST /driver/trips/:id/arrived` — Mark arrived at pickup
- `POST /driver/trips/:id/verify-otp` — Verify 6-digit trip OTP and start ride
- `POST /driver/trips/:id/complete` — Complete ride and record payment
- `GET /driver/earnings` — Daily, weekly, monthly earnings, wallet, and trip-wise breakdown
- `POST /driver/withdraw` — Submit wallet withdrawal request

### Admin Portal
- `GET /admin/reports/summary` — Real-time dashboard KPIs
- `GET /admin/reports/detailed?format=csv` — Chart series and CSV export
- `GET /admin/bookings`, `POST /admin/bookings` — View all bookings and create a manual booking
- `PATCH /admin/bookings/:id/assign` — Assign or reassign a driver
- `PATCH /admin/bookings/:id/status` — Update booking status
- `PATCH /admin/bookings/:id/fare` — Modify fare with audit log
- `GET /admin/customers`, `PATCH /admin/customers/:id` — Search, verify, activate or deactivate customers
- `GET /admin/drivers`, `PATCH /admin/drivers/:id/approve` — Approve, reject, or suspend drivers
- `GET /admin/vehicles` — Vehicle categories and fleet
- `GET /admin/payments`, `PATCH /admin/payments/:id` — Payment status, refunds, settlements
- `GET /admin/withdrawals`, `PATCH /admin/withdrawals/:id` — Manage driver payouts
- `GET /admin/coupons`, `POST /admin/coupons`, `DELETE /admin/coupons/:id`
- `GET /admin/cities`, `POST /admin/cities`, `DELETE /admin/cities/:id`
- `GET /admin/destinations`, `POST /admin/destinations`, `DELETE /admin/destinations/:id`
- `GET /admin/packages`, `POST /admin/packages`, `DELETE /admin/packages/:id`
- `GET /admin/banners`, `POST /admin/banners`, `DELETE /admin/banners/:id`
- `POST /admin/notifications/broadcast` — Broadcast notification
- `GET /admin/audit-logs` — Admin activity history
- `GET /admin/settings` — Platform settings (keys stay in environment variables)

## Booking statuses
Internal statuses map to the TN RIDE flow:

| Spec status | API status |
|---|---|
| Pending / Searching for driver | `requested` |
| Driver assigned | `accepted` |
| Driver arrived | `arrived` |
| Trip started | `started` |
| Trip completed / Payment completed | `completed` + `payment_status=paid` |
| Cancelled | `cancelled` |

Double assignment is blocked with a Redis lock plus `UPDATE ... WHERE status = 'requested' AND driver_id IS NULL`.
