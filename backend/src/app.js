const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');

const authRoutes = require('./routes/auth');
const tripRoutes = require('./routes/trips');
const driverRoutes = require('./routes/driver');
const adminRoutes = require('./routes/admin');
const notifyRoutes = require('./routes/notify');
const placesRoutes = require('./routes/places');
const { LANDMARKS } = require('./config/landmarks');
const { providerStatus } = require('./services/notifyService');
const catalogService = require('./services/catalogService');
const { publicSocialLinks } = require('./config/socialLinks');
const { socialSetupPageHtml } = require('./services/socialSetupPage');
const { emailSetupPageHtml } = require('./services/emailSetupPage');
const { publicBusinessAds } = require('./config/businessAds');
const { adsPageHtml } = require('./services/adsPage');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(','),
  })
);
app.use(express.json({ limit: '1mb' }));

// Basic rate limiting to protect your single VPS
app.use(
  '/api/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.nodeEnv === 'production' ? 2000 : 2500,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dobbyauto-backend', demoMode: env.demoMode, notify: providerStatus() });
});

app.get('/api/v1/notify/status', (_req, res) => {
  res.json(providerStatus());
});

app.get('/notify/whatsapp', (req, res, next) => {
  req.url = '/whatsapp/page';
  return notifyRoutes(req, res, next);
});

app.use('/api/v1/notify', notifyRoutes);

app.get('/api/v1/landmarks', (_req, res) => {
  res.json({
    city: 'Kaveripattinam',
    landmarks: LANDMARKS,
  });
});

app.get('/api/v1/public/home-data', async (_req, res, next) => {
  try {
    const data = await catalogService.getHomeData();
    res.json({ ...data, landmarks: LANDMARKS, social: publicSocialLinks(), ads: publicBusinessAds().ads });
  } catch (err) {
    next(err);
  }
});

app.get('/api/v1/public/social', (_req, res) => {
  res.json(publicSocialLinks());
});

app.get('/setup/social', (_req, res) => {
  res.type('html').send(socialSetupPageHtml());
});

app.get('/setup/email', (_req, res) => {
  res.type('html').send(emailSetupPageHtml());
});

app.get('/api/v1/public/ads', (_req, res) => {
  res.json(publicBusinessAds());
});

app.get('/ads', (_req, res) => {
  res.type('html').send(adsPageHtml());
});

app.use('/ads/creatives', express.static(path.join(__dirname, '..', 'ads')));

app.use('/api/v1/places', placesRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/trips', tripRoutes);
app.use('/api/v1/driver', driverRoutes);
app.use('/api/v1/admin', adminRoutes);

const repoRoot = path.join(__dirname, '..', '..');
const apkFiles = {
  'tnride-customer-0.1.3.apk': 'TN Ride Customer 0.1.3',
  'tnride-driver-0.2.1.apk': 'TN Ride Driver 0.2.1',
  'tnride-customer-0.1.2.apk': 'TN Ride Customer 0.1.2',
  'tnride-driver-0.2.0.apk': 'TN Ride Driver 0.2.0',
};

function resolveApkPath(file) {
  const candidates = [
    path.join(repoRoot, 'releases', file),
    path.join(__dirname, '..', 'releases', file),
    path.join(process.cwd(), 'releases', file),
    path.join(process.cwd(), '..', 'releases', file),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

app.get('/download', (_req, res) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Download TN Ride APK</title>
    <style>
      body { font-family: Inter, system-ui, sans-serif; background: #fffbeb; margin: 0; padding: 24px; color: #111827; }
      .card { max-width: 420px; margin: 40px auto; background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 10px 30px rgba(15,23,42,.08); display: grid; gap: 12px; }
      a { display: block; text-align: center; text-decoration: none; font-weight: 800; padding: 13px 16px; border-radius: 999px; }
      .gold { background: linear-gradient(135deg, #facc15, #f59e0b); color: #111827; }
      .dark { background: #111827; color: #facc15; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1 style="margin:0">Download TN Ride apps</h1>
      <p style="margin:0;color:#6b7280">Install the customer app or the driver app on Android.</p>
      <a class="gold" href="/downloads/tnride-customer-0.1.3.apk">Download Customer APK 0.1.3</a>
      <a class="dark" href="/downloads/tnride-driver-0.2.1.apk">Download Driver APK 0.2.1</a>
      <p style="margin:8px 0 0;color:#6b7280;font-size:13px">New: nearby place search, real vehicle photos, live trip OTP, and free invoice send by Email, WhatsApp, or SMS.</p>
      <p style="margin:0;color:#6b7280;font-size:12px">Backup: <a href="https://github.com/aravinmenon/dobbyauto/raw/main/releases/tnride-customer-0.1.3.apk" style="display:inline;padding:0;background:none;color:#b45309">Customer APK on GitHub</a> · <a href="https://github.com/aravinmenon/dobbyauto/raw/main/releases/tnride-driver-0.2.1.apk" style="display:inline;padding:0;background:none;color:#b45309">Driver APK on GitHub</a></p>
      <p style="margin:8px 0 0;font-weight:800">Follow TN Ride</p>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
        <a href="${publicSocialLinks().facebookPageUrl || publicSocialLinks().setupPage}" style="background:#1877F2;color:#fff">${publicSocialLinks().facebookPageReady ? 'Facebook' : 'Create Facebook'}</a>
        <a href="${publicSocialLinks().instagramUrl || publicSocialLinks().setupPage}" style="background:#E1306C;color:#fff">${publicSocialLinks().instagramReady ? 'Instagram' : 'Create Instagram'}</a>
        <a href="${publicSocialLinks().youtubeUrl || publicSocialLinks().setupPage}" style="background:#FF0000;color:#fff">${publicSocialLinks().youtubeReady ? 'YouTube' : 'Create YouTube'}</a>
      </div>
      <p style="margin:0;font-size:12px"><a href="${publicSocialLinks().setupPage}" style="display:inline;padding:0;background:none;color:#b45309">How to create Facebook, Instagram, and YouTube</a></p>
      <p style="margin:8px 0 0;font-weight:800">Free business ads</p>
      <a class="gold" href="${publicSocialLinks().adsPage}">Watch TN Ride social media ads</a>
    </div>
  </body>
</html>`);
});

app.get('/downloads/:file', (req, res) => {
  const file = path.basename(req.params.file);
  if (!apkFiles[file]) return res.status(404).json({ error: 'APK not found' });
  const fullPath = resolveApkPath(file);
  if (!fullPath) {
    return res.redirect(`https://github.com/aravinmenon/dobbyauto/raw/main/releases/${file}`);
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  return res.sendFile(fullPath);
});

const customerDist = path.join(repoRoot, 'customer-web', 'dist');
const driverDist = path.join(repoRoot, 'driver-web', 'dist');
const adminDist = path.join(repoRoot, 'admin-web', 'dist');

if (fs.existsSync(path.join(driverDist, 'index.html'))) {
  app.use('/driver', express.static(driverDist));
  app.get(['/driver', '/driver/*'], (_req, res) => {
    res.sendFile(path.join(driverDist, 'index.html'));
  });
}
if (fs.existsSync(path.join(adminDist, 'index.html'))) {
  app.use('/admin', express.static(adminDist));
  app.get(['/admin', '/admin/*'], (_req, res) => {
    res.sendFile(path.join(adminDist, 'index.html'));
  });
}
if (fs.existsSync(path.join(customerDist, 'index.html'))) {
  app.use(express.static(customerDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/notify') || req.path.startsWith('/setup') || req.path.startsWith('/ads') || req.path.startsWith('/downloads') || req.path === '/download' || req.path === '/health') {
      return next();
    }
    return res.sendFile(path.join(customerDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large (max 5 MB)' });
  }
  return res.status(err.status || 500).json({
    error: env.nodeEnv === 'production' ? 'Internal server error' : err.message,
  });
});

module.exports = app;
