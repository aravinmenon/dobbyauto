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
const { providerStatus } = require('./services/notifyService');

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
    landmarks: [
      { id: 'bus_stand', nameEn: 'Kaveripattinam Bus Stand', nameTa: 'காவேரிப்பட்டினம் பேருந்து நிலையம்', lat: 12.4231, lng: 78.2169 },
      { id: 'daily_market', nameEn: 'Kaveripattinam Daily Market', nameTa: 'தினசரி சந்தை (மார்க்கெட்)', lat: 12.4258, lng: 78.2194 },
      { id: 'krishnagiri_road', nameEn: 'Krishnagiri Road Junction', nameTa: 'கிருஷ்ணகிரி சாலை சந்திப்பு', lat: 12.4292, lng: 78.2175 },
      { id: 'govt_hospital', nameEn: 'Government Hospital', nameTa: 'அரசு மருத்துவமனை', lat: 12.4214, lng: 78.2138 },
      { id: 'palacode_road', nameEn: 'Palacode Road / Oldpet', nameTa: 'பாலக்கோடு சாலை / ஓல்டுபேட்டை', lat: 12.4198, lng: 78.2112 },
      { id: 'pennagaram_road', nameEn: 'Pennagaram Road', nameTa: 'பென்னாகரம் சாலை', lat: 12.4185, lng: 78.2218 },
      { id: 'weekly_shandy', nameEn: 'Weekly Shandy Ground', nameTa: 'வாரச் சந்தை திடல்', lat: 12.4275, lng: 78.2231 },
    ],
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/trips', tripRoutes);
app.use('/api/v1/driver', driverRoutes);
app.use('/api/v1/admin', adminRoutes);

const repoRoot = path.join(__dirname, '..', '..');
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
    if (req.path.startsWith('/api') || req.path.startsWith('/notify') || req.path === '/health') {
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
