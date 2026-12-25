import React, { useEffect, useState } from 'react';

export function BusinessAds({ ads = [], title = 'Business ads', watchUrl, watchLabel = 'Watch social media ads', lang = 'en' }) {
  const [index, setIndex] = useState(0);
  const visible = ads.filter((ad) => ad && ad.title);

  useEffect(() => {
    if (visible.length < 2) return undefined;
    const timer = setInterval(() => setIndex((current) => (current + 1) % visible.length), 5000);
    return () => clearInterval(timer);
  }, [visible.length]);

  if (!visible.length) return null;
  const ad = visible[index % visible.length];

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontWeight: 800, fontSize: 13 }}>{title}</div>
        <span style={{ fontSize: 10, fontWeight: 800, color: '#92400e' }}>FREE AD</span>
      </div>
      <a
        href={ad.href || watchUrl || '/ads'}
        style={{
          display: 'grid',
          gap: 4,
          textDecoration: 'none',
          borderRadius: 14,
          padding: '12px 14px',
          background: ad.theme === 'dark' ? '#171717' : '#FFD000',
          color: ad.theme === 'dark' ? '#FFFFFF' : '#171717',
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 800, opacity: 0.85 }}>{ad.badge}</div>
        <div style={{ fontWeight: 900, fontSize: 15 }}>{lang === 'ta' ? ad.titleTa || ad.title : ad.title}</div>
        <div style={{ fontSize: 11, opacity: 0.85 }}>{lang === 'ta' ? ad.subtitleTa || ad.subtitle : ad.subtitle}</div>
      </a>
      {watchUrl && (
        <a href={watchUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 700, color: '#92400e' }}>
          {watchLabel}
        </a>
      )}
    </div>
  );
}
