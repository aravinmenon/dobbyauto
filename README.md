# TN RIDE

Tamil Nadu taxi booking and travel management platform with Customer, Driver, and Admin apps.

Full installation, test accounts, and the ride test flow: [docs/INSTALL.md](docs/INSTALL.md).  
API reference: [docs/api-documentation.md](docs/api-documentation.md).  
Create Facebook, Instagram, and YouTube: [docs/SOCIAL.md](docs/SOCIAL.md) or https://dobbyauto.onrender.com/setup/social.  
Watch free TN Ride business ads: https://dobbyauto.onrender.com/ads.

## Local demo

```bash
cd backend && npm install && npm start
cd customer-web && npm install && npm run dev
cd driver-web && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

- Customer: http://localhost:5174 (`9876543210`, live 4-digit OTP)
- Driver: http://localhost:5175 (`9111111111`, live 4-digit OTP)
- Admin: http://localhost:5173 (`9000000001` / `admin1234`)
- API: http://localhost:4000

The local demo uses `DEMO_MODE=true` and does not need XAMPP. Optional PostgreSQL setup is in `docs/INSTALL.md`.

Login OTP is still 4 digits. After a driver accepts a booking, the backend issues a 6-digit trip OTP, stores only the hash, and sends the customer booking details plus OTP by SMS and WhatsApp. The driver message never includes the OTP.

Default messaging is `NOTIFY_MODE=mock`, which prints SMS, WhatsApp, and email to the backend console at no cost. For free daily OTP SMS with no payment, connect SMSGate or textbee on an Android phone. Free OTP and invoice email need SMTP settings such as a Gmail App Password. Paid India SMS and WhatsApp still need Textplate, Fast2SMS, or Meta WhatsApp Cloud. After a trip, the customer can email, WhatsApp, or SMS the invoice. See [docs/otp-templates.md](docs/otp-templates.md).

Trip OTP APIs:

- `POST /api/v1/trips` create booking
- `POST /api/v1/driver/trips/:id/accept` accept and issue OTP
- `POST /api/v1/driver/trips/:id/verify-otp` assigned driver verifies OTP and starts the trip
- `POST /api/v1/trips/:id/resend-otp` customer resend after 60 seconds, max 3 times
- `POST /api/v1/trips/:id/cancel` cancel and invalidate OTP

## Render deploy

This repo includes `render.yaml` for a single free Render web service.

1. Push the repo to GitHub.
2. Open [Render Blueprints](https://dashboard.render.com/select-repo?type=blueprint) and select the repo.
3. Apply the Blueprint. Render builds the API plus customer, driver, and admin web apps.

After deploy:

- Customer: `https://dobbyauto.onrender.com/`
- Driver: `https://dobbyauto.onrender.com/driver/`
- Admin: `https://dobbyauto.onrender.com/admin/`
- APK downloads: `https://dobbyauto.onrender.com/download`
- Social setup: `https://dobbyauto.onrender.com/setup/social`
- Free ads: `https://dobbyauto.onrender.com/ads`

Set Render Environment to `NOTIFY_MODE=live` and add SMSGate or textbee keys from the Android gateway phone. Until those keys are present, Get OTP cannot deliver a code to the phone. See [docs/otp-templates.md](docs/otp-templates.md).
