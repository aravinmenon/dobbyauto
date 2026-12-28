const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_username_auth_tests';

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

test('Username/password first-time setup, login, wrong password, duplicate username, forgot password, and profile updates', async () => {
  const { server, baseUrl } = await startServer();
  try {
    // 1. Existing/first-time customer logs in via OTP -> needsCredentials = true
    const otpLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9866666661', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    assert.ok(otpLogin.token);
    assert.equal(otpLogin.user.needsCredentials, true);

    // 2. Set username and password
    const setRes = await fetch(`${baseUrl}/api/v1/auth/set-credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otpLogin.token}` },
      body: JSON.stringify({ username: 'Aravin_TN', password: 'password123' }),
    });
    assert.equal(setRes.status, 200);
    const setData = await setRes.json();
    assert.equal(setData.needsCredentials, false);
    assert.equal(setData.user.username, 'Aravin_TN');
    assert.equal(setData.user.password_hash, undefined);

    // 3. Next login with case-insensitive username + password
    const pwLogin = await fetch(`${baseUrl}/api/v1/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aravin_tn', password: 'password123', role: 'customer' }),
    });
    assert.equal(pwLogin.status, 200);

    // 4. Role separation: customer cannot log into driver role
    const wrongRole = await fetch(`${baseUrl}/api/v1/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aravin_tn', password: 'password123', role: 'driver' }),
    });
    assert.equal(wrongRole.status, 401);

    // 5. Wrong password rejected
    const wrongPw = await fetch(`${baseUrl}/api/v1/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aravin_tn', password: 'wrongpassword', role: 'customer' }),
    });
    assert.equal(wrongPw.status, 401);

    // 6. Duplicate username (case-insensitive) rejected for another user
    const user2Login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9866666662', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    const dupRes = await fetch(`${baseUrl}/api/v1/auth/set-credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Login.token}` },
      body: JSON.stringify({ username: 'ARAVIN_TN', password: 'password456' }),
    });
    assert.equal(dupRes.status, 409);

    // 7. Forgot password -> reset -> login with new password
    const resetRes = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9866666661', otp: '1234', newPassword: 'newpassword99', role: 'customer' }),
    });
    assert.equal(resetRes.status, 200);
    const pwLogin2 = await fetch(`${baseUrl}/api/v1/auth/password-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aravin_tn', password: 'newpassword99', role: 'customer' }),
    });
    assert.equal(pwLogin2.status, 200);

    // 8. Profile: avatar + OTP-verified phone change
    const avRes = await fetch(`${baseUrl}/api/v1/auth/avatar`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otpLogin.token}` },
      body: JSON.stringify({ avatarUrl: 'https://example.com/avatar.png' }),
    });
    assert.equal(avRes.status, 200);
    const phRes = await fetch(`${baseUrl}/api/v1/auth/change-phone`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otpLogin.token}` },
      body: JSON.stringify({ phone: '9866666669', otp: '1234' }),
    });
    assert.equal(phRes.status, 200);
    const phData = await phRes.json();
    assert.equal(phData.user.phone, '9866666669');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
