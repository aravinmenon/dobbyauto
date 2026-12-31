import React from 'react';

const LOGO_SRC = 'tn-ride-logo.png';

export function TnRideLogo({ compact = false, dark = false, hero = false }) {
  if (hero) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <img
          src={LOGO_SRC}
          alt="TN RIDE — Tamil Nadu Travel Booking"
          style={{
            width: 220,
            height: 'auto',
            objectFit: 'contain',
            background: '#ffffff',
            borderRadius: 18,
            padding: 8,
          }}
        />
      </div>
    );
  }

  const size = compact ? 46 : 58;
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? 8 : 10 }}>
      <img
        src={LOGO_SRC}
        alt="TN RIDE"
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          objectFit: 'contain',
          background: '#ffffff',
          padding: 2,
          border: '1px solid #fde68a',
        }}
      />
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
            TAMIL NADU TRAVEL BOOKING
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
  goods: 'vehicles/tempo.jpg',
  van: 'vehicles/van.jpg',
  tempo: 'vehicles/tempo.jpg',
};

const VEHICLE_PHOTO_LABELS = {
  auto: 'Auto',
  mini: 'Mini car',
  car: 'Mini car',
  sedan: 'Sedan',
  suv: 'SUV',
  goods: 'Goods Vehicle',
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
