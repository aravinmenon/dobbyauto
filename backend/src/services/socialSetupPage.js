const { publicSocialLinks } = require('../config/socialLinks');

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function statusLine(ready, readyText, waitText) {
  return `<p class="${ready ? 'ok' : 'wait'}">${ready ? readyText : waitText}</p>`;
}

function socialSetupPageHtml() {
  const social = publicSocialLinks();
  const facebookHref = social.facebookPageUrl || social.create.facebookPage;
  const instagramHref = social.instagramUrl || social.create.instagram;
  const youtubeHref = social.youtubeUrl || social.create.youtube;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Create TN Ride Facebook, Instagram, YouTube</title>
  <style>
    body { font-family: Arial, sans-serif; background: #fffdf5; color: #111827; margin: 0; padding: 24px; }
    .wrap { max-width: 720px; margin: 0 auto; display: grid; gap: 16px; }
    .card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 8px 24px rgba(0,0,0,.08); display: grid; gap: 10px; }
    h1, h2 { margin: 0; }
    p, li { line-height: 1.5; }
    ol { margin: 0; padding-left: 20px; }
    a.btn { display: inline-block; text-decoration: none; font-weight: 800; padding: 10px 14px; border-radius: 999px; color: #fff; }
    .fb { background: #1877F2; }
    .ig { background: #E1306C; }
    .yt { background: #FF0000; }
    .gold { background: linear-gradient(135deg, #facc15, #f59e0b); color: #111827; }
    .ok { color: #166534; font-weight: 700; margin: 0; }
    .wait { color: #92400e; font-weight: 700; margin: 0; }
    code { background: #f3f4f6; padding: 1px 6px; border-radius: 6px; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Create TN Ride social pages</h1>
      <p>Live TN Ride site: <a href="https://dobbyauto.onrender.com">https://dobbyauto.onrender.com</a>. Use your own Facebook, Instagram, and YouTube login. After the pages exist, paste the public URLs into Render Environment and restart the API.</p>
      <div class="row">
        <a class="btn fb" href="${escapeHtml(facebookHref)}" target="_blank" rel="noreferrer">${social.facebookPageReady ? 'Open Facebook page' : 'Create Facebook page'}</a>
        <a class="btn ig" href="${escapeHtml(instagramHref)}" target="_blank" rel="noreferrer">${social.instagramReady ? 'Open Instagram' : 'Create Instagram'}</a>
        <a class="btn yt" href="${escapeHtml(youtubeHref)}" target="_blank" rel="noreferrer">${social.youtubeReady ? 'Open YouTube' : 'Create YouTube channel'}</a>
      </div>
    </div>

    <div class="card">
      <h2>1. Facebook page</h2>
      ${statusLine(social.facebookPageReady, `Saved page: ${escapeHtml(social.facebookPageUrl)}`, 'No Facebook page URL saved yet.')}
      <ol>
        <li>Open <a href="${escapeHtml(social.create.facebookPage)}" target="_blank" rel="noreferrer">facebook.com/pages/create</a> while signed in.</li>
        <li>Page name: <b>TN Ride</b>. Category: Taxi service or Travel company.</li>
        <li>Add Kaveripattinam, phone, and <code>https://dobbyauto.onrender.com</code>.</li>
        <li>Copy the page URL, for example <code>https://www.facebook.com/tnride</code>.</li>
        <li>Set Render Environment <code>FACEBOOK_PAGE_URL=</code> that link.</li>
      </ol>
    </div>

    <div class="card">
      <h2>2. Instagram</h2>
      ${statusLine(social.instagramReady, `Saved profile: ${escapeHtml(social.instagramUrl)}`, 'No Instagram URL saved yet.')}
      <ol>
        <li>Open <a href="${escapeHtml(social.create.instagram)}" target="_blank" rel="noreferrer">instagram.com</a> and create <b>tnride.kaveripattinam</b>. The username <b>tnride</b> is not available.</li>
        <li>Switch to a professional account: Settings → Account type → Professional.</li>
        <li>Connect it to the TN Ride Facebook page in Meta Business Suite.</li>
        <li>Copy the profile URL, for example <code>https://www.instagram.com/tnride.kaveripattinam</code>.</li>
        <li>Set Render Environment <code>INSTAGRAM_URL=https://www.instagram.com/tnride.kaveripattinam/</code>.</li>
        <li>Post the free PNG ads from <a href="https://dobbyauto.onrender.com/ads">https://dobbyauto.onrender.com/ads</a> as normal Instagram photos. Use <b>New post → Post</b>.</li>
        <li>Skip <b>Ad preferences / Ad topics</b>. That Meta screen only controls ads shown to a personal account.</li>
        <li>Skip <b>Professional dashboard → Ad tools</b>, <b>Create ad</b>, and <b>Billing &amp; payments</b>. Those are paid ads.</li>
      </ol>
      <p>Instagram is used for follow and share. Rider login stays on mobile OTP, Google, and Facebook.</p>
    </div>

    <div class="card">
      <h2>3. YouTube channel</h2>
      ${statusLine(social.youtubeReady, `Saved channel: ${escapeHtml(social.youtubeUrl)}`, 'No YouTube URL saved yet.')}
      <ol>
        <li>Sign in to Google and open <a href="${escapeHtml(social.create.youtube)}" target="_blank" rel="noreferrer">youtube.com/create_channel</a>.</li>
        <li>Channel name: <b>TN Ride</b>.</li>
        <li>Upload a short booking demo or driver intro if you have one.</li>
        <li>Copy the channel URL, for example <code>https://www.youtube.com/@tnride</code>.</li>
        <li>Set Render Environment <code>YOUTUBE_URL=</code> that link.</li>
      </ol>
    </div>

    <div class="card">
      <h2>4. Facebook login for this project</h2>
      ${statusLine(social.facebookLoginEnabled, 'Facebook App ID is saved. Live Facebook login can start.', 'Facebook App ID is empty. Live login currently uses the demo Facebook prompt.')}
      <ol>
        <li>Open <a href="${escapeHtml(social.create.metaApp)}" target="_blank" rel="noreferrer">Meta for Developers</a> and sign in.</li>
        <li>Create an app named <b>TN Ride</b>.</li>
        <li>Add the Facebook Login product.</li>
        <li>Valid OAuth redirect URIs: <code>https://dobbyauto.onrender.com/</code> and <code>https://dobbyauto.onrender.com/driver/</code>.</li>
        <li>Copy App ID and App Secret into <code>FACEBOOK_APP_ID</code> and <code>FACEBOOK_APP_SECRET</code>.</li>
      </ol>
    </div>

    <div class="card">
      <h2>5. WhatsApp Cloud token from the same Meta app</h2>
      ${statusLine(social.whatsappCloudReady, 'WhatsApp Cloud token and phone number ID are saved.', 'WhatsApp Cloud token is empty. Free WhatsApp still works after linking /notify/whatsapp.')}
      <ol>
        <li>In the same Meta app, add WhatsApp and open API Setup.</li>
        <li>Click Generate access token. Copy the token and the Phone number ID.</li>
        <li>Add your tester phone, then paste <code>WHATSAPP_TOKEN</code> and <code>WHATSAPP_PHONE_NUMBER_ID</code>.</li>
        <li>The temporary token expires. For a longer token, create a system user in Meta Business Settings.</li>
      </ol>
      <p>A token cannot be created from this server. Meta issues it only after you sign in. Free OTP can also go out from the linked phone at <a href="https://dobbyauto.onrender.com/notify/whatsapp">https://dobbyauto.onrender.com/notify/whatsapp</a>.</p>
    </div>

    <div class="card">
      <h2>6. Google login</h2>
      ${statusLine(social.googleLoginEnabled, 'Google Client ID is saved.', 'Google Client ID is empty. Live login currently uses the demo Google prompt.')}
      <ol>
        <li>Open <a href="${escapeHtml(social.create.googleOAuth)}" target="_blank" rel="noreferrer">Google Cloud credentials</a>.</li>
        <li>Create an OAuth client of type Web application.</li>
        <li>Authorized JavaScript origins: <code>https://dobbyauto.onrender.com</code>.</li>
        <li>Copy the client ID into <code>GOOGLE_CLIENT_ID</code>.</li>
      </ol>
    </div>

    <div class="card">
      <h2>7. Free business ads on other social media</h2>
      <p>TN Ride shows free in-app ads and a public watch page. Share those ads on WhatsApp, X, Telegram, LinkedIn, Facebook, and Instagram at no cost. Paid Boost, Ad tools, Create ad, and Billing are unused.</p>
      <ol>
        <li>Open <a href="https://dobbyauto.onrender.com/ads">https://dobbyauto.onrender.com/ads</a> and watch the rotating TN Ride ads.</li>
        <li>Use Share this ad to post on Facebook, WhatsApp, X, Telegram, and LinkedIn.</li>
        <li>Create WhatsApp Channel, X, Telegram, and LinkedIn pages, then save the URLs.</li>
      </ol>
      <a class="btn gold" href="https://dobbyauto.onrender.com/ads">Watch TN Ride ads</a>
    </div>

    <div class="card">
      <h2>Save the links</h2>
      <p>Add these to Render Environment after you create the pages:</p>
      <pre>FACEBOOK_PAGE_URL=
INSTAGRAM_URL=https://www.instagram.com/tnride.kaveripattinam/
YOUTUBE_URL=
WHATSAPP_CHANNEL_URL=
X_URL=
TELEGRAM_URL=
LINKEDIN_URL=
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=
GOOGLE_CLIENT_ID=
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=</pre>
      <a class="btn gold" href="https://dobbyauto.onrender.com">Back to TN Ride</a>
    </div>
  </div>
</body>
</html>`;
}

module.exports = { socialSetupPageHtml };
