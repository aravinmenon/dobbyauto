const { publicBusinessAds } = require('../config/businessAds');

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function adsPageHtml() {
  const data = publicBusinessAds();
  const adsJson = JSON.stringify(data.ads).replace(/</g, '\\u003c');
  const shareText = data.shareText;
  const site = 'https://dobbyauto.onrender.com';
  const encodedText = encodeURIComponent(`${shareText} ${site}`);
  const encodedUrl = encodeURIComponent(site);
  const social = data.social;

  const follow = [
    { name: 'Facebook', href: social.facebookPageUrl || social.create.facebookPage, color: '#1877F2' },
    { name: 'Instagram', href: social.instagramUrl || social.create.instagram, color: '#E1306C' },
    { name: 'YouTube', href: social.youtubeUrl || social.create.youtube, color: '#FF0000' },
    { name: 'WhatsApp', href: social.whatsappUrl || `https://wa.me/?text=${encodedText}`, color: '#16a34a' },
    { name: 'X', href: social.xUrl || `https://twitter.com/intent/tweet?text=${encodedText}`, color: '#111827' },
    { name: 'Telegram', href: social.telegramUrl || `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(shareText)}`, color: '#229ED9' },
    { name: 'LinkedIn', href: social.linkedinUrl || `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, color: '#0A66C2' },
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Watch TN Ride business ads</title>
  <style>
    body { font-family: Arial, sans-serif; background: #fffdf5; color: #111827; margin: 0; padding: 24px; }
    .wrap { max-width: 520px; margin: 0 auto; display: grid; gap: 16px; }
    .card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 8px 24px rgba(0,0,0,.08); display: grid; gap: 12px; }
    .ad { min-height: 180px; border-radius: 16px; padding: 18px; display: grid; align-content: end; gap: 6px; }
    .creative { width: 100%; border-radius: 16px; background: #fff7d6; }
    .grid { display: grid; gap: 12px; }
    .yellow { background: #FFD000; color: #171717; }
    .dark { background: #171717; color: #fff; }
    .badge { font-size: 11px; font-weight: 800; letter-spacing: .04em; }
    h1, h2 { margin: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; }
    a.btn, button.btn { display: inline-block; border: 0; text-decoration: none; font-weight: 800; padding: 10px 14px; border-radius: 999px; color: #fff; cursor: pointer; }
    .gold { background: linear-gradient(135deg, #facc15, #f59e0b); color: #111827; }
    p { margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Watch TN Ride ads</h1>
      <p>Free business ads for TN Ride. Share them as normal posts. No Boost, Promote, or payment is needed.</p>
      <img id="ad-image" class="creative" alt="TN Ride ad" />
      <div id="ad" class="ad yellow">
        <div class="badge" id="ad-badge"></div>
        <h2 id="ad-title"></h2>
        <p id="ad-sub"></p>
      </div>
      <p id="ad-caption"></p>
      <div class="row">
        <button class="btn gold" type="button" id="next-ad">Watch next ad</button>
        <a class="btn gold" href="${site}">Book TN Ride</a>
      </div>
    </div>
    <div class="card">
      <h2>Share this ad</h2>
      <div class="row">
        <a class="btn" style="background:#1877F2" target="_blank" rel="noreferrer" href="https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}">Facebook</a>
        <a class="btn" style="background:#16a34a" target="_blank" rel="noreferrer" href="https://wa.me/?text=${encodedText}">WhatsApp</a>
        <a class="btn" style="background:#111827" target="_blank" rel="noreferrer" href="https://twitter.com/intent/tweet?text=${encodedText}">X</a>
        <a class="btn" style="background:#229ED9" target="_blank" rel="noreferrer" href="https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(shareText)}">Telegram</a>
        <a class="btn" style="background:#0A66C2" target="_blank" rel="noreferrer" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}">LinkedIn</a>
        <a class="btn" style="background:#E1306C" target="_blank" rel="noreferrer" href="${escapeHtml(social.instagramUrl || social.create.instagram)}">Instagram</a>
        <a class="btn" style="background:#FF0000" target="_blank" rel="noreferrer" href="${escapeHtml(social.youtubeUrl || social.create.youtube)}">YouTube</a>
      </div>
      <p>Post these as free Instagram photos on <b>tnride.kaveripattinam</b>. Download the PNG, then paste this caption:</p>
      <p>Skip Meta <b>Ad preferences / Ad topics</b>. That screen only controls ads Instagram shows to your personal account.</p>
      <p>Skip <b>Professional dashboard → Ad tools</b>, <b>Create ad</b>, and <b>Billing &amp; payments</b>. Those are paid ads. Use <b>New post → Post</b> instead.</p>
      <p><b id="share-caption">${escapeHtml(shareText)}</b></p>
      <div class="row">
        ${data.ads.map((ad) => {
          const png = ad.png || String(ad.image || '').replace(/\.svg$/i, '.png');
          const href = png.startsWith('http') ? png : `${site}${png}`;
          return `<a class="btn gold" download href="${escapeHtml(href)}">${escapeHtml(ad.title)}</a>`;
        }).join('')}
      </div>
    </div>
    <div class="card">
      <h2>Published ad creatives</h2>
      <div class="grid">
        ${data.ads.map((ad) => {
          const src = ad.png || ad.image;
          const href = String(src || '').startsWith('http') ? src : `${site}${src}`;
          return `<div><img class="creative" alt="${escapeHtml(ad.title)}" src="${escapeHtml(href)}" /><p><b>${escapeHtml(ad.title)}</b></p><p>${escapeHtml(ad.instagramCaption)}</p></div>`;
        }).join('')}
      </div>
    </div>
    <div class="card">
      <h2>Follow and watch</h2>
      <div class="row">
        ${follow.map((item) => `<a class="btn" style="background:${item.color}" target="_blank" rel="noreferrer" href="${escapeHtml(item.href)}">${escapeHtml(item.name)}</a>`).join('')}
      </div>
      <p><a href="${site}/setup/social">How to create Facebook, Instagram, and YouTube</a></p>
      <p><a href="${site}">Back to TN Ride</a></p>
    </div>
  </div>
  <script>
    const ads = ${adsJson};
    let index = 0;
    function showAd() {
      const ad = ads[index % ads.length];
      const box = document.getElementById('ad');
      box.className = 'ad ' + (ad.theme === 'dark' ? 'dark' : 'yellow');
      document.getElementById('ad-badge').textContent = ad.badge;
      document.getElementById('ad-title').textContent = ad.title;
      document.getElementById('ad-sub').textContent = ad.subtitle;
      document.getElementById('ad-image').src = '${site}' + (ad.png || ad.image);
      document.getElementById('ad-caption').textContent = ad.instagramCaption || '';
      document.getElementById('share-caption').textContent = ad.instagramCaption || '';
    }
    document.getElementById('next-ad').onclick = () => { index += 1; showAd(); };
    showAd();
    setInterval(() => { index += 1; showAd(); }, 5000);
  </script>
</body>
</html>`;
}

module.exports = { adsPageHtml };
