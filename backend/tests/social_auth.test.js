const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_social_auth_tests';

const app = require('../src/app');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Google and Facebook social auth authenticate and persist user in DB', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const cfgRes = await fetch(`${baseUrl}/api/v1/auth/social-config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.equal(cfg.demoSocialLogin, true);

    const gRes = await fetch(`${baseUrl}/api/v1/auth/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        role: 'customer',
        language: 'en',
        demoProfile: { name: 'Google Rider', email: 'google.rider@gmail.com' },
      }),
    });
    assert.equal(gRes.status, 200);
    const gData = await gRes.json();
    assert.ok(gData.token);
    assert.equal(gData.user.auth_provider, 'google');
    assert.equal(gData.user.email, 'google.rider@gmail.com');
    assert.equal(gData.needsProfile, true);

    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${gData.token}` },
    });
    assert.equal(meRes.status, 200);
    const me = await meRes.json();
    assert.equal(me.user.id, gData.user.id);
    assert.equal(me.user.auth_provider, 'google');

    const fbRes = await fetch(`${baseUrl}/api/v1/auth/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'facebook',
        role: 'customer',
        language: 'ta',
        demoProfile: { name: 'FB Rider', email: 'fb.rider@fb.com' },
      }),
    });
    assert.equal(fbRes.status, 200);
    const fbData = await fbRes.json();
    assert.ok(fbData.token);
    assert.equal(fbData.user.auth_provider, 'facebook');
    assert.equal(fbData.user.email, 'fb.rider@fb.com');

    // Re-login with same Facebook profile returns same persisted user ID
    const fbRes2 = await fetch(`${baseUrl}/api/v1/auth/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'facebook',
        role: 'customer',
        language: 'ta',
        demoProfile: { name: 'FB Rider', email: 'fb.rider@fb.com' },
      }),
    });
    assert.equal(fbRes2.status, 200);
    const fbData2 = await fbRes2.json();
    assert.equal(fbData2.user.id, fbData.user.id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
