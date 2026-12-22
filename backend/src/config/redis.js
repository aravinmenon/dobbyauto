const Redis = require('ioredis');
const env = require('./env');
const { haversineKm } = require('../services/fareService');

let redis = null;

// In-memory store used when DEMO_MODE=true
const demoGeo = new Map(); // vehicleType -> Map(driverId -> { lat, lng })
const demoMeta = new Map(); // driverId -> { lat, lng, updatedAt, activeTripId }
const demoLocks = new Map(); // tripId -> { driverId, expiresAt }

if (env.demoMode) {
  // Seed initial online demo drivers in Kaveripattinam
  const autoMap = new Map();
  autoMap.set('33333333-3333-4333-8333-333333333331', { lat: 12.4231, lng: 78.2169 });
  autoMap.set('33333333-3333-4333-8333-333333333332', { lat: 12.4258, lng: 78.2194 });
  demoGeo.set('auto', autoMap);
  demoGeo.set('mini', new Map([['33333333-3333-4333-8333-333333333331', { lat: 12.4231, lng: 78.2169 }]]));
  demoGeo.set('suv', new Map([['33333333-3333-4333-8333-333333333332', { lat: 12.4258, lng: 78.2194 }]]));
  demoMeta.set('33333333-3333-4333-8333-333333333331', {
    lat: '12.4231',
    lng: '78.2169',
    updatedAt: String(Date.now()),
  });
  demoMeta.set('33333333-3333-4333-8333-333333333332', {
    lat: '12.4258',
    lng: '78.2194',
    updatedAt: String(Date.now()),
  });
} else {
  redis = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 3,
  });

  redis.on('error', (err) => {
    console.error('Redis connection error:', err.message);
  });
}

const geoKey = (vehicleType = 'auto') => `driver:geo:${vehicleType}`;
const metaKey = (driverId) => `driver:meta:${driverId}`;
const tripLockKey = (tripId) => `trip:lock:${tripId}`;

async function setDriverLocation(driverId, lat, lng, vehicleType = 'auto') {
  if (env.demoMode) {
    if (!demoGeo.has(vehicleType)) demoGeo.set(vehicleType, new Map());
    demoGeo.get(vehicleType).set(driverId, { lat, lng });
    const prev = demoMeta.get(driverId) || {};
    demoMeta.set(driverId, { ...prev, lat: String(lat), lng: String(lng), updatedAt: String(Date.now()) });
    return;
  }
  await redis.geoadd(geoKey(vehicleType), lng, lat, driverId);
  await redis.hset(metaKey(driverId), {
    lat: String(lat),
    lng: String(lng),
    updatedAt: String(Date.now()),
  });
  await redis.expire(metaKey(driverId), 120);
}

async function removeDriverLocation(driverId, vehicleType = 'auto') {
  if (env.demoMode) {
    demoGeo.get(vehicleType)?.delete(driverId);
    demoMeta.delete(driverId);
    return;
  }
  await redis.zrem(geoKey(vehicleType), driverId);
  await redis.del(metaKey(driverId));
}

async function findNearbyDrivers(lat, lng, radiusKm = 5, vehicleType = 'auto', limit = 10) {
  if (env.demoMode) {
    const drivers = demoGeo.get(vehicleType) || new Map();
    const list = [];
    for (const [driverId, coords] of drivers.entries()) {
      const distKm = haversineKm(lat, lng, coords.lat, coords.lng);
      if (distKm <= radiusKm) {
        list.push({ driverId, distanceKm: Number(distKm.toFixed(2)) });
      }
    }
    list.sort((a, b) => a.distanceKm - b.distanceKm);
    return list.slice(0, limit);
  }

  const results = await redis.geosearch(
    geoKey(vehicleType),
    'FROMLONLAT',
    lng,
    lat,
    'BYRADIUS',
    radiusKm,
    'km',
    'WITHDIST',
    'ASC',
    'COUNT',
    limit
  );

  return results.map(([driverId, distKm]) => ({
    driverId,
    distanceKm: Number(distKm),
  }));
}

async function acquireTripLock(tripId, driverId, ttlSeconds = 15) {
  if (env.demoMode) {
    const existing = demoLocks.get(tripId);
    if (existing && existing.expiresAt > Date.now()) return false;
    demoLocks.set(tripId, { driverId, expiresAt: Date.now() + ttlSeconds * 1000 });
    return true;
  }
  const ok = await redis.set(tripLockKey(tripId), driverId, 'EX', ttlSeconds, 'NX');
  return ok === 'OK';
}

async function setDriverActiveTrip(driverId, tripId) {
  if (env.demoMode) {
    const prev = demoMeta.get(driverId) || {};
    if (tripId) {
      demoMeta.set(driverId, { ...prev, activeTripId: tripId });
    } else {
      delete prev.activeTripId;
      demoMeta.set(driverId, prev);
    }
    return;
  }
  if (tripId) {
    await redis.hset(metaKey(driverId), 'activeTripId', tripId);
  } else {
    await redis.hdel(metaKey(driverId), 'activeTripId');
  }
}

async function getDriverMeta(driverId) {
  if (env.demoMode) {
    return demoMeta.get(driverId) || {};
  }
  return redis.hgetall(metaKey(driverId));
}

module.exports = {
  redis,
  setDriverLocation,
  removeDriverLocation,
  findNearbyDrivers,
  acquireTripLock,
  setDriverActiveTrip,
  getDriverMeta,
};
