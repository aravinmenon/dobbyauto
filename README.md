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

Demo login OTP: `1234`

Free OTP delivery uses the built-in WhatsApp gateway. Open `/notify/whatsapp`, link WhatsApp on `9597072006`, then request OTP from the customer app. Free Textbelt SMS is blocked for Indian numbers.

## Render deploy

This repo includes `render.yaml` for a single free Render web service.

1. Push the repo to GitHub.
2. Open [Render Blueprints](https://dashboard.render.com/select-repo?type=blueprint) and select the repo.
3. Apply the Blueprint. Render builds the API plus customer, driver, and admin web apps.

After deploy:

- Customer: `https://<service>.onrender.com/`
- Driver: `https://<service>.onrender.com/driver/`
- Admin: `https://<service>.onrender.com/admin/`
- WhatsApp QR: `https://<service>.onrender.com/notify/whatsapp`

The Render service runs in demo mode with in-memory data. After each restart, open the WhatsApp QR page and link `9597072006` by scanning the QR or entering the pairing code. Live OTP then arrives on that WhatsApp number.
