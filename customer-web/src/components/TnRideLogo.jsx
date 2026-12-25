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

const VEHICLE_PHOTOS = {
  auto: 'vehicles/auto.jpg',
  mini: 'vehicles/mini.jpg',
  car: 'vehicles/mini.jpg',
  sedan: 'vehicles/sedan.jpg',
  suv: 'vehicles/suv.jpg',
  goods: 'vehicles/suv.jpg',
  van: 'vehicles/van.jpg',
  tempo: 'vehicles/tempo.jpg',
};

const VEHICLE_PHOTO_LABELS = {
  auto: 'Auto',
  mini: 'Mini car',
  car: 'Mini car',
  sedan: 'Sedan',
  suv: 'SUV',
  goods: 'SUV',
  van: 'Van',
  tempo: 'Tempo',
};

export function VehicleIllustration({ type = 'auto', size = 48 }) {
  const key = VEHICLE_PHOTOS[type] ? type : 'auto';
  const width = size;
  const height = Math.round(size * 0.68);
  return (
    <img
      className="tn-veh-photo"
      src={`${import.meta.env.BASE_URL}${VEHICLE_PHOTOS[key]}`}
      alt={VEHICLE_PHOTO_LABELS[key]}
      width={width}
      height={height}
      draggable={false}
    />
  );
}
