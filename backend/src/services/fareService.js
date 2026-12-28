const db = require('../config/db');
const env = require('../config/env');

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getRouteDistanceKm(pickupLat, pickupLng, dropLat, dropLng) {
  const url = `${env.osrmBaseUrl}/route/v1/driving/${pickupLng},${pickupLat};${dropLng},${dropLat}?overview=false`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route && typeof route.distance === 'number') {
        return {
          distanceKm: Math.max(0.2, Number((route.distance / 1000).toFixed(2))),
          durationMin: Math.max(1, Math.round((route.duration || 0) / 60)),
          source: 'osrm',
        };
      }
    }
  } catch {
    // Fallback to Haversine * 1.3 road factor when OSRM is unreachable
  }

  const straight = haversineKm(pickupLat, pickupLng, dropLat, dropLng);
  const approxRoad = Math.max(0.5, Number((straight * 1.3).toFixed(2)));
  return {
    distanceKm: approxRoad,
    durationMin: Math.max(2, Math.round((approxRoad / 22) * 60)),
    source: 'fallback',
  };
}

async function getMultiStopRouteDistanceKm(points = []) {
  if (!Array.isArray(points) || points.length < 2) {
    return { distanceKm: 0.5, durationMin: 2, source: 'fallback' };
  }
  let totalKm = 0;
  let totalMin = 0;
  let source = 'osrm';
  for (let i = 0; i < points.length - 1; i += 1) {
    const seg = await getRouteDistanceKm(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
    totalKm += Number(seg.distanceKm || 0);
    totalMin += Number(seg.durationMin || 0);
    if (seg.source !== 'osrm') source = seg.source;
  }
  return {
    distanceKm: Math.max(0.2, Number(totalKm.toFixed(2))),
    durationMin: Math.max(1, Math.round(totalMin)),
    source,
  };
}

function isNightHour(date = new Date()) {
  const hour = date.getHours();
  return hour >= 22 || hour < 5;
}

function calculateFare(config, distanceKm, now = new Date(), extras = {}) {
  const baseFare = Number(config.base_fare);
  const baseKm = Number(config.base_km);
  const perKmRate = Number(config.per_km_rate);
  const nightMultiplier = Number(config.night_multiplier || 1);
  const minFare = Number(config.min_fare || 0);
  const hourlyRate = Number(config.hourly_rate || 0);
  const rentalHours = Number(extras.rentalHours || 0);

  const extraKm = Math.max(0, distanceKm - baseKm);
  const extraFare = extraKm * perKmRate;
  let fare = baseFare + extraFare;
  if (rentalHours > 0 && hourlyRate > 0) {
    fare += rentalHours * hourlyRate;
  }

  const night = isNightHour(now);
  if (night) {
    fare *= nightMultiplier;
  }
  if (minFare > 0) fare = Math.max(fare, minFare);

  return {
    estimatedFare: Math.round(fare),
    isNight: night,
    baseFare,
    baseKm,
    extraKm: Number(extraKm.toFixed(2)),
    extraFare: Math.round(extraFare),
    perKmRate,
    nightMultiplier,
    minFare,
    hourlyRate,
    rentalHours,
    distanceKm: Number(distanceKm),
  };
}

async function getActiveFareConfig(city = 'Kaveripattinam', vehicleType = 'auto', tripType = 'local') {
  const { rows } = await db.query(
    `SELECT * FROM fare_configs
     WHERE city = $1 AND vehicle_type = $2 AND trip_type = $3 AND is_active = TRUE
     LIMIT 1`,
    [city, vehicleType, tripType]
  );
  return rows[0] || null;
}

module.exports = {
  haversineKm,
  getRouteDistanceKm,
  getMultiStopRouteDistanceKm,
  calculateFare,
  getActiveFareConfig,
};
