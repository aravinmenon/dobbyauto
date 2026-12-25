# Create TN Ride Facebook, Instagram, and YouTube

Open the in-app guide: [http://localhost:4000/setup/social](http://localhost:4000/setup/social)

These accounts must be created while you are signed in to Facebook, Instagram, and Google. The project stores only the public page links and, separately, the login keys you copy from Meta and Google.

## 1. Facebook page

1. Open https://www.facebook.com/pages/create
2. Name the page **TN Ride**
3. Copy the page URL
4. Set `FACEBOOK_PAGE_URL=` that URL in `backend/.env`

## 2. Instagram

1. Create Instagram username `tnride.kaveripattinam` (`tnride` is not available)
2. Switch it to a professional account
3. Connect it to the TN Ride Facebook page
4. Set `INSTAGRAM_URL=` the profile URL
5. Post the ad images from `/ads` with the matching captions

Instagram is for follow and share. Customer and driver login stay on mobile OTP, Google, and Facebook.

## 3. YouTube

1. Open https://www.youtube.com/create_channel
2. Name the channel **TN Ride**
3. Set `YOUTUBE_URL=` the channel URL

## 4. Facebook login

1. Open https://developers.facebook.com/apps/creation/
2. Create app **TN Ride** and add Facebook Login
3. Add redirect URIs for localhost and `https://dobbyauto.onrender.com/`
4. Set `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET`

## 5. WhatsApp Cloud token

Use the same Meta app. Open WhatsApp → API Setup → Generate access token. Copy `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`. Meta issues this token only after you sign in. Free WhatsApp OTP can also be sent from the linked phone at `/notify/whatsapp`.

## 6. After saving

Restart the backend. Customer, driver, admin, and `/download` then show Follow buttons for the saved pages.

## 7. Free business ads

Open [http://localhost:4000/ads](http://localhost:4000/ads) or [https://dobbyauto.onrender.com/ads](https://dobbyauto.onrender.com/ads) to watch TN Ride ads and share them on Facebook, Instagram, YouTube, WhatsApp, X, Telegram, and LinkedIn. These are free house ads for the taxi business. Optional page URLs: `WHATSAPP_CHANNEL_URL`, `X_URL`, `TELEGRAM_URL`, `LINKEDIN_URL`.
