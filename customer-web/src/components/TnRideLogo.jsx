import React from 'react';

export function TnRideLogo({ compact = false, dark = false }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? 8 : 10 }}>
      <svg width={compact ? 38 : 54} height={compact ? 34 : 48} viewBox="0 0 64 56" fill="none">
        {/* Shield & TN Map silhouette */}
        <path
          d="M10 10L32 4L54 10V28C54 40 32 50 32 50C32 50 10 40 10 28V10Z"
          fill={dark ? '#1F2937' : '#FFFFFF'}
          stroke="#111827"
          strokeWidth="2.5"
        />
        <path
          d="M28 11L42 13L45 21L38 29L33 36L25 31L22 21L28 11Z"
          fill="#FACC15"
          stroke="#111827"
          strokeWidth="1.5"
        />
        {/* Road stripe */}
        <path d="M8 38C22 33 42 33 56 38" stroke="#111827" strokeWidth="5" strokeLinecap="round" />
        <path d="M10 38C23 34 41 34 54 38" stroke="#FACC15" strokeWidth="2" strokeDasharray="4 4" />
        {/* Mini Auto icon */}
        <rect x="13" y="25" width="14" height="10" rx="3" fill="#FACC15" stroke="#111827" strokeWidth="1.5" />
        {/* Mini Car icon */}
        <rect x="29" y="26" width="13" height="8" rx="3" fill="#111827" />
        {/* Mini Goods icon */}
        <rect x="44" y="24" width="11" height="10" rx="2" fill="#F59E0B" stroke="#111827" strokeWidth="1.5" />
      </svg>
      <div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, lineHeight: 1 }}>
          <span style={{ fontWeight: 900, fontSize: compact ? 18 : 24, letterSpacing: -0.5, color: dark ? '#FFFFFF' : '#111827' }}>
            TN
          </span>
          <span style={{ fontWeight: 900, fontSize: compact ? 18 : 24, letterSpacing: -0.5, color: '#EAB308', fontStyle: 'italic' }}>
            RIDE
          </span>
        </div>
        {!compact && (
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1.1, color: dark ? '#D1D5DB' : '#6B7280', marginTop: 2 }}>
            AUTO • CAR • GOODS
          </div>
        )}
      </div>
    </div>
  );
}

export function VehicleIllustration({ type = 'auto', size = 48 }) {
  if (type === 'mini' || type === 'car') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 80 52" fill="none">
        <path d="M12 30L20 15H54L66 28L72 32V40H8V32L12 30Z" fill="#1F2937" stroke="#111827" strokeWidth="2" />
        <path d="M23 18H51L59 27H17L23 18Z" fill="#E5E7EB" />
        <circle cx="22" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
        <circle cx="58" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'sedan') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 80 52" fill="none">
        <path d="M8 31L18 16H52L64 26L74 30V39H6V31H8Z" fill="#FACC15" stroke="#111827" strokeWidth="2" />
        <path d="M21 19H49L57 26H16L21 19Z" fill="#1F2937" />
        <circle cx="20" cy="40" r="7" fill="#111827" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="60" cy="40" r="7" fill="#111827" stroke="#FFFFFF" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'tempo' || type === 'van') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 80 52" fill="none">
        <rect x="6" y="10" width="58" height="28" rx="6" fill={type === 'tempo' ? '#171717' : '#F59E0B'} stroke="#111827" strokeWidth="2" />
        <path d="M64 18L74 26V38H64V18Z" fill="#FACC15" stroke="#111827" strokeWidth="2" />
        <rect x="12" y="15" width="12" height="9" rx="1.5" fill="#E5E7EB" />
        <rect x="28" y="15" width="12" height="9" rx="1.5" fill="#E5E7EB" />
        <rect x="44" y="15" width="12" height="9" rx="1.5" fill="#E5E7EB" />
        <circle cx="20" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
        <circle cx="60" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'suv' || type === 'goods') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 80 52" fill="none">
        <rect x="8" y="10" width="40" height="28" rx="3" fill="#FFFFFF" stroke="#111827" strokeWidth="2" />
        <path d="M48 16H64L72 26V38H48V16Z" fill="#FACC15" stroke="#111827" strokeWidth="2" />
        <rect x="52" y="19" width="12" height="8" rx="1.5" fill="#1F2937" />
        <circle cx="22" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
        <circle cx="60" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 80 52" fill="none">
      <path d="M16 14C16 10 20 8 28 8H48C56 8 62 14 64 24L68 36H14L16 14Z" fill="#FACC15" stroke="#111827" strokeWidth="2" />
      <rect x="18" y="10" width="40" height="6" rx="3" fill="#111827" />
      <rect x="20" y="18" width="18" height="12" rx="2" fill="#1F2937" />
      <rect x="42" y="18" width="14" height="12" rx="2" fill="#E5E7EB" />
      <circle cx="24" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
      <circle cx="58" cy="40" r="7" fill="#111827" stroke="#FACC15" strokeWidth="2" />
    </svg>
  );
}
