# dobbyauto / TN Ride

Kaveripattinam auto, car, and goods booking app.

## Local demo

```bash
cd backend && npm install && npm start
cd customer-web && npm install && npm run dev
cd driver-web && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

- Customer: http://localhost:5174 (`9597072006`)
- Driver: http://localhost:5175 (`9111111111`)
- Admin: http://localhost:5173 (`9000000001` / `admin1234`)
- API: http://localhost:4000

Login OTP is still 4 digits. After a driver accepts a booking, the backend issues a 6-digit trip OTP, stores only the hash, and sends the customer booking details plus OTP by SMS and WhatsApp. The driver message never includes the OTP.

Default messaging is `NOTIFY_MODE=mock`, which prints SMS and WhatsApp to the backend console at no cost. For free daily OTP SMS with no payment, connect SMSGate or textbee on an Android phone. Paid India SMS and WhatsApp still need Textplate, Fast2SMS, or Meta WhatsApp Cloud. See [docs/otp-templates.md](docs/otp-templates.md).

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

- Customer: `https://<service>.onrender.com/`
- Driver: `https://<service>.onrender.com/driver/`
- Admin: `https://<service>.onrender.com/admin/`

Set Render Environment to `NOTIFY_MODE=live` and add SMSGate or textbee keys from the Android gateway phone. Until those keys are present, Get OTP cannot deliver a code to the phone. See [docs/otp-templates.md](docs/otp-templates.md).
