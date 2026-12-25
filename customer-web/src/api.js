function isNativeApp() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

function isLocalHost() {
  return typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
}

const LIVE_ORIGIN = 'https://dobbyauto.onrender.com';

const API_BASE =
  import.meta.env.VITE_API_URL ||
  (isNativeApp() ? `${LIVE_ORIGIN}/api/v1` : isLocalHost() ? 'http://localhost:4000/api/v1' : `${window.location.origin}/api/v1`);
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (isNativeApp() ? LIVE_ORIGIN : isLocalHost() ? 'http://localhost:4000' : window.location.origin);

export function apkDownloadUrl(kind = 'customer') {
  const file = kind === 'driver' ? 'tnride-driver-0.2.1.apk' : 'tnride-customer-0.1.3.apk';
  const origin = isNativeApp() ? LIVE_ORIGIN : isLocalHost() ? 'http://localhost:4000' : window.location.origin;
  return `${origin}/downloads/${file}`;
}

export function setupSocialUrl() {
  const origin = isNativeApp() ? LIVE_ORIGIN : isLocalHost() ? 'http://localhost:4000' : window.location.origin;
  return `${origin}/setup/social`;
}

export function adsWatchUrl() {
  const origin = isNativeApp() ? LIVE_ORIGIN : isLocalHost() ? 'http://localhost:4000' : window.location.origin;
  return `${origin}/ads`;
}

export function whatsappLinkUrl() {
  return `${LIVE_ORIGIN}/notify/whatsapp`;
}

export function emailSetupUrl() {
  return `${LIVE_ORIGIN}/setup/email`;
}

export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
