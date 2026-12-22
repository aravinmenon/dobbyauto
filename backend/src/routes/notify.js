const express = require('express');
const { providerStatus } = require('../services/notifyService');
const { getStatus, getQrDataUrl, startWhatsAppGateway } = require('../services/whatsappGateway');

const router = express.Router();

router.get('/status', (_req, res) => {
  res.json({
    ...providerStatus(),
    whatsappGateway: getStatus(),
  });
});

router.get('/whatsapp', async (_req, res, next) => {
  try {
    await startWhatsAppGateway();
    return res.json({
      ...getStatus(),
      qrDataUrl: await getQrDataUrl(),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/whatsapp/page', async (_req, res, next) => {
  try {
    await startWhatsAppGateway();
    const status = getStatus();
    const qrDataUrl = await getQrDataUrl();
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TN Ride Free WhatsApp Link</title>
  <style>
    body { font-family: Arial, sans-serif; background: #fffdf5; color: #111827; margin: 0; padding: 24px; }
    .card { max-width: 420px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 8px 24px rgba(0,0,0,.08); text-align: center; }
    img { width: 280px; height: 280px; background: #f3f4f6; }
    .ok { color: #166534; font-weight: 700; }
    .wait { color: #92400e; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Free WhatsApp Gateway</h1>
    <p>Open WhatsApp → Linked devices → Link a device, then scan this QR.</p>
    <p class="${status.ready ? 'ok' : 'wait'}">${status.ready ? `Connected as ${status.connectedNumber || 'WhatsApp'}` : `Status: ${status.state}`}</p>
    ${qrDataUrl ? `<img alt="WhatsApp QR" src="${qrDataUrl}" />` : '<p>Waiting for QR or already connected.</p>'}
    ${status.pairingCode ? `<p>Pairing code: <b>${status.pairingCode}</b></p>` : ''}
    <p>After linking, OTP and ride alerts are sent on WhatsApp for free.</p>
  </div>
  <script>setTimeout(() => location.reload(), 4000)</script>
</body>
</html>`;
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'unsafe-inline'");
    return res.type('html').send(html);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
