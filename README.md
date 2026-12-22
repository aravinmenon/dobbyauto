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

The Render service runs in demo mode with in-memory data. Scan the WhatsApp QR after each restart if you want live WhatsApp alerts.
