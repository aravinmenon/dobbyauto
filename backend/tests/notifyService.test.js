const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';
process.env.FREE_SMS = 'false';
process.env.FREE_WHATSAPP_GATEWAY = 'false';
process.env.TEXTBELT_API_KEY = '';

const {
  normalizePhone,
  maskPhone,
  whatsappDeepLink,
  smsDeepLink,
  rideRequestText,
  rideAcceptedCustomerDetailsText,
  notifyPhone,
  providerStatus,
} = require('../src/services/notifyService');

test('normalizes Indian phone numbers and builds free deep links', () => {
  assert.equal(normalizePhone('+91 91111 11111'), '9111111111');
  assert.equal(maskPhone('9111111111'), '******1111');
  assert.match(whatsappDeepLink('9111111111', 'New ride'), /^https:\/\/wa\.me\/919111111111\?text=/);
  assert.match(smsDeepLink('9111111111', 'New ride'), /^sms:\+919111111111\?body=/);
});

test('accepted booking details omit the trip OTP', () => {
  const text = rideAcceptedCustomerDetailsText(
    {
      id: 'trip-1',
      pickup_address: 'Bus Stand',
      drop_address: 'Market',
      estimated_fare: 40,
      created_at: '2026-12-23T06:00:00.000Z',
    },
    { name: 'Senthil Kumar', phone: '9111111111', vehicle_number: 'TN-24-AB-1042' }
  );
  assert.match(text, /Senthil Kumar/);
  assert.match(text, /Bus Stand/);
  assert.equal(text.includes('OTP'), false);
});

test('ride request text includes pickup, drop, and fare without ride OTP', () => {
  const text = rideRequestText({
    vehicle_type: 'auto',
    pickup_address: 'Bus Stand',
    drop_address: 'Market',
    estimated_fare: 40,
    ride_otp: '4321',
  });
  assert.match(text, /Bus Stand/);
  assert.match(text, /Market/);
  assert.match(text, /Rs.40/);
  assert.equal(text.includes('4321'), false);
});

test('demo notify sends OTP over free SMS and WhatsApp fallbacks', async () => {
  const result = await notifyPhone('9597072006', 'Your TN Ride OTP is 1234. Valid for 5 minutes.', { otp: '1234' });
  assert.equal(result.sms.ok, true);
  assert.equal(result.whatsapp.ok, true);
  assert.equal(result.sms.provider, 'mock-sms');
  assert.equal(result.whatsapp.provider, 'mock-whatsapp');
  assert.equal(result.liveSms, false);
  assert.equal(result.liveWhatsApp, false);
});

test('provider status reports demo channels until live API keys are set', () => {
  const status = providerStatus();
  assert.equal(status.liveSms, false);
  assert.equal(status.liveWhatsApp, false);
  assert.equal(status.notifyMode, 'mock');
  assert.equal(status.smsProvider, 'mock-sms');
  assert.equal(status.whatsappProvider, 'mock-whatsapp');
});

test('fast2sms keys stay unused while notify mode is mock', async () => {
  process.env.FAST2SMS_API_KEY = 'test-fast2sms-key';
  const status = providerStatus();
  const result = await notifyPhone('9597072006', 'Your TN Ride OTP is 1234. Valid for 5 minutes.', { otp: '1234' });
  delete process.env.FAST2SMS_API_KEY;
  assert.equal(status.notifyMode, 'mock');
  assert.equal(status.liveSms, false);
  assert.deepEqual(status.smsProviders, []);
  assert.equal(result.sms.provider, 'mock-sms');
});

test('free android sms gateway keys stay unused while notify mode is mock', async () => {
  process.env.SMSGATE_USERNAME = 'demo-user';
  process.env.SMSGATE_PASSWORD = 'demo-pass';
  process.env.TEXTBEE_API_KEY = 'demo-textbee-key';
  const status = providerStatus();
  const result = await notifyPhone('9597072006', 'Your TN Ride OTP is 1234. Valid for 5 minutes.', { otp: '1234' });
  delete process.env.SMSGATE_USERNAME;
  delete process.env.SMSGATE_PASSWORD;
  delete process.env.TEXTBEE_API_KEY;
  assert.equal(status.notifyMode, 'mock');
  assert.equal(status.liveSms, false);
  assert.deepEqual(status.smsProviders, []);
  assert.equal(result.sms.provider, 'mock-sms');
});

test('textplate keys stay unused while notify mode is mock', async () => {
  process.env.TEXTPLATE_API_TOKEN = 'test-token';
  process.env.TEXTPLATE_TEMPLATE_ID = 'otp-template';
  const status = providerStatus();
  const result = await notifyPhone('9597072006', 'Your TN Ride OTP is 1234. Valid for 5 minutes.', { otp: '1234' });
  delete process.env.TEXTPLATE_API_TOKEN;
  delete process.env.TEXTPLATE_TEMPLATE_ID;
  assert.equal(status.notifyMode, 'mock');
  assert.equal(status.liveSms, false);
  assert.deepEqual(status.smsProviders, []);
  assert.equal(result.sms.provider, 'mock-sms');
});
