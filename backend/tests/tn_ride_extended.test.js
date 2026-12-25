const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';
process.env.FREE_SMS = 'false';
process.env.FREE_WHATSAPP_GATEWAY = 'false';

const app = require('../src/app');
const { resetDemoState } = require('../src/config/demoStore');

async function jsonReq(baseUrl, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

test('TN RIDE extended features: home-data, coupon, sedan booking, invoice, driver earnings, admin reports', async () => {
  resetDemoState();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const homeRes = await jsonReq(baseUrl, '/api/v1/public/home-data');
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.data.cities.length >= 9);
    assert.ok(homeRes.data.travelPackages.length >= 3);
    assert.ok(homeRes.data.coupons.length >= 3);

    const custLogin = await jsonReq(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '9876543210', role: 'customer', language: 'en', otp: '1234' },
    });
    assert.equal(custLogin.status, 200);
    const custToken = custLogin.data.token;

    const couponRes = await jsonReq(baseUrl, '/api/v1/trips/validate-coupon', {
      method: 'POST',
      token: custToken,
      body: { code: 'TNRIDE50', fare: 250 },
    });
    assert.equal(couponRes.status, 200);
    assert.equal(couponRes.data.discountAmount, 50);

    const bookRes = await jsonReq(baseUrl, '/api/v1/trips', {
      method: 'POST',
      token: custToken,
      body: {
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Salem Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Yercaud Foothills',
        vehicleType: 'sedan',
        tripType: 'outstation',
        paymentMethod: 'online',
        couponCode: 'TNRIDE50',
      },
    });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.data.trip.coupon_code, 'TNRIDE50');

    const invRes = await jsonReq(baseUrl, `/api/v1/trips/${bookRes.data.trip.id}/invoice`, {
      token: custToken,
    });
    assert.equal(invRes.status, 200);
    assert.ok(invRes.data.invoice.invoiceNumber.startsWith('INV-'));
    assert.ok(invRes.data.invoice.share.mailtoLink.startsWith('mailto:'));

    const sendInv = await jsonReq(baseUrl, `/api/v1/trips/${bookRes.data.trip.id}/invoice/send`, {
      method: 'POST',
      token: custToken,
      body: { channels: ['email'] },
    });
    assert.equal(sendInv.status, 200);
    assert.equal(sendInv.data.send.email.ok, true);

    const drvLogin = await jsonReq(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '9111111111', role: 'driver', language: 'en', otp: '1234' },
    });
    const drvToken = drvLogin.data.token;

    const earnRes = await jsonReq(baseUrl, '/api/v1/driver/earnings', { token: drvToken });
    assert.equal(earnRes.status, 200);
    assert.ok(earnRes.data.breakdown);

    const wdRes = await jsonReq(baseUrl, '/api/v1/driver/withdraw', {
      method: 'POST',
      token: drvToken,
      body: { amount: 250 },
    });
    assert.equal(wdRes.status, 201);

    const adminLogin = await jsonReq(baseUrl, '/api/v1/auth/admin-login', {
      method: 'POST',
      body: { phone: '9000000001', password: 'admin1234' },
    });
    const adminToken = adminLogin.data.token;

    const csvRes = await jsonReq(baseUrl, '/api/v1/admin/reports/detailed?format=csv', {
      token: adminToken,
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.data.includes('Trip ID,Status,Vehicle'));

    const favRes = await jsonReq(baseUrl, '/api/v1/auth/favourites', {
      method: 'POST',
      token: custToken,
      body: { label: 'Temple', address: 'Meenakshi Temple', lat: 9.9195, lng: 78.1193 },
    });
    assert.equal(favRes.status, 201);

    const payRes = await jsonReq(baseUrl, '/api/v1/admin/payments', { token: adminToken });
    assert.equal(payRes.status, 200);
    assert.ok(payRes.data.payments.length >= 1);

    const vehRes = await jsonReq(baseUrl, '/api/v1/admin/vehicles', { token: adminToken });
    assert.equal(vehRes.status, 200);
    assert.ok(vehRes.data.categories.length >= 6);

    const forgot = await jsonReq(baseUrl, '/api/v1/auth/admin-forgot', {
      method: 'POST',
      body: { phone: '9000000001' },
    });
    assert.equal(forgot.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
