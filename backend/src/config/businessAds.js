const { publicSocialLinks } = require('./socialLinks');

const BUSINESS_ADS = [
  {
    id: 'ad-local',
    title: 'Book Auto from ₹40',
    titleTa: 'ஆட்டோ ₹40 முதல் புக் செய்யுங்கள்',
    subtitle: 'Kaveripattinam local rides with live trip OTP',
    subtitleTa: 'காவேரிப்பட்டினம் உள்ளூர் பயணம், நேரலை OTP',
    badge: 'FREE BUSINESS AD • TNRIDE50',
    theme: 'yellow',
    audience: 'all',
    cta: 'Book a ride',
    href: '/',
    image: '/ads/creatives/tnride-ad-local.svg',
    png: '/ads/creatives/tnride-ad-local.png',
    instagramCaption: 'Book Auto from ₹40 in Kaveripattinam. Use code TNRIDE50. Live OTP rides with TN Ride. https://dobbyauto.onrender.com #TNRide #Kaveripattinam #Taxi',
  },
  {
    id: 'ad-driver',
    title: 'Drive with TN Ride',
    titleTa: 'TN Ride உடன் ஓட்டுங்கள்',
    subtitle: 'Accept nearby bookings and earn every day',
    subtitleTa: 'அருகிலுள்ள புக்கிங்கை ஏற்று தினமும் சம்பாதியுங்கள்',
    badge: 'DRIVER PARTNER AD',
    theme: 'dark',
    audience: 'all',
    cta: 'Driver login',
    href: '/driver',
    image: '/ads/creatives/tnride-ad-driver.svg',
    png: '/ads/creatives/tnride-ad-driver.png',
    instagramCaption: 'Drive with TN Ride. Accept nearby bookings in Kaveripattinam and earn every day. https://dobbyauto.onrender.com/driver #TNRideDriver #TamilNaduJobs',
  },
  {
    id: 'ad-outstation',
    title: 'Outstation packages',
    titleTa: 'வெளியூர் பேக்கேஜ்கள்',
    subtitle: 'Ooty, Yercaud, Salem and Chennai trips',
    subtitleTa: 'ஊட்டி, ஏற்காடு, சேலம், சென்னை பயணங்கள்',
    badge: 'STARTING ₹2,199',
    theme: 'yellow',
    audience: 'all',
    cta: 'View packages',
    href: '/',
    image: '/ads/creatives/tnride-ad-outstation.svg',
    png: '/ads/creatives/tnride-ad-outstation.png',
    instagramCaption: 'TN Ride outstation packages to Ooty, Yercaud, Salem and Chennai from ₹2,199. https://dobbyauto.onrender.com #TNRide #Outstation',
  },
  {
    id: 'ad-watch',
    title: 'Watch TN Ride ads',
    titleTa: 'TN Ride விளம்பரங்களைப் பாருங்கள்',
    subtitle: 'Free Facebook, Instagram, YouTube and social ads',
    subtitleTa: 'இலவச Facebook, Instagram, YouTube விளம்பரங்கள்',
    badge: 'SOCIAL MEDIA ADS',
    theme: 'dark',
    audience: 'all',
    cta: 'Watch ads',
    href: '/ads',
    image: '/ads/creatives/tnride-ad-follow.svg',
    png: '/ads/creatives/tnride-ad-follow.png',
    instagramCaption: 'Follow TN Ride for Kaveripattinam taxi booking. Watch our ads and book Auto, cab, van or tempo. https://dobbyauto.onrender.com/ads #TNRide',
  },
];

function publicBusinessAds() {
  const social = publicSocialLinks();
  return {
    free: true,
    purpose: 'business',
    watchPage: 'https://dobbyauto.onrender.com/ads',
    ads: BUSINESS_ADS,
    shareText: 'TN Ride Kaveripattinam taxi booking. Book Auto, cab, van and tempo. Watch our ads and follow TN Ride.',
    social,
  };
}

module.exports = {
  BUSINESS_ADS,
  publicBusinessAds,
};
