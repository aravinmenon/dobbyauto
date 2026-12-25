import React from 'react';

const ITEMS = [
  { key: 'facebook', name: 'Facebook', urlKey: 'facebookPageUrl', readyKey: 'facebookPageReady', color: '#1877F2' },
  { key: 'instagram', name: 'Instagram', urlKey: 'instagramUrl', readyKey: 'instagramReady', color: '#E1306C' },
  { key: 'youtube', name: 'YouTube', urlKey: 'youtubeUrl', readyKey: 'youtubeReady', color: '#FF0000' },
];

export function SocialLinks({ social, setupUrl, title = 'Follow TN Ride', howTo = 'How to create Facebook, Instagram, and YouTube for TN Ride' }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ fontWeight: 800, fontSize: 13 }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        {ITEMS.map((item) => {
          const ready = Boolean(social?.[item.readyKey] && social?.[item.urlKey]);
          const href = ready ? social[item.urlKey] : setupUrl;
          return (
            <a
              key={item.key}
              href={href}
              target="_blank"
              rel="noreferrer"
              style={{
                textAlign: 'center',
                textDecoration: 'none',
                color: '#fff',
                background: item.color,
                fontWeight: 800,
                fontSize: 11,
                padding: '9px 6px',
                borderRadius: 12,
              }}
            >
              {ready ? item.name : `Create ${item.name}`}
            </a>
          );
        })}
      </div>
      <a href={setupUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 700, color: '#92400e' }}>
        {howTo}
      </a>
    </div>
  );
}

function rideShareText(trip) {
  return `TN Ride trip ${trip?.vehicle_number || ''} from ${trip?.pickup_address || 'pickup'} to ${trip?.drop_address || 'drop'}`.trim();
}

export async function shareRideToSocial(trip, siteUrl) {
  const text = rideShareText(trip);
  const url = siteUrl || window.location.origin;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'TN Ride', text, url });
      return 'shared';
    }
  } catch {
    // Fall through to Facebook share when the system share sheet is cancelled or missing.
  }
  return shareRideOnFacebook(trip, url);
}

export function shareRideOnFacebook(trip, siteUrl) {
  const text = rideShareText(trip);
  const url = siteUrl || window.location.origin;
  window.open(
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`,
    '_blank',
    'noopener,noreferrer'
  );
  return 'facebook';
}

export async function copyRideForInstagram(trip) {
  const text = `TN Ride trip ${trip?.vehicle_number || ''} ${trip?.pickup_address || ''} to ${trip?.drop_address || ''} ${window.location.origin}`.trim();
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  }
  window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
  return text;
}
