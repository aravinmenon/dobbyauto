const crypto = require('crypto');
const env = require('../config/env');
const { gatewayEnabled, isReady, sendGatewayWhatsApp, getStatus } = require('./whatsappGateway');

function liveNotifyEnabled() {
  return process.env.NODE_ENV !== 'test';
}

function textbeltKey() {
  if (process.env.TEXTBELT_API_KEY) return process.env.TEXTBELT_API_KEY;
  if (process.env.FREE_SMS === 'true') return 'textbelt';
  return '';
}

function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

function maskPhone(raw) {
  const phone = normalizePhone(raw);
  if (phone.length !== 10) return '**********';
  return `******${phone.slice(-4)}`;
}

function e164(raw) {
  return `+91${normalizePhone(raw)}`;
}

function smsDeepLink(raw, text) {
  return `sms:${e164(raw)}?body=${encodeURIComponent(text)}`;
}

function whatsappDeepLink(raw, text) {
  return `https://wa.me/91${normalizePhone(raw)}?text=${encodeURIComponent(text)}`;
}

function isDemoNotify() {
  return env.demoMode || env.authMode === 'dev' || env.nodeEnv === 'test';
}

function liveSmsProvider() {
  if (!liveNotifyEnabled()) return null;
  if (process.env.SMSGATE_USERNAME && process.env.SMSGATE_PASSWORD) return 'smsgate';
  if (process.env.FAST2SMS_API_KEY) return 'fast2sms';
  if (process.env.TWOFACTOR_API_KEY) return '2factor';
  if (process.env.SENDSMSNOW_API_TOKEN) return 'sendsmsnow';
  // Free Textbelt cannot deliver SMS to Indian numbers.
  return null;
}

function liveWhatsAppProvider() {
  if (!liveNotifyEnabled()) return null;
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) return 'whatsapp-cloud';
  if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_WA_MESSAGE_ID && process.env.FAST2SMS_WA_PHONE_NUMBER_ID) {
    return 'fast2sms-whatsapp';
  }
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) return 'twilio-whatsapp';
  if (process.env.CALLMEBOT_API_KEY && process.env.CALLMEBOT_PHONE) return 'callmebot';
  if (gatewayEnabled()) return 'whatsapp-gateway';
  return null;
}

function providerStatus() {
  const sms = liveSmsProvider();
  const whatsapp = liveWhatsAppProvider();
  const gateway = getStatus();
  return {
    liveSms: Boolean(sms),
    liveWhatsApp: Boolean(whatsapp) && (whatsapp !== 'whatsapp-gateway' || gateway.ready),
    smsProvider: sms || 'demo-free-sms',
    whatsappProvider: whatsapp || 'demo-free-whatsapp',
    whatsappReady: whatsapp === 'whatsapp-gateway' ? gateway.ready : Boolean(whatsapp),
    qrPage: gateway.enabled ? gateway.qrPage : undefined,
    fast2smsSmartOtp: Boolean(process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_OTP_ID),
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

async function readBody(res) {
  const text = await res.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch {
    return { text, json: null };
  }
}

function apiMessage(json, raw, fallback) {
  const msg = json?.message ?? json?.Details ?? json?.error?.message ?? json?.error;
  if (Array.isArray(msg)) return msg.join(' ');
  if (msg) return String(msg);
  return raw || fallback;
}

function fail(provider, error, extra = {}) {
  return { ok: false, provider, error, live: true, ...extra };
}

function ok(provider, extra = {}) {
  return { ok: true, provider, live: true, ...extra };
}

async function sendFast2Sms({ phone, text, otp }) {
  const headers = {
    authorization: process.env.FAST2SMS_API_KEY,
    'Content-Type': 'application/json',
  };

  if (otp && process.env.FAST2SMS_OTP_ID) {
    const smsRes = await fetchWithTimeout('https://www.fast2sms.com/dev/otp/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mobile: phone,
        otp_id: process.env.FAST2SMS_OTP_ID,
        otp,
        otp_length: 4,
        otp_expiry: 5,
      }),
    });
    const { json, text: raw } = await readBody(smsRes);
    if (!smsRes.ok || json?.return !== true) {
      return fail('fast2sms', apiMessage(json, raw, 'Fast2SMS Smart OTP failed'));
    }
    return ok('fast2sms-smart-otp', { requestId: json.request_id, channel: 'sms+whatsapp' });
  }

  let body;
  if (otp) {
    body = { route: 'otp', variables_values: otp, numbers: phone };
  } else if (process.env.FAST2SMS_SENDER_ID && process.env.FAST2SMS_DLT_MESSAGE_ID) {
    body = {
      route: 'dlt',
      sender_id: process.env.FAST2SMS_SENDER_ID,
      message: process.env.FAST2SMS_DLT_MESSAGE_ID,
      variables_values: text.slice(0, 40),
      numbers: phone,
    };
  } else {
    body = { route: 'q', message: text, language: 'english', flash: 0, numbers: phone };
  }

  const smsRes = await fetchWithTimeout('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok || json?.return !== true) {
    return fail('fast2sms', apiMessage(json, raw, 'Fast2SMS delivery failed'));
  }
  return ok('fast2sms', { requestId: json.request_id });
}

async function sendTwoFactor({ phone, text, otp }) {
  const key = encodeURIComponent(process.env.TWOFACTOR_API_KEY);
  let url;
  let options = { method: 'POST' };

  if (otp) {
    const template = process.env.TWOFACTOR_OTP_TEMPLATE
      ? `/${encodeURIComponent(process.env.TWOFACTOR_OTP_TEMPLATE)}`
      : '';
    url = `https://2factor.in/API/V1/${key}/SMS/+91${phone}/${encodeURIComponent(otp)}${template}`;
  } else {
    url = `https://2factor.in/API/V1/${key}/ADDON_SERVICES/SEND/TSMS`;
    options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: process.env.TWOFACTOR_SENDER || 'TNRIDE',
        To: phone,
        Msg: text,
      }),
    };
  }

  const smsRes = await fetchWithTimeout(url, options);
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok || String(json?.Status || '').toLowerCase() !== 'success') {
    return fail('2factor', json?.Details || raw || '2Factor SMS delivery failed');
  }
  return ok('2factor', { requestId: json.Details });
}

async function sendSmsGate(phone, text) {
  const base = (process.env.SMSGATE_BASE_URL || 'https://api.sms-gate.app/3rdparty/v1').replace(/\/$/, '');
  const auth = Buffer.from(`${process.env.SMSGATE_USERNAME}:${process.env.SMSGATE_PASSWORD}`).toString('base64');
  const smsRes = await fetchWithTimeout(`${base}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      textMessage: { text },
      phoneNumbers: [e164(phone)],
    }),
  });
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok) {
    return fail('smsgate', apiMessage(json, raw, 'SMSGate delivery failed'));
  }
  return ok('smsgate', { requestId: json?.id });
}

async function sendTextbelt(phone, text) {
  const smsRes = await fetchWithTimeout('https://textbelt.com/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: e164(phone),
      message: text,
      key: textbeltKey(),
    }),
  });
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok || json?.success === false) {
    return fail('textbelt', json?.error || raw || 'Textbelt delivery failed');
  }
  return ok('textbelt', { quotaRemaining: json?.quotaRemaining });
}

async function sendSms(phone, text, { otp } = {}) {
  const to = normalizePhone(phone);
  if (to.length !== 10) {
    return { ok: false, provider: 'none', error: 'Invalid phone', live: false };
  }

  try {
    if (!liveNotifyEnabled()) {
      console.log(`[FREE DEMO SMS] To: ${e164(to)} | Message: ${text}`);
      return { ok: true, provider: 'demo-free-sms', demo: true, live: false };
    }

    if (process.env.SMSGATE_USERNAME && process.env.SMSGATE_PASSWORD) {
      return sendSmsGate(to, text);
    }

    if (process.env.SENDSMSNOW_API_TOKEN) {
      const smsRes = await fetchWithTimeout('https://www.sendsmsnow.com/api/v1/messages', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.SENDSMSNOW_API_TOKEN}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipientPhone: e164(to),
          senderName: process.env.SENDSMSNOW_SENDER || 'TNRIDE',
          body: text,
          requestKey: crypto.randomUUID(),
        }),
      });
      if (!smsRes.ok) return fail('sendsmsnow', 'SendSMSnow delivery failed');
      return ok('sendsmsnow');
    }

    if (process.env.FAST2SMS_API_KEY) {
      return sendFast2Sms({ phone: to, text, otp });
    }

    if (process.env.TWOFACTOR_API_KEY) {
      return sendTwoFactor({ phone: to, text, otp });
    }

    if (textbeltKey()) {
      console.log(`[FREE SMS] Textbelt skipped for +91 ${to}; India free SMS is blocked.`);
      return {
        ok: false,
        provider: 'textbelt',
        live: false,
        skipped: true,
      };
    }
  } catch (err) {
    return fail('sms', err.message);
  }

  console.log(`[FREE DEMO SMS] To: ${e164(to)} | Message: ${text}`);
  return { ok: true, provider: 'demo-free-sms', demo: true, live: false };
}

async function sendWhatsAppCloud(phone, text, { otp } = {}) {
  const templateName = otp
    ? process.env.WHATSAPP_OTP_TEMPLATE_NAME || process.env.WHATSAPP_TEMPLATE_NAME
    : process.env.WHATSAPP_TEMPLATE_NAME;
  const lang = process.env.WHATSAPP_TEMPLATE_LANG || 'en';

  let payload;
  if (otp && process.env.WHATSAPP_OTP_TEMPLATE_NAME) {
    payload = {
      messaging_product: 'whatsapp',
      to: `91${phone}`,
      type: 'template',
      template: {
        name: process.env.WHATSAPP_OTP_TEMPLATE_NAME,
        language: { code: lang },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: otp }] },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: otp }],
          },
        ],
      },
    };
  } else if (templateName) {
    payload = {
      messaging_product: 'whatsapp',
      to: `91${phone}`,
      type: 'template',
      template: {
        name: templateName,
        language: { code: lang },
        components: [
          {
            type: 'body',
            parameters: [{ type: 'text', text: (otp || text).slice(0, 1024) }],
          },
        ],
      },
    };
  } else {
    payload = {
      messaging_product: 'whatsapp',
      to: `91${phone}`,
      type: 'text',
      text: { preview_url: false, body: text },
    };
  }

  const waRes = await fetchWithTimeout(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  const { json, text: raw } = await readBody(waRes);
  if (!waRes.ok) {
    return fail('whatsapp-cloud', json?.error?.message || raw || 'WhatsApp Cloud delivery failed');
  }
  return ok('whatsapp-cloud', { requestId: json?.messages?.[0]?.id });
}

async function sendFast2SmsWhatsApp(phone, text, { otp } = {}) {
  const params = new URLSearchParams({
    message_id: otp && process.env.FAST2SMS_WA_OTP_MESSAGE_ID
      ? process.env.FAST2SMS_WA_OTP_MESSAGE_ID
      : process.env.FAST2SMS_WA_MESSAGE_ID,
    phone_number_id: process.env.FAST2SMS_WA_PHONE_NUMBER_ID,
    numbers: phone,
    variables_values: otp || text.slice(0, 1024),
  });
  const waRes = await fetchWithTimeout(`https://www.fast2sms.com/dev/whatsapp?${params}`, {
    headers: { authorization: process.env.FAST2SMS_API_KEY },
  });
  const { json, text: raw } = await readBody(waRes);
  if (!waRes.ok || json?.return !== true) {
    return fail('fast2sms-whatsapp', apiMessage(json, raw, 'Fast2SMS WhatsApp delivery failed'));
  }
  return ok('fast2sms-whatsapp', { requestId: json.request_id });
}

async function sendTwilioWhatsApp(phone, text) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886';
  const body = new URLSearchParams({
    From: from,
    To: `whatsapp:${e164(phone)}`,
    Body: text,
  });
  const waRes = await fetchWithTimeout(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const { json, text: raw } = await readBody(waRes);
  if (!waRes.ok) {
    return fail('twilio-whatsapp', json?.message || raw || 'Twilio WhatsApp delivery failed');
  }
  return ok('twilio-whatsapp', { requestId: json?.sid });
}

async function sendCallMeBot(phone, text) {
  const allowed = normalizePhone(process.env.CALLMEBOT_PHONE);
  if (!allowed) {
    return fail('callmebot', 'Set CALLMEBOT_PHONE to the WhatsApp number that activated CallMeBot');
  }
  if (allowed !== phone) {
    return fail('callmebot', 'CallMeBot free API can send only to the activated phone number');
  }
  const url =
    `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(e164(phone))}` +
    `&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_API_KEY)}`;
  const waRes = await fetchWithTimeout(url);
  const { text: raw } = await readBody(waRes);
  const lower = raw.toLowerCase();
  if (!waRes.ok || lower.includes('error') || lower.includes('invalid')) {
    return fail('callmebot', raw.slice(0, 240) || 'CallMeBot delivery failed');
  }
  return ok('callmebot');
}

async function sendWhatsApp(phone, text, { otp } = {}) {
  const to = normalizePhone(phone);
  if (to.length !== 10) {
    return { ok: false, provider: 'none', error: 'Invalid phone', live: false };
  }

  try {
    if (!liveNotifyEnabled()) {
      console.log(`[FREE DEMO WHATSAPP] To: ${e164(to)} | Message: ${text}`);
      return { ok: true, provider: 'demo-free-whatsapp', demo: true, live: false };
    }

    if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
      return sendWhatsAppCloud(to, text, { otp });
    }
    if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_WA_MESSAGE_ID && process.env.FAST2SMS_WA_PHONE_NUMBER_ID) {
      return sendFast2SmsWhatsApp(to, text, { otp });
    }
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      return sendTwilioWhatsApp(to, text);
    }
    if (process.env.CALLMEBOT_API_KEY) {
      return sendCallMeBot(to, text);
    }
    if (gatewayEnabled()) {
      if (!isReady()) {
        return {
          ok: false,
          provider: 'whatsapp-gateway',
          live: true,
          error: 'WhatsApp is not linked yet. Open /notify/whatsapp and scan the QR or enter the pairing code.',
        };
      }
      return sendGatewayWhatsApp(to, text);
    }
  } catch (err) {
    return fail('whatsapp', err.message);
  }

  console.log(`[FREE DEMO WHATSAPP] To: ${e164(to)} | Message: ${text}`);
  return { ok: true, provider: 'demo-free-whatsapp', demo: true, live: false };
}

async function notifyPhone(phone, text, opts = {}) {
  const [sms, whatsapp] = await Promise.all([sendSms(phone, text, opts), sendWhatsApp(phone, text, opts)]);
  return {
    phoneMasked: maskPhone(phone),
    text,
    sms,
    whatsapp,
    liveSms: Boolean(sms.live && sms.ok),
    liveWhatsApp: Boolean(whatsapp.live && whatsapp.ok),
    smsLink: smsDeepLink(phone, text),
    whatsappLink: whatsappDeepLink(phone, text),
  };
}

function rideRequestText(trip) {
  return (
    `TN Ride: New ${String(trip.vehicle_type || 'auto').toUpperCase()} booking. ` +
    `Pickup: ${trip.pickup_address}. Drop: ${trip.drop_address}. ` +
    `Fare Rs.${trip.estimated_fare}. Open the driver app to accept.`
  );
}

function rideBookedText(trip) {
  return `TN Ride: Ride booked. Share OTP ${trip.ride_otp} with your driver after they arrive.`;
}

function rideAcceptedCustomerText(trip, driver) {
  return (
    `TN Ride: ${driver.name} (${driver.vehicle_number}) accepted your ride. ` +
    `Call ${driver.phone}. Ride OTP: ${trip.ride_otp}`
  );
}

function rideAcceptedDriverText(trip, customer) {
  return (
    `TN Ride: You accepted a ride. Pickup: ${trip.pickup_address}. ` +
    `Customer: ${customer.name || 'Rider'} ${customer.phone}.`
  );
}

function rideArrivedCustomerText(trip) {
  return `TN Ride: Your driver has arrived. Share OTP ${trip.ride_otp} to start the ride.`;
}

function rideStartedText(trip) {
  return `TN Ride: Ride started. ${trip.pickup_address} to ${trip.drop_address}.`;
}

function rideCompletedText(trip) {
  return (
    `TN Ride: Ride completed. Pickup: ${trip.pickup_address}. Drop: ${trip.drop_address}. ` +
    `Fare Rs.${trip.final_fare || trip.estimated_fare}.`
  );
}

function publicNotifyResult(result, { includeLinks = isDemoNotify() } = {}) {
  if (!result) return null;
  const includePreview = isDemoNotify();
  return {
    phoneMasked: result.phoneMasked,
    smsProvider: result.sms?.provider,
    whatsappProvider: result.whatsapp?.provider,
    smsOk: Boolean(result.sms?.ok),
    whatsappOk: Boolean(result.whatsapp?.ok),
    liveSms: Boolean(result.liveSms),
    liveWhatsApp: Boolean(result.liveWhatsApp),
    smsError: result.sms?.ok || result.sms?.skipped ? undefined : result.sms?.error,
    whatsappError: result.whatsapp?.ok ? undefined : result.whatsapp?.error,
    ...(includePreview
      ? {
          demoSmsText: result.text,
          demoWhatsAppText: result.text,
        }
      : {}),
    ...(includePreview && includeLinks
      ? {
          smsLink: result.smsLink,
          whatsappLink: result.whatsappLink,
        }
      : {}),
  };
}

module.exports = {
  normalizePhone,
  maskPhone,
  e164,
  smsDeepLink,
  whatsappDeepLink,
  sendSms,
  sendWhatsApp,
  notifyPhone,
  rideRequestText,
  rideBookedText,
  rideAcceptedCustomerText,
  rideAcceptedDriverText,
  rideArrivedCustomerText,
  rideStartedText,
  rideCompletedText,
  publicNotifyResult,
  providerStatus,
  isDemoNotify,
};
