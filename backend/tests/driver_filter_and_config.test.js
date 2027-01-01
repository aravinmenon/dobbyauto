const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_driver_filter_tests';

const app = require('../src/app');
const redisSvc = require('../src/config/redis');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Driver only sees/accepts matching vehicle type, hides other bookings while active, and Admin appConfig works', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const cust1 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888888801', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const cust2 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888888802', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const cust3 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888888803', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const autoDrv = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111111111', role: 'driver', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    // Ensure auto driver is online
    await fetch(`${baseUrl}/api/v1/driver/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${autoDrv.token}` },
      body: JSON.stringify({ isOnline: true, lat: 12.4231, lng: 78.2169 }),
    });

    // Book a SEDAN trip
    const sedanBook = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust1.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'sedan',
        tripType: 'local',
        paymentMethod: 'cash',
      }),
    }).then((r) => r.json());

    // Book two AUTO trips
    const autoBook1 = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust2.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'cash',
      }),
    }).then((r) => r.json());

    const autoBook2 = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust3.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'cash',
      }),
    }).then((r) => r.json());

    // Auto driver only sees AUTO trips (not SEDAN)
    const open1 = await fetch(`${baseUrl}/api/v1/driver/trips/open`, {
      headers: { Authorization: `Bearer ${autoDrv.token}` },
    }).then((r) => r.json());
    assert.ok(open1.trips.every((t) => t.vehicle_type === 'auto'));
    assert.ok(!open1.trips.some((t) => t.id === sedanBook.trip.id));

    // Auto driver cannot accept SEDAN trip -> 403
    const acceptSedan = await fetch(`${baseUrl}/api/v1/driver/trips/${sedanBook.trip.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${autoDrv.token}` },
    });
    assert.equal(acceptSedan.status, 403);

    // Auto driver accepts autoBook1 -> 200
    const acceptAuto1 = await fetch(`${baseUrl}/api/v1/driver/trips/${autoBook1.trip.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${autoDrv.token}` },
    });
    assert.equal(acceptAuto1.status, 200);

    // While active, open trips returns [] and accepting autoBook2 returns 409
    const openWhileActive = await fetch(`${baseUrl}/api/v1/driver/trips/open`, {
      headers: { Authorization: `Bearer ${autoDrv.token}` },
    }).then((r) => r.json());
    assert.equal(openWhileActive.trips.length, 0);

    const acceptAuto2 = await fetch(`${baseUrl}/api/v1/driver/trips/${autoBook2.trip.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${autoDrv.token}` },
    });
    assert.equal(acceptAuto2.status, 409);

    // Admin sets Android App Template, Screen Approval, and Dark Mode
    const adm = await fetch(`${baseUrl}/api/v1/auth/admin-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9000000001', password: 'admin1234' }),
    }).then((r) => r.json());
    assert.ok(adm.token);

    const cfgRes = await fetch(`${baseUrl}/api/v1/admin/settings/app-config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.token}` },
      body: JSON.stringify({
        themeMode: 'dark',
        androidTemplate: 'tn_ride_dark',
        requireScreenApproval: true,
        approvedScreens: ['home', 'tracking', 'profile'],
      }),
    });
    assert.equal(cfgRes.status, 200);
    const pub = await fetch(`${baseUrl}/api/v1/public/home-data`).then((r) => r.json());
    assert.equal(pub.appConfig.themeMode, 'dark');
    assert.equal(pub.appConfig.androidTemplate, 'tn_ride_dark');
    assert.deepEqual(pub.appConfig.approvedScreens, ['home', 'tracking', 'profile']);

    // Driver registration requires Admin approval before going online
    const regRes = await fetch(`${baseUrl}/api/v1/auth/driver-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Karthik Driver',
        phone: '9777777701',
        otp: '1234',
        vehicleType: 'sedan',
        vehicleNumber: 'TN-24-CD-4455',
        licenseNumber: 'TN2420260004455',
        vehicleModel: 'Swift Dzire',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.approvalStatus, 'pending');

    const onlineBeforeApproval = await fetch(`${baseUrl}/api/v1/driver/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ isOnline: true, lat: 12.4231, lng: 78.2169 }),
    });
    assert.equal(onlineBeforeApproval.status, 403);

    const approveRes = await fetch(`${baseUrl}/api/v1/admin/drivers/${regData.user.id}/approve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.token}` },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(approveRes.status, 200);

    const onlineAfterApproval = await fetch(`${baseUrl}/api/v1/driver/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ isOnline: true, lat: 12.4231, lng: 78.2169 }),
    });
    assert.equal(onlineAfterApproval.status, 200);

    // Book Same / Favorite Driver (RedTaxi / Uber / Rapido concept)
    const favCust = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888888809', role: 'customer', otp: '1234' }),
    }).then((r) => r.json());

    const saveFav = await fetch(`${baseUrl}/api/v1/auth/favorite-drivers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${favCust.token}` },
      body: JSON.stringify({ driverId: regData.user.id }),
    });
    assert.equal(saveFav.status, 201);

    const listFav = await fetch(`${baseUrl}/api/v1/auth/favorite-drivers`, {
      headers: { Authorization: `Bearer ${favCust.token}` },
    }).then((r) => r.json());
    assert.equal(listFav.drivers.length, 1);
    assert.equal(listFav.drivers[0].driverId, regData.user.id);

    const prefBook = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${favCust.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'sedan',
        tripType: 'local',
        paymentMethod: 'cash',
        preferredDriverId: regData.user.id,
      }),
    }).then((r) => r.json());
    assert.equal(prefBook.notifiedDrivers.length, 1);
    assert.equal(prefBook.notifiedDrivers[0].driverId, regData.user.id);

    // Common login routes Customer -> /, Driver -> /driver, Admin -> /admin
    const commonCust = await fetch(`${baseUrl}/api/v1/auth/common-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9888888809', otp: '1234' }),
    }).then((r) => r.json());
    assert.equal(commonCust.role, 'customer');
    assert.equal(commonCust.redirectPath, '/');

    const commonDrv = await fetch(`${baseUrl}/api/v1/auth/common-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9777777701', otp: '1234' }),
    }).then((r) => r.json());
    assert.equal(commonDrv.role, 'driver');
    assert.equal(commonDrv.redirectPath, '/driver');

    const commonAdm = await fetch(`${baseUrl}/api/v1/auth/common-password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '9000000001', password: 'admin1234' }),
    }).then((r) => r.json());
    assert.equal(commonAdm.role, 'admin');
    assert.equal(commonAdm.redirectPath, '/admin');
  } finally {
    await redisSvc.setDriverActiveTrip('33333333-3333-4333-8333-333333333331', null);
    await new Promise((resolve) => server.close(resolve));
  }
});
