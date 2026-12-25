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

const CREATE_LINKS = {
  facebookPage: 'https://www.facebook.com/pages/create',
  instagram: 'https://www.instagram.com/accounts/emailsignup/',
  youtube: 'https://www.youtube.com/create_channel',
  metaApp: 'https://developers.facebook.com/apps/creation/',
  facebookLogin: 'https://developers.facebook.com/docs/facebook-login/',
  whatsappCloud: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started/',
  googleOAuth: 'https://console.cloud.google.com/apis/credentials',
};

function publicSocialLinks() {
  const facebookPageUrl = cleanUrl(process.env.FACEBOOK_PAGE_URL);
  const instagramUrl = cleanUrl(process.env.INSTAGRAM_URL);
  const youtubeUrl = cleanUrl(process.env.YOUTUBE_URL);
  return {
    facebookPageUrl: facebookPageUrl || null,
    instagramUrl: instagramUrl || null,
    youtubeUrl: youtubeUrl || null,
    facebookPageReady: Boolean(facebookPageUrl),
    instagramReady: Boolean(instagramUrl),
    youtubeReady: Boolean(youtubeUrl),
    facebookLoginEnabled: Boolean(process.env.FACEBOOK_APP_ID),
    googleLoginEnabled: Boolean(process.env.GOOGLE_CLIENT_ID),
    whatsappCloudReady: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    setupPage: '/setup/social',
    create: CREATE_LINKS,
  };
}

module.exports = {
  CREATE_LINKS,
  publicSocialLinks,
};
