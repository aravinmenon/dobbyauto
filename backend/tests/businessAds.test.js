const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_business_ads_tests';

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

test('free business ads are public and the watch page can share them', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/v1/public/ads`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.free, true);
    assert.equal(data.purpose, 'business');
    assert.equal(data.watchPage, 'https://dobbyauto.onrender.com/ads');
    assert.ok(data.ads.length >= 4);
    assert.ok(data.ads.some((ad) => ad.id === 'ad-watch'));
    assert.ok(data.ads.every((ad) => ad.image && ad.png && ad.instagramCaption));

    const page = await fetch(`${baseUrl}/ads`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Watch TN Ride ads/);
    assert.match(html, /No Boost/);
    assert.match(html, /Ad preferences/);
    assert.match(html, /Ad tools/);
    assert.match(html, /facebook.com\/sharer/);
    assert.match(html, /wa.me/);
    assert.match(html, /instagram.com/);
    assert.match(html, /YouTube/);
    assert.match(html, /tnride-ad-local.svg/);
    assert.match(html, /tnride-ad-local.png/);

    const creative = await fetch(`${baseUrl}/ads/creatives/tnride-ad-local.svg`);
    assert.equal(creative.status, 200);
    assert.match(await creative.text(), /Book Auto/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
