import React from 'react';

const LOGO_SRC = 'tn-ride-logo.png';

export function TnRideLogo({ compact = false, dark = false, hero = false }) {
  const width = hero ? 220 : compact ? 92 : 148;
  return (
    <img
      src={LOGO_SRC}
      alt="TN RIDE — Tamil Nadu Travel Booking"
      style={{
        width,
        height: 'auto',
        objectFit: 'contain',
        display: 'block',
        background: dark ? 'transparent' : '#ffffff',
      }}
    />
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
