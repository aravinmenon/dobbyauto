const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_social_links_tests';
process.env.FACEBOOK_PAGE_URL = 'https://www.facebook.com/tnride';
process.env.INSTAGRAM_URL = 'https://www.instagram.com/tnride';
process.env.YOUTUBE_URL = 'javascript:alert(1)';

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

test('public social links expose Facebook and Instagram and reject unsafe YouTube URLs', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/v1/public/social`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.facebookPageUrl, 'https://www.facebook.com/tnride');
    assert.equal(data.instagramUrl, 'https://www.instagram.com/tnride');
    assert.equal(data.youtubeUrl, null);
    assert.equal(data.facebookPageReady, true);
    assert.equal(data.youtubeReady, false);
    assert.equal(data.setupPage, 'https://dobbyauto.onrender.com/setup/social');
    assert.equal(data.adsPage, 'https://dobbyauto.onrender.com/ads');
    assert.equal(data.liveSite, 'https://dobbyauto.onrender.com');

    const page = await fetch(`${baseUrl}/setup/social`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Create TN Ride social pages/);
    assert.match(html, /facebook.com\/pages\/create/);
    assert.match(html, /instagram.com/);
    assert.match(html, /youtube.com\/create_channel/);
    assert.match(html, /WHATSAPP_TOKEN/);
    assert.match(html, /Ad preferences/);
    assert.match(html, /Ad tools/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
