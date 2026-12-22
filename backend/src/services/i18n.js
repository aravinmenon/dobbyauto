const messages = {
  en: {
    trip_requested: 'Searching for nearby autos...',
    trip_accepted: 'Driver accepted your ride!',
    trip_arrived: 'Your auto has arrived at the pickup point.',
    trip_started: 'Your ride has started.',
    trip_completed: 'Ride completed. Thank you for riding with dobbyauto!',
    trip_cancelled: 'Your ride was cancelled.',
    sos_received: 'SOS alert received! Help is being notified.',
  },
  ta: {
    trip_requested: 'அருகிலுள்ள ஆட்டோ தேடப்படுகிறது...',
    trip_accepted: 'ஓட்டுநர் உங்கள் பயணத்தை ஏற்றுக்கொண்டார்!',
    trip_arrived: 'உங்கள் ஆட்டோ பிக்அப் இடத்திற்கு வந்துவிட்டது.',
    trip_started: 'உங்கள் பயணம் தொடங்கியது.',
    trip_completed: 'பயணம் முடிந்தது. dobbyauto உடன் பயணித்ததற்கு நன்றி!',
    trip_cancelled: 'உங்கள் பயணம் ரத்து செய்யப்பட்டது.',
    sos_received: 'அவசர உதவி (SOS) பெறப்பட்டது! உடனடியாக நடவடிக்கை எடுக்கப்படுகிறது.',
  },
};

function t(lang = 'en', key) {
  const dict = messages[lang] || messages.en;
  return dict[key] || messages.en[key] || key;
}

module.exports = { t };
