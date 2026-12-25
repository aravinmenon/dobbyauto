const crypto = require('crypto');
const env = require('../config/env');
const { gatewayEnabled, isReady, sendGatewayWhatsApp, getStatus, waitForLinkState } = require('./whatsappGateway');
const { sendEmail, liveEmailEnabled, emailProvider, isValidEmail } = require('./emailService');

function notifyMode() {
  return String(process.env.NOTIFY_MODE || 'mock').toLowerCase();
}

function liveNotifyEnabled() {
  return process.env.NODE_ENV !== 'test' && notifyMode() === 'live';
}

function isMockNotify() {
  return !liveNotifyEnabled();
}

function redactOtp(text, otp) {
  if (!otp || isMockNotify()) return text;
  return String(text || '').split(String(otp)).join('******');
}

async function withRetry(label, fn) {
  let result = await fn();
  if (result?.ok) return result;
  console.error(`[NOTIFY] ${label} failed: ${result?.error || 'unknown error'}. Retrying once.`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  result = await fn();
  if (!result?.ok) {
    console.error(`[NOTIFY] ${label} retry failed: ${result?.error || 'unknown error'}`);
  }
  return result;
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
  return env.nodeEnv === 'test';
}

function configuredSmsProviders() {
  const providers = [];
  // Free Android SIM gateways first: no per-SMS payment, enough for 20-30 OTP SMS a day.
  if (process.env.SMSGATE_USERNAME && process.env.SMSGATE_PASSWORD) providers.push('smsgate');
  if (process.env.TEXTBEE_API_KEY) providers.push('textbee');
  if (process.env.TEXTPLATE_API_TOKEN) providers.push('textplate');
  if (process.env.MSG91_AUTH_KEY) providers.push('msg91');
  if (process.env.FAST2SMS_API_KEY) providers.push('fast2sms');
  if (process.env.TWOFACTOR_API_KEY) providers.push('2factor');
  if (process.env.SENDSMSNOW_API_TOKEN) providers.push('sendsmsnow');
  return providers;
}

function configuredWhatsAppProviders() {
  const providers = [];
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) providers.push('whatsapp-cloud');
  if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_WA_MESSAGE_ID && process.env.FAST2SMS_WA_PHONE_NUMBER_ID) {
    providers.push('fast2sms-whatsapp');
  }
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) providers.push('twilio-whatsapp');
  if (process.env.CALLMEBOT_API_KEY && process.env.CALLMEBOT_PHONE) providers.push('callmebot');
  if (gatewayEnabled()) providers.push('whatsapp-gateway');
  return providers;
}

function liveSmsProvider() {
  if (!liveNotifyEnabled()) return null;
  return configuredSmsProviders()[0] || null;
}

function liveWhatsAppProvider() {
  if (!liveNotifyEnabled()) return null;
  return configuredWhatsAppProviders()[0] || null;
}

function providerStatus() {
  const smsProviders = liveNotifyEnabled() ? configuredSmsProviders() : [];
  const whatsappProviders = liveNotifyEnabled() ? configuredWhatsAppProviders() : [];
  const sms = smsProviders[0] || null;
  const whatsapp = whatsappProviders[0] || null;
  const gateway = getStatus();
  const gatewayReady = whatsappProviders.includes('whatsapp-gateway') ? gateway.ready : false;
  return {
    notifyMode: isMockNotify() ? 'mock' : 'live',
    liveSms: Boolean(sms),
    liveWhatsApp: Boolean(whatsapp) && (whatsapp !== 'whatsapp-gateway' || gateway.ready),
    liveEmail: liveEmailEnabled(),
    smsProvider: sms || 'mock-sms',
    whatsappProvider: whatsapp || 'mock-whatsapp',
    emailProvider: liveEmailEnabled() ? emailProvider() : isMockNotify() ? 'mock-email' : 'none',
    smsProviders,
    whatsappProviders,
    whatsappReady: whatsapp === 'whatsapp-gateway' ? gatewayReady : Boolean(whatsapp),
    qrPage: gateway.enabled ? gateway.qrPage : undefined,
    fast2smsSmartOtp: Boolean(process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_OTP_ID),
  };
}

async function tryLiveProviders(channel, attempts) {
  if (!attempts.length) {
    return {
      ok: false,
      provider: 'none',
      live: true,
      error: `No live ${channel} provider configured. Add API keys in the environment.`,
    };
  }

  let last = null;
  const errors = [];
  for (const attempt of attempts) {
    try {
      last = await attempt();
      if (last?.ok) return last;
      console.error(`[NOTIFY] ${channel} ${last?.provider || 'provider'} failed: ${last?.error || 'unknown error'}`);
      if (last?.error) errors.push(`${last.provider}: ${last.error}`);
    } catch (err) {
      last = fail(channel, err.message);
      errors.push(`${channel}: ${err.message}`);
      console.error(`[NOTIFY] ${channel} provider error: ${err.message}`);
    }
  }
  if (last && errors.length > 1) {
    return { ...last, error: errors.join(' | ') };
  }
  return last;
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

async function sendFast2Sms({ phone, text, otp, otpExpiryMinutes }) {
  const headers = {
    authorization: process.env.FAST2SMS_API_KEY,
    'Content-Type': 'application/json',
  };

  if (otp && process.env.FAST2SMS_OTP_ID) {
    const expiry = Number(otpExpiryMinutes) > 0 ? Number(otpExpiryMinutes) : 5;
    const smsRes = await fetchWithTimeout('https://www.fast2sms.com/dev/otp/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mobile: phone,
        otp_id: process.env.FAST2SMS_OTP_ID,
        otp: String(otp),
        otp_length: Number(String(otp).length),
        otp_expiry: expiry,
      }),
    });
    const { json, text: raw } = await readBody(smsRes);
    if (!smsRes.ok || json?.return !== true) {
      const error = apiMessage(json, raw, 'Fast2SMS Smart OTP failed');
      console.error(`[NOTIFY] Fast2SMS OTP send failed for ${maskPhone(phone)}: ${error}`);
      return fail('fast2sms', error);
    }
    return ok('fast2sms-smart-otp', {
      requestId: json.request_id,
      channel: 'sms+whatsapp',
      providerMessage: json.message || 'OTP sent successfully',
    });
  }

  let body;
  if (process.env.FAST2SMS_SENDER_ID && process.env.FAST2SMS_DLT_MESSAGE_ID && !otp) {
    body = {
      route: 'dlt',
      sender_id: process.env.FAST2SMS_SENDER_ID,
      message: process.env.FAST2SMS_DLT_MESSAGE_ID,
      variables_values: text.slice(0, 120),
      numbers: phone,
    };
  } else {
    // Quick SMS needs no DLT template. Fast2SMS still requires a ₹100 recharge
    // and Quick API Access before route=q accepts API traffic.
    body = { route: 'q', message: String(text || '').slice(0, 160), numbers: phone };
  }

  const smsRes = await fetchWithTimeout('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok || json?.return !== true) {
    const error = apiMessage(json, raw, 'Fast2SMS delivery failed');
    console.error(`[NOTIFY] Fast2SMS send failed for ${maskPhone(phone)}: ${error}`);
    return fail('fast2sms', error);
  }
  return ok('fast2sms', { requestId: json.request_id, providerMessage: json.message });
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

async function sendMsg91(phone, text, { otp } = {}) {
  const templateId = otp
    ? process.env.MSG91_OTP_TEMPLATE_ID || process.env.MSG91_TEMPLATE_ID
    : process.env.MSG91_TEMPLATE_ID;
  if (!templateId) {
    return fail('msg91', 'Set MSG91_TEMPLATE_ID or MSG91_OTP_TEMPLATE_ID for DLT templates');
  }

  const smsRes = await fetchWithTimeout('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: {
      authkey: process.env.MSG91_AUTH_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      template_id: templateId,
      short_url: '0',
      recipients: [
        {
          mobiles: `91${phone}`,
          OTP: otp || '',
          VAR1: text.slice(0, 40),
        },
      ],
    }),
  });
  const { json, text: raw } = await readBody(smsRes);
  if (!smsRes.ok || String(json?.type || '').toLowerCase() === 'error') {
    return fail('msg91', apiMessage(json, raw, 'MSG91 delivery failed'));
  }
  return ok('msg91', { requestId: json?.request_id || json?.message });
}

async function sendTextplate(phone, text, { otp, otpExpiryMinutes } = {}) {
  const token = process.env.TEXTPLATE_API_TOKEN;
  const otpTemplateId = process.env.TEXTPLATE_TEMPLATE_ID;
  const detailTemplateId = process.env.TEXTPLATE_DETAIL_TEMPLATE_ID;
  if (!token) {
    return fail('textplate', 'Set TEXTPLATE_API_TOKEN');
  }

  const form = new FormData();
  form.append('mobileNumber', e164(phone));

  if (otp) {
    if (!otpTemplateId) {
      return fail('textplate', 'Set TEXTPLATE_TEMPLATE_ID for the built-in OTP template');
    }
    const expiryMinutes = Number(otpExpiryMinutes) > 0 ? Number(otpExpiryMinutes) : 5;
    form.append('templateId', otpTemplateId);
    form.append('otpValue', String(otp));
    form.append('expiryValue', `${expiryMinutes} minutes`.slice(0, 15));
  } else {
    if (!detailTemplateId) {
      return fail('textplate', 'Set TEXTPLATE_DETAIL_TEMPLATE_ID for booking SMS');
    }
    form.append('templateId', detailTemplateId);
    form.append('detailValue', String(text || '').slice(0, 30));
  }

  const smsRes = await fetchWithTimeout('https://api.textplate.in/v1/send-sms', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const { json, text: raw } = await readBody(smsRes);
  const msgLower = String(json?.message || '').toLowerCase();
  const textplateFailed =
    !smsRes.ok ||
    json?.success === false ||
    json?.ok === false ||
    json?.status === false ||
    json?.status === 'error' ||
    Boolean(json?.error) ||
    /(insufficient|credit|fail|invalid|error|expired|unauthoriz|balance)/.test(msgLower);
  if (textplateFailed) {
    const error = apiMessage(json, raw, 'Textplate delivery failed');
    console.error(`[NOTIFY] Textplate send failed for ${maskPhone(phone)}: ${error}`);
    return fail('textplate', error);
  }
  return ok('textplate', {
    requestId: json?.request_id || json?.id || json?.messageId,
    providerMessage: json?.message || 'OTP sent successfully',
  });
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
  return ok('smsgate', { requestId: json?.id, providerMessage: 'SMS queued on the Android gateway phone' });
}

async function sendTextbee(phone, text) {
  const apiKey = process.env.TEXTBEE_API_KEY;
  if (!apiKey) {
    return fail('textbee', 'Set TEXTBEE_API_KEY');
  }

  const payload = {
    recipients: [e164(phone)],
    message: String(text || ''),
  };
  if (process.env.TEXTBEE_DEVICE_ID) payload.deviceId = process.env.TEXTBEE_DEVICE_ID;

  const smsRes = await fetchWithTimeout('https://api.textbee.dev/api/v1/gateway/send-sms', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(payload),
  });
  const { json, text: raw } = await readBody(smsRes);
  const accepted = json?.data?.success !== false;
  if (!smsRes.ok || !accepted) {
    return fail('textbee', apiMessage(json, raw, 'textbee delivery failed'));
  }
  return ok('textbee', {
    requestId: json?.data?.smsBatchId || json?.data?.id,
    providerMessage: json?.data?.message || 'SMS queued on the Android gateway phone',
  });
}

async function sendSms(phone, text, { otp, otpExpiryMinutes } = {}) {
  const to = normalizePhone(phone);
  if (to.length !== 10) {
    return { ok: false, provider: 'none', error: 'Invalid phone', live: false };
  }

  if (!liveNotifyEnabled()) {
    console.log(`[MOCK SMS] To: ${e164(to)} | Message: ${text}`);
    return { ok: true, provider: 'mock-sms', demo: true, live: false };
  }

  const attempts = [];
  if (process.env.SMSGATE_USERNAME && process.env.SMSGATE_PASSWORD) attempts.push(() => sendSmsGate(to, text));
  if (process.env.TEXTBEE_API_KEY) attempts.push(() => sendTextbee(to, text));
  if (process.env.TEXTPLATE_API_TOKEN) {
    attempts.push(() => sendTextplate(to, text, { otp, otpExpiryMinutes }));
  }
  if (process.env.MSG91_AUTH_KEY) attempts.push(() => sendMsg91(to, text, { otp }));
  if (process.env.FAST2SMS_API_KEY) {
    attempts.push(() => sendFast2Sms({ phone: to, text, otp, otpExpiryMinutes }));
  }
  if (process.env.TWOFACTOR_API_KEY) attempts.push(() => sendTwoFactor({ phone: to, text, otp }));
  if (process.env.SENDSMSNOW_API_TOKEN) {
    attempts.push(async () => {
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
    });
  }

  return tryLiveProviders('SMS', attempts);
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

  if (!liveNotifyEnabled()) {
    console.log(`[MOCK WHATSAPP] To: ${e164(to)} | Message: ${text}`);
    return { ok: true, provider: 'mock-whatsapp', demo: true, live: false };
  }

  const attempts = [];
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    attempts.push(() => sendWhatsAppCloud(to, text, { otp }));
  }
  if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_WA_MESSAGE_ID && process.env.FAST2SMS_WA_PHONE_NUMBER_ID) {
    attempts.push(() => sendFast2SmsWhatsApp(to, text, { otp }));
  }
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    attempts.push(() => sendTwilioWhatsApp(to, text));
  }
  if (process.env.CALLMEBOT_API_KEY) {
    attempts.push(() => sendCallMeBot(to, text));
  }
  if (gatewayEnabled()) {
    attempts.push(async () => {
      if (!isReady()) {
        await waitForLinkState(8000);
      }
      if (!isReady()) {
        return {
          ok: false,
          provider: 'whatsapp-gateway',
          live: true,
          error: 'WhatsApp is not linked yet. Open https://dobbyauto.onrender.com/notify/whatsapp and scan the QR or enter the pairing code.',
        };
      }
      return sendGatewayWhatsApp(to, text);
    });
  }

  return tryLiveProviders('WhatsApp', attempts);
}

async function notifyPhone(phone, text, opts = {}) {
  const sendSmsOnce = () => sendSms(phone, text, opts);
  const sendWhatsAppOnce = () => sendWhatsApp(phone, text, opts);
  const email = isValidEmail(opts.email) ? String(opts.email).trim() : '';
  const sendEmailOnce = () =>
    email
      ? sendEmail({
          to: email,
          subject: opts.emailSubject || 'TN Ride message',
          text,
        })
      : Promise.resolve({ ok: false, skipped: true, provider: 'none', live: false });
  const [sms, whatsapp, mail] = await Promise.all([
    liveNotifyEnabled() ? withRetry(`SMS ${maskPhone(phone)}`, sendSmsOnce) : sendSmsOnce(),
    liveNotifyEnabled() ? withRetry(`WhatsApp ${maskPhone(phone)}`, sendWhatsAppOnce) : sendWhatsAppOnce(),
    sendEmailOnce(),
  ]);
  return {
    phoneMasked: maskPhone(phone),
    text,
    sms,
    whatsapp,
    email: mail,
    liveSms: Boolean(sms.live && sms.ok),
    liveWhatsApp: Boolean(whatsapp.live && whatsapp.ok),
    liveEmail: Boolean(mail.live && mail.ok),
    smsLink: smsDeepLink(phone, text),
    whatsappLink: whatsappDeepLink(phone, text),
  };
}

function rideRequestText(trip) {
  const extras = [
    trip.payment_method ? String(trip.payment_method).toUpperCase() : null,
    trip.pickup_note ? `Note: ${trip.pickup_note}` : null,
    trip.rider_name ? `Rider: ${trip.rider_name}` : null,
  ].filter(Boolean);
  return (
    `TN Ride: New ${String(trip.vehicle_type || 'auto').toUpperCase()} booking. ` +
    `Pickup: ${trip.pickup_address}. Drop: ${trip.drop_address}. ` +
    `Fare Rs.${trip.estimated_fare}.` +
    (extras.length ? ` ${extras.join('. ')}. ` : ' ') +
    `Open the driver app to accept.`
  );
}

function rideBookedText(trip) {
  return `TN Ride: Booking ${trip.id} created. Pickup: ${trip.pickup_address}. Drop: ${trip.drop_address}. Fare Rs.${trip.estimated_fare}. Pay by ${String(trip.payment_method || 'cash').toUpperCase()}.`;
}

function rideAcceptedCustomerText(trip, driver, otp) {
  const details = rideAcceptedCustomerDetailsText(trip, driver);
  return otp ? `${details} OTP: ${otp}` : details;
}

function rideAcceptedCustomerDetailsText(trip, driver) {
  return (
    `TN Ride booking ${trip.id}: ${driver.name || 'Driver'} (${driver.vehicle_number || 'vehicle'}) accepted. ` +
    `Driver phone ${driver.phone || ''}. Pickup: ${trip.pickup_address}. Drop: ${trip.drop_address}. ` +
    `Time: ${trip.created_at || new Date().toISOString()}. Fare Rs.${trip.estimated_fare}.`
  );
}

function tripOtpText(otp) {
  return `Your TN Ride trip OTP is ${otp}. Share it with the driver at pickup. Valid until the trip starts.`;
}

function rideAcceptedDriverText(trip, customer) {
  return (
    `TN Ride booking ${trip.id}: You accepted a ride. Pickup: ${trip.pickup_address}. ` +
    `Drop: ${trip.drop_address}. Fare Rs.${trip.estimated_fare}. ` +
    `Customer: ${customer.name || 'Rider'} ${customer.phone}. Ask the customer for the trip OTP at pickup.`
  );
}

function rideArrivedCustomerText(trip, otp) {
  return otp
    ? `TN Ride: Your driver has arrived for booking ${trip.id}. Share OTP ${otp} to start the ride.`
    : `TN Ride: Your driver has arrived for booking ${trip.id}. Share the trip OTP to start the ride.`;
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
  const includePreview = process.env.NODE_ENV === 'test' && isDemoNotify();
  return {
    phoneMasked: result.phoneMasked,
    smsProvider: result.sms?.provider,
    whatsappProvider: result.whatsapp?.provider,
    smsOk: Boolean(result.sms?.ok),
    whatsappOk: Boolean(result.whatsapp?.ok),
    emailOk: Boolean(result.email?.ok),
    liveSms: Boolean(result.liveSms),
    liveWhatsApp: Boolean(result.liveWhatsApp),
    liveEmail: Boolean(result.liveEmail),
    emailProvider: result.email?.provider,
    smsRequestId: result.sms?.requestId,
    smsMessage: result.sms?.providerMessage,
    smsError: result.sms?.ok || result.sms?.skipped ? undefined : result.sms?.error,
    whatsappError: result.whatsapp?.ok ? undefined : result.whatsapp?.error,
    emailError: result.email?.ok || result.email?.skipped ? undefined : result.email?.error,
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
  rideAcceptedCustomerDetailsText,
  tripOtpText,
  rideAcceptedDriverText,
  rideArrivedCustomerText,
  rideStartedText,
  rideCompletedText,
  publicNotifyResult,
  providerStatus,
  isDemoNotify,
  isMockNotify,
  notifyMode,
};
