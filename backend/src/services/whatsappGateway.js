const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const qrcodeTerminal = require('qrcode-terminal');

const SESSION_DIR = path.join(__dirname, '..', '..', '.wa-session');

const silentLogger = {
  level: 'silent',
  child() {
    return silentLogger;
  },
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
};

let sock = null;
let starting = null;
let connectionState = 'idle';
let lastQr = '';
let lastQrDataUrl = '';
let pairingCode = '';
let connectedNumber = '';
let lastError = '';
let reconnectTimer = null;
let pairingRequested = false;

function pairPhoneNumber() {
  const raw = String(process.env.WHATSAPP_PAIR_PHONE || '').replace(/\D/g, '');
  if (raw.length === 10) return `91${raw}`;
  if (raw.length >= 11) return raw;
  return '';
}

function clearSessionDir() {
  try {
    fs.rmSync(SESSION_DIR, { recursive: true, force: true });
  } catch {
    // Session files can be locked briefly while the socket closes
  }
  fs.mkdirSync(SESSION_DIR, { recursive: true });
}

function scheduleReconnect(delayMs, resetSession) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (resetSession) clearSessionDir();
    connectGateway().catch((err) => {
      lastError = err.message;
    });
  }, delayMs);
}

function gatewayEnabled() {
  return process.env.NODE_ENV !== 'test' && process.env.FREE_WHATSAPP_GATEWAY === 'true';
}

function isReady() {
  return connectionState === 'open' && Boolean(sock);
}

function getStatus() {
  return {
    enabled: gatewayEnabled(),
    ready: isReady(),
    state: connectionState,
    connectedNumber,
    pairingCode,
    qrAvailable: Boolean(lastQr),
    qrPage: '/notify/whatsapp',
    error: lastError || undefined,
  };
}

async function loadBaileys() {
  // Baileys is ESM-only, while this backend is CommonJS.
  return import('@whiskeysockets/baileys');
}

async function refreshQrImage(qr) {
  lastQr = qr;
  lastQrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 280 });
  qrcodeTerminal.generate(qr, { small: true });
  console.log('[FREE WHATSAPP] Scan the QR at http://localhost:4000/notify/whatsapp');
}

async function connectGateway() {
  if (!gatewayEnabled()) return getStatus();
  if (starting) return starting;

  starting = (async () => {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
    const baileys = await loadBaileys();
    const makeWASocket = baileys.default;
    const { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } = baileys;
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    const { version } = await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('WhatsApp version lookup timed out')), 12000)),
    ]);

    connectionState = 'connecting';
    lastError = '';
    pairingRequested = false;

    sock = makeWASocket({
      version,
      auth: state,
      logger: silentLogger,
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        connectionState = 'qr';
        await refreshQrImage(qr);
        const pairPhone = pairPhoneNumber();
        if (pairPhone && sock && !sock.authState?.creds?.registered && !pairingRequested && process.env.WHATSAPP_USE_PAIRING !== 'false') {
          pairingRequested = true;
          try {
            pairingCode = await sock.requestPairingCode(pairPhone);
            lastError = '';
            console.log(`[FREE WHATSAPP] Pairing code for +${pairPhone}: ${pairingCode}`);
          } catch (err) {
            lastError = err.message;
            if (!/rate-overlimit/i.test(err.message)) pairingRequested = false;
            console.log(`[FREE WHATSAPP] Pairing code failed: ${err.message}`);
          }
        }
      }

      if (connection === 'open') {
        connectionState = 'open';
        lastQr = '';
        lastQrDataUrl = '';
        pairingCode = '';
        connectedNumber = String(sock.user?.id || '').split(':')[0] || '';
        console.log(`[FREE WHATSAPP] Connected as ${connectedNumber || 'linked device'}`);
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        connectionState = loggedOut ? 'logged_out' : 'close';
        lastError = lastDisconnect?.error?.message || 'WhatsApp connection closed';
        sock = null;
        starting = null;
        lastQr = '';
        lastQrDataUrl = '';
        pairingCode = '';
        pairingRequested = false;
        if (gatewayEnabled()) {
          if (loggedOut) {
            console.log('[FREE WHATSAPP] Session logged out. Creating a fresh QR/pairing code.');
            scheduleReconnect(1200, true);
          } else {
            scheduleReconnect(2500, false);
          }
        }
      }
    });

    return getStatus();
  })();

  try {
    return await starting;
  } catch (err) {
    starting = null;
    connectionState = 'error';
    lastError = err.message;
    throw err;
  }
}

async function startWhatsAppGateway() {
  if (!gatewayEnabled()) return getStatus();
  return connectGateway();
}

async function waitForLinkState(timeoutMs = 12000) {
  if (!gatewayEnabled()) return getStatus();
  await startWhatsAppGateway().catch(() => {});
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const status = getStatus();
    if (status.ready || status.pairingCode || status.qrAvailable) return status;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return getStatus();
}

async function sendGatewayWhatsApp(phone, text) {
  const to = String(phone || '').replace(/\D/g, '').slice(-10);
  if (to.length !== 10) {
    return { ok: false, provider: 'whatsapp-gateway', live: true, error: 'Invalid phone' };
  }
  if (!gatewayEnabled()) {
    return { ok: false, provider: 'whatsapp-gateway', live: false, error: 'Free WhatsApp gateway is disabled' };
  }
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

  const jid = `91${to}@s.whatsapp.net`;
  const result = await sock.sendMessage(jid, { text });
  return {
    ok: true,
    provider: 'whatsapp-gateway',
    live: true,
    requestId: result?.key?.id,
  };
}

async function getQrDataUrl() {
  if (lastQrDataUrl) return lastQrDataUrl;
  if (lastQr) {
    lastQrDataUrl = await QRCode.toDataURL(lastQr, { margin: 1, width: 280 });
    return lastQrDataUrl;
  }
  return '';
}

module.exports = {
  gatewayEnabled,
  isReady,
  getStatus,
  startWhatsAppGateway,
  waitForLinkState,
  sendGatewayWhatsApp,
  getQrDataUrl,
};
