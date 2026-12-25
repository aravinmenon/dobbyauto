const nodemailer = require('nodemailer');

const outbox = [];

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isTestEnv() {
  return process.env.NODE_ENV === 'test';
}

function mockEmailEnabled() {
  return isTestEnv() || String(process.env.NOTIFY_MODE || 'mock').toLowerCase() !== 'live';
}

function liveEmailEnabled() {
  return !isTestEnv() && smtpConfigured();
}

function emailProvider() {
  if (smtpConfigured() && !isTestEnv()) return 'smtp';
  if (mockEmailEnabled()) return 'mock-email';
  return 'none';
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(raw));
}

function mailtoLink(email, subject, text) {
  const to = normalizeEmail(email);
  if (!isValidEmail(to)) return '';
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

function getOutbox() {
  return outbox.slice();
}

function clearOutbox() {
  outbox.length = 0;
}

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendEmail({ to, subject, text, html }) {
  const email = normalizeEmail(to);
  if (!isValidEmail(email)) {
    return { ok: false, provider: 'none', live: false, error: 'Enter a valid email address' };
  }

  const payload = {
    to: email,
    subject: String(subject || 'TN Ride'),
    text: String(text || ''),
    html: html || undefined,
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'TN Ride <noreply@tnride.local>',
  };

  if (!liveEmailEnabled()) {
    if (!mockEmailEnabled()) {
      return {
        ok: false,
        provider: 'none',
        live: false,
        error: 'Add SMTP_HOST, SMTP_USER, and SMTP_PASS to send email',
        mailtoLink: mailtoLink(email, payload.subject, payload.text),
      };
    }
    outbox.unshift({ ...payload, sentAt: new Date().toISOString() });
    if (outbox.length > 50) outbox.length = 50;
    console.log(`[MOCK EMAIL] To: ${email} | Subject: ${payload.subject}`);
    return {
      ok: true,
      provider: 'mock-email',
      live: false,
      demo: true,
      mailtoLink: mailtoLink(email, payload.subject, payload.text),
    };
  }

  try {
    const info = await createTransport().sendMail(payload);
    return {
      ok: true,
      provider: 'smtp',
      live: true,
      messageId: info.messageId,
    };
  } catch (err) {
    console.error(`[NOTIFY] Email send failed for ${email}: ${err.message}`);
    return {
      ok: false,
      provider: 'smtp',
      live: true,
      error: err.message,
      mailtoLink: mailtoLink(email, payload.subject, payload.text),
    };
  }
}

module.exports = {
  smtpConfigured,
  mockEmailEnabled,
  liveEmailEnabled,
  emailProvider,
  normalizeEmail,
  isValidEmail,
  mailtoLink,
  sendEmail,
  getOutbox,
  clearOutbox,
};
