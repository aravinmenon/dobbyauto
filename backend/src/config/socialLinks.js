function cleanUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

const LIVE_SITE = 'https://dobbyauto.onrender.com';
const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/tnride.kaveripattinam/';

const CREATE_LINKS = {
  facebookPage: 'https://www.facebook.com/pages/create',
  instagram: 'https://www.instagram.com/accounts/emailsignup/',
  youtube: 'https://www.youtube.com/create_channel',
  whatsapp: 'https://www.whatsapp.com/channel/',
  x: 'https://x.com/i/flow/signup',
  telegram: 'https://telegram.org/',
  linkedin: 'https://www.linkedin.com/company/setup/new/',
  metaApp: 'https://developers.facebook.com/apps/creation/',
  facebookLogin: 'https://developers.facebook.com/docs/facebook-login/',
  whatsappCloud: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started/',
  googleOAuth: 'https://console.cloud.google.com/apis/credentials',
};

function publicSocialLinks() {
  const facebookPageUrl = cleanUrl(process.env.FACEBOOK_PAGE_URL);
  const instagramUrl = cleanUrl(process.env.INSTAGRAM_URL) || cleanUrl(DEFAULT_INSTAGRAM_URL);
  const youtubeUrl = cleanUrl(process.env.YOUTUBE_URL);
  const whatsappUrl = cleanUrl(process.env.WHATSAPP_CHANNEL_URL);
  const xUrl = cleanUrl(process.env.X_URL);
  const telegramUrl = cleanUrl(process.env.TELEGRAM_URL);
  const linkedinUrl = cleanUrl(process.env.LINKEDIN_URL);
  return {
    facebookPageUrl: facebookPageUrl || null,
    instagramUrl: instagramUrl || null,
    youtubeUrl: youtubeUrl || null,
    whatsappUrl: whatsappUrl || null,
    xUrl: xUrl || null,
    telegramUrl: telegramUrl || null,
    linkedinUrl: linkedinUrl || null,
    facebookPageReady: Boolean(facebookPageUrl),
    instagramReady: Boolean(instagramUrl),
    youtubeReady: Boolean(youtubeUrl),
    whatsappReady: Boolean(whatsappUrl),
    xReady: Boolean(xUrl),
    telegramReady: Boolean(telegramUrl),
    linkedinReady: Boolean(linkedinUrl),
    liveSite: LIVE_SITE,
    adsPage: `${LIVE_SITE}/ads`,
    facebookLoginEnabled: Boolean(process.env.FACEBOOK_APP_ID),
    googleLoginEnabled: Boolean(process.env.GOOGLE_CLIENT_ID),
    whatsappCloudReady: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    setupPage: `${LIVE_SITE}/setup/social`,
    create: CREATE_LINKS,
  };
}

module.exports = {
  CREATE_LINKS,
  LIVE_SITE,
  DEFAULT_INSTAGRAM_URL,
  publicSocialLinks,
};
