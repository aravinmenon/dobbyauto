require('dotenv').config();

const demoMode = process.env.DEMO_MODE === 'true';

function required(name, fallback) {
  const val = process.env[name] || fallback;
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

const env = {
  demoMode,
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databaseUrl: required('DATABASE_URL', demoMode ? 'demo://in-memory' : undefined),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),
  jwtSecret: required('JWT_SECRET', demoMode ? 'dobbyauto_demo_jwt_secret_key_for_local_testing_2026' : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  authMode: process.env.AUTH_MODE || 'dev',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  facebookAppId: process.env.FACEBOOK_APP_ID || '',
  facebookAppSecret: process.env.FACEBOOK_APP_SECRET || '',
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
  osrmBaseUrl: process.env.OSRM_BASE_URL || 'https://router.project-osrm.org',
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  dispatchRadiiKm: String(process.env.DISPATCH_RADII_KM || '5,10,15')
    .split(',')
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isFinite(n) && n > 0),
  dispatchRoundSeconds: Math.max(1, Number(process.env.DISPATCH_ROUND_SECONDS || 15)),
  driverLocationMaxAgeSeconds: Math.max(10, Number(process.env.DRIVER_LOCATION_MAX_AGE_SECONDS || 180)),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
};

if (env.nodeEnv === 'production' && env.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

module.exports = env;
