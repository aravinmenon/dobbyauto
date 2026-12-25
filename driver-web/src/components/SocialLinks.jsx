import React from 'react';

const ITEMS = [
  { key: 'facebook', name: 'Facebook', urlKey: 'facebookPageUrl', readyKey: 'facebookPageReady', color: '#1877F2' },
  { key: 'instagram', name: 'Instagram', urlKey: 'instagramUrl', readyKey: 'instagramReady', color: '#E1306C' },
  { key: 'youtube', name: 'YouTube', urlKey: 'youtubeUrl', readyKey: 'youtubeReady', color: '#FF0000' },
];

export function SocialLinks({ social, setupUrl, title = 'Follow TN Ride' }) {
  return (
    <div className="card" style={{ display: 'grid', gap: 8 }}>
      <div style={{ fontWeight: 800, fontSize: 13 }}>{title}</div>
      <div style={{ display: 'grid', gap: 8 }}>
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
                fontSize: 13,
                padding: '10px 12px',
                borderRadius: 12,
              }}
            >
              {ready ? item.name : `Create ${item.name}`}
            </a>
          );
        })}
      </div>
      <a href={setupUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 700, color: '#92400e' }}>
        How to create Facebook, Instagram, and YouTube for TN Ride
      </a>
    </div>
  );
}
