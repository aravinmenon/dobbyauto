const env = require('../config/env');
const db = require('../config/db');
const redisSvc = require('../config/redis');
const { haversineKm } = require('./fareService');
function getIO() {
  return require('./socketService').getIO();
}

const demoTimers = new Map();
const lastManualUpdate = new Map();

function emitLocation({ tripId, customerId, driverId, lat, lng, heading = 0 }) {
  const payload = { tripId, driverId, lat, lng, heading };
  const io = getIO();
  if (!io) return payload;
  if (tripId) io.to(`trip:${tripId}`).emit('trip:driver_location', payload);
  if (customerId) io.to(`user:${customerId}`).emit('trip:driver_location', payload);
  io.to('admin').emit('admin:driver_location', { driverId, lat, lng });
  return payload;
}

async function getTrip(tripId) {
  const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
  return rows[0] || null;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

async function snapshotForTrip(trip) {
  const pickup = { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng), address: trip.pickup_address };
  const drop = { lat: Number(trip.drop_lat), lng: Number(trip.drop_lng), address: trip.drop_address };
  let driverLocation = null;
  let distanceKm = null;
  let etaMin = null;

  if (trip.driver_id) {
    const meta = await redisSvc.getDriverMeta(trip.driver_id);
    if (meta?.lat != null && meta?.lng != null) {
      driverLocation = { lat: Number(meta.lat), lng: Number(meta.lng) };
      const target = trip.status === 'started' ? drop : pickup;
      distanceKm = Number(haversineKm(driverLocation.lat, driverLocation.lng, target.lat, target.lng).toFixed(2));
      etaMin = Math.max(1, Math.round(distanceKm * 3));
    }
  }

  return {
    tripId: trip.id,
    status: trip.status,
    pickup,
    drop,
    driverLocation,
    distanceKm,
    etaMin,
    target: trip.status === 'started' ? 'drop' : 'pickup',
  };
}

async function updateDriverLiveLocation({ driverId, lat, lng, vehicleType = 'auto', heading = 0, manual = false }) {
  await redisSvc.setDriverLocation(driverId, lat, lng, vehicleType);
  if (manual) lastManualUpdate.set(driverId, Date.now());

  const meta = await redisSvc.getDriverMeta(driverId);
  const tripId = meta?.activeTripId;
  if (!tripId) {
    getIO()?.to('admin').emit('admin:driver_location', { driverId, lat, lng });
    return { lat, lng, tripId: null };
  }

  const trip = await getTrip(tripId);
  emitLocation({
    tripId,
    customerId: trip?.customer_id,
    driverId,
    lat,
    lng,
    heading,
  });
  return { lat, lng, tripId };
}

function stopDemoTracking(tripId) {
  const timer = demoTimers.get(tripId);
  if (timer) clearInterval(timer);
  demoTimers.delete(tripId);
}

async function startDemoTracking(trip, driverId) {
  if (!env.demoMode || !trip?.id || !driverId) return;
  stopDemoTracking(trip.id);

  const pickup = { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng) };
  const drop = { lat: Number(trip.drop_lat), lng: Number(trip.drop_lng) };
  const startPoint = {
    lat: pickup.lat + 0.0072,
    lng: pickup.lng + 0.0048,
  };

  await updateDriverLiveLocation({
    driverId,
    lat: startPoint.lat,
    lng: startPoint.lng,
    vehicleType: trip.vehicle_type || 'auto',
  });

  let step = 0;
  const timer = setInterval(async () => {
    try {
      if (Date.now() - (lastManualUpdate.get(driverId) || 0) < 8000) return;
      const current = await getTrip(trip.id);
      if (!current || ['cancelled', 'completed'].includes(current.status)) {
        stopDemoTracking(trip.id);
        return;
      }

      const meta = await redisSvc.getDriverMeta(driverId);
      const from = {
        lat: Number(meta.lat || startPoint.lat),
        lng: Number(meta.lng || startPoint.lng),
      };
      const goingToDrop = current.status === 'started';
      const target = goingToDrop ? drop : pickup;
      const remaining = haversineKm(from.lat, from.lng, target.lat, target.lng);
      if (remaining < 0.04) {
        await updateDriverLiveLocation({
          driverId,
          lat: target.lat,
          lng: target.lng,
          vehicleType: current.vehicle_type || 'auto',
        });
        return;
      }

      step += 1;
      const t = Math.min(0.28, 0.12 + step * 0.01);
      await updateDriverLiveLocation({
        driverId,
        lat: lerp(from.lat, target.lat, t),
        lng: lerp(from.lng, target.lng, t),
        vehicleType: current.vehicle_type || 'auto',
      });
    } catch (err) {
      console.error('Demo live tracking error:', err.message);
    }
  }, 2500);

  if (typeof timer.unref === 'function') timer.unref();
  demoTimers.set(trip.id, timer);
}

module.exports = {
  emitLocation,
  snapshotForTrip,
  updateDriverLiveLocation,
  startDemoTracking,
  stopDemoTracking,
};
