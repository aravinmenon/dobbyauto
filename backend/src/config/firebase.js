const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');
const env = require('./env');

let initialized = false;

function initFirebase() {
  if (initialized || !env.firebaseServiceAccountPath) return;
  const resolved = path.resolve(env.firebaseServiceAccountPath);
  if (!fs.existsSync(resolved)) {
    console.warn(`Firebase service account not found at ${resolved}. Push notifications disabled.`);
    return;
  }
  const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  initialized = true;
}

initFirebase();

async function sendPushNotification(fcmToken, title, body, data = {}) {
  if (!initialized || !fcmToken) return false;
  try {
    await admin.messaging().send({
      token: fcmToken,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    });
    return true;
  } catch (err) {
    console.error('FCM push failed:', err.message);
    return false;
  }
}

module.exports = { sendPushNotification };
