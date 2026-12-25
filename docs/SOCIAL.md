# Create TN Ride Facebook, Instagram, and YouTube

Open the live guide: [https://dobbyauto.onrender.com/setup/social](https://dobbyauto.onrender.com/setup/social)

These accounts must be created while you are signed in to Facebook, Instagram, and Google. The project stores only the public page links and, separately, the login keys you copy from Meta and Google.

## 1. Facebook page

1. Open https://www.facebook.com/pages/create
2. Name the page **TN Ride**
3. Copy the page URL
4. Set Render Environment `FACEBOOK_PAGE_URL=` that URL

## 2. Instagram

1. Open https://www.instagram.com/tnride.kaveripattinam/ (`tnride` is not available)
2. The account is already a professional Taxi Service profile
3. Connect it to the TN Ride Facebook page after that page exists
4. Set Render Environment `INSTAGRAM_URL=https://www.instagram.com/tnride.kaveripattinam/`
5. Post the free PNG ads from `/ads` as normal Instagram photos with **New post → Post**. Skip Ad preferences / Ad topics, Professional dashboard Ad tools, Create ad, and Billing. Those screens do not publish free TN Ride ads.

Instagram is for follow and share. Customer and driver login stay on mobile OTP, Google, and Facebook.

## 3. YouTube

1. Open https://www.youtube.com/create_channel
2. Name the channel **TN Ride**
3. Set Render Environment `YOUTUBE_URL=` the channel URL

## 4. Facebook login

1. Open https://developers.facebook.com/apps/creation/
2. Create app **TN Ride** and add Facebook Login
3. Add redirect URIs for `https://dobbyauto.onrender.com/` and `https://dobbyauto.onrender.com/driver/`
4. Set `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET`

## 5. WhatsApp Cloud token

Use the same Meta app. Open WhatsApp → API Setup → Generate access token. Copy `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`. Meta issues this token only after you sign in. Free WhatsApp OTP can also be sent from the linked phone at `/notify/whatsapp`.

## 6. After saving

Restart the live API. Customer, driver, admin, and `/download` then show Follow buttons for the saved pages.

## 7. Free business ads

Open [https://dobbyauto.onrender.com/ads](https://dobbyauto.onrender.com/ads) to watch TN Ride ads and share them on Facebook, Instagram, YouTube, WhatsApp, X, Telegram, and LinkedIn. These are free house ads for the taxi business. Post the PNG files as normal social posts. Paid Boost is not required. Optional page URLs: `WHATSAPP_CHANNEL_URL`, `X_URL`, `TELEGRAM_URL`, `LINKEDIN_URL`.
