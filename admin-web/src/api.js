function isLocalHost() {
  return typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
}

const API_BASE =
  import.meta.env.VITE_API_URL || (isLocalHost() ? 'http://localhost:4000/api/v1' : `${window.location.origin}/api/v1`);
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (isLocalHost() ? 'http://localhost:4000' : window.location.origin);

export function setupSocialUrl() {
  return `${SOCKET_URL}/setup/social`;
}

export function adsWatchUrl() {
  return `${SOCKET_URL}/ads`;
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
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
