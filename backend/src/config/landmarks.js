const LANDMARKS = [
  { id: 'bus_stand', nameEn: 'Kaveripattinam Bus Stand', nameTa: 'காவேரிப்பட்டினம் பேருந்து நிலையம்', lat: 12.4231, lng: 78.2169 },
  { id: 'daily_market', nameEn: 'Kaveripattinam Daily Market', nameTa: 'தினசரி சந்தை (மார்க்கெட்)', lat: 12.4258, lng: 78.2194 },
  { id: 'krishnagiri_road', nameEn: 'Krishnagiri Road Junction', nameTa: 'கிருஷ்ணகிரி சாலை சந்திப்பு', lat: 12.4292, lng: 78.2175 },
  { id: 'govt_hospital', nameEn: 'Government Hospital', nameTa: 'அரசு மருத்துவமனை', lat: 12.4214, lng: 78.2138 },
  { id: 'palacode_road', nameEn: 'Palacode Road / Oldpet', nameTa: 'பாலக்கோடு சாலை / ஓல்டுபேட்டை', lat: 12.4198, lng: 78.2112 },
  { id: 'pennagaram_road', nameEn: 'Pennagaram Road', nameTa: 'பென்னாகரம் சாலை', lat: 12.4185, lng: 78.2218 },
  { id: 'weekly_shandy', nameEn: 'Weekly Shandy Ground', nameTa: 'வாரச் சந்தை திடல்', lat: 12.4275, lng: 78.2231 },
];

const REGIONAL_PLACES = [
  { id: 'krishnagiri_new_bus_stand', nameEn: 'Krishnagiri New Bus Stand', nameTa: 'கிருஷ்ணகிரி புதிய பேருந்து நிலையம்', lat: 12.5186, lng: 78.2137 },
  { id: 'krishnagiri_old_bus_stand', nameEn: 'Krishnagiri Old Bus Stand', nameTa: 'கிருஷ்ணகிரி பழைய பேருந்து நிலையம்', lat: 12.5266, lng: 78.2150 },
  { id: 'krishnagiri_collectorate', nameEn: 'Krishnagiri Collectorate', nameTa: 'கிருஷ்ணகிரி மாவட்ட ஆட்சியர் அலுவலகம்', lat: 12.5318, lng: 78.2115 },
  { id: 'bargur', nameEn: 'Bargur Bus Stand', nameTa: 'பர்கூர் பேருந்து நிலையம்', lat: 12.5416, lng: 78.3627 },
  { id: 'pochampalli', nameEn: 'Pochampalli Bus Stand', nameTa: 'போச்சம்பள்ளி பேருந்து நிலையம்', lat: 12.3372, lng: 78.3612 },
  { id: 'uthangarai', nameEn: 'Uthangarai Bus Stand', nameTa: 'ஊத்தங்கரை பேருந்து நிலையம்', lat: 12.2683, lng: 78.5364 },
  { id: 'palacode', nameEn: 'Palacode Bus Stand', nameTa: 'பாலக்கோடு பேருந்து நிலையம்', lat: 12.2974, lng: 78.0815 },
  { id: 'karimangalam', nameEn: 'Karimangalam', nameTa: 'காரிமங்கலம்', lat: 12.3036, lng: 78.2089 },
  { id: 'dharmapuri', nameEn: 'Dharmapuri Bus Stand', nameTa: 'தர்மபுரி பேருந்து நிலையம்', lat: 12.1277, lng: 78.1579 },
  { id: 'hosur', nameEn: 'Hosur Bus Stand', nameTa: 'ஓசூர் பேருந்து நிலையம்', lat: 12.7409, lng: 77.8253 },
  { id: 'rayakottai', nameEn: 'Rayakottai', nameTa: 'ராயக்கோட்டை', lat: 12.5177, lng: 78.0342 },
  { id: 'salem', nameEn: 'Salem New Bus Stand', nameTa: 'சேலம் புதிய பேருந்து நிலையம்', lat: 11.6691, lng: 78.1369 },
  { id: 'bangalore', nameEn: 'Bengaluru Silk Board', nameTa: 'பெங்களூரு சில்க் போர்டு', lat: 12.9177, lng: 77.6238 },
  { id: 'chennai', nameEn: 'Chennai Koyambedu', nameTa: 'சென்னை கோயம்பேடு', lat: 13.0694, lng: 80.1948 },
  { id: 'hogenakkal', nameEn: 'Hogenakkal Falls', nameTa: 'ஒகேனக்கல் அருவி', lat: 12.1186, lng: 77.7766 },
  { id: 'coimbatore', nameEn: 'Coimbatore Gandhipuram', nameTa: 'கோயம்புத்தூர் காந்திபுரம்', lat: 11.0183, lng: 76.9725 },
  { id: 'kgisl', nameEn: 'KGISL Campus Coimbatore', nameTa: 'கேஜிஐஎஸ்எல் வளாகம் கோயம்புத்தூர்', lat: 11.0824, lng: 76.9979 },
];

const LOCAL_AREA_KM = 35;

module.exports = { LANDMARKS, REGIONAL_PLACES, LOCAL_AREA_KM };
