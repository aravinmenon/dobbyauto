const db = require('../config/db');
const env = require('../config/env');
const redisSvc = require('../config/redis');
const { getDemoState } = require('../config/demoStore');
const { sendPushNotification } = require('../config/firebase');
const { getIO } = require('./socketService');
const { notifyPhone, rideRequestText, publicNotifyResult } = require('./notifyService');
const catalogService = require('./catalogService');

let loopTimer = null;

function getRadii() {
  return env.dispatchRadiiKm.length ? env.dispatchRadiiKm : [5, 10, 15];
}

function getRoundSeconds() {
  return env.dispatchRoundSeconds || 15;
}

function isRecentLocation(meta) {
  const updatedAt = Number(meta?.updatedAt || 0);
  if (!updatedAt) return false;
  return Date.now() - updatedAt <= env.driverLocationMaxAgeSeconds * 1000;
}

async function filterEligibleDrivers(nearby, trip) {
  const rejected = new Set(
    (getDemoState().rejected_trips || [])
      .filter((r) => r.tripId === trip.id)
      .map((r) => r.driverId)
  );
  const eligible = [];
  for (const drv of nearby) {
    if (rejected.has(drv.driverId)) continue;
    const meta = await redisSvc.getDriverMeta(drv.driverId);
    if (meta?.activeTripId && meta.activeTripId !== trip.id) continue;
    if (!isRecentLocation(meta)) continue;

    const userRes = await db.query('SELECT id, name, phone, fcm_token FROM users WHERE id = $1', [drv.driverId]);
    const profRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [drv.driverId]);
    const user = userRes.rows[0];
    const prof = profRes.rows[0];
    if (!user || !prof) continue;
    if (prof.approval_status !== 'approved' || !prof.is_online) continue;
    if (prof.vehicle_type !== trip.vehicle_type) continue;

    eligible.push({
      driverId: drv.driverId,
      distanceKm: drv.distanceKm,
      name: user.name || 'Driver',
      phone: user.phone || null,
      fcmToken: user.fcm_token || null,
      vehicleNumber: prof.vehicle_number || null,
    });
  }
  return eligible;
}

async function dispatchRound(trip, roundIdx = 0) {
  const radii = getRadii();
  const radiusKm = radii[roundIdx];
  if (!radiusKm) return { notifiedDrivers: [], driverAlerts: [], exhausted: true };

  const alreadyNotified = new Set(
    Array.isArray(trip.dispatch_notified) ? trip.dispatch_notified : []
  );

  // Priority Round (-1): if customer requested a specific favorite driver, notify them first
  if (roundIdx === 0 && trip.preferred_driver_id && !trip.preferred_dispatched) {
    trip.preferred_dispatched = true;
    const prefId = trip.preferred_driver_id;
    const meta = await redisSvc.getDriverMeta(prefId);
    const userRes = await db.query('SELECT id, name, phone, fcm_token FROM users WHERE id = $1', [prefId]);
    const profRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [prefId]);
    const u = userRes.rows[0];
    const p = profRes.rows[0];
    if (u && p && p.approval_status === 'approved' && p.is_online && p.vehicle_type === trip.vehicle_type && !meta?.activeTripId) {
      const roundSec = getRoundSeconds();
      alreadyNotified.add(prefId);
      const io = getIO();
      io?.to(`driver:${prefId}`).emit('trip:new_request', {
        tripId: trip.id,
        pickupAddress: trip.pickup_address,
        dropAddress: trip.drop_address,
        pickupLat: trip.pickup_lat,
        pickupLng: trip.pickup_lng,
        estimatedKm: trip.estimated_km,
        estimatedFare: trip.estimated_fare,
        distanceToPickupKm: 0,
        paymentMethod: trip.payment_method,
        tripType: trip.trip_type,
        pickupNote: trip.pickup_note,
        riderName: trip.rider_name,
        riderPhone: trip.rider_phone,
        passengerCount: trip.passenger_count,
        goodsDetails: trip.goods_details,
        scheduledAt: trip.scheduled_at,
        preferredDriverRequest: true,
        expiresInSec: roundSec,
      });
      if (u.fcm_token) {
        sendPushNotification(
          u.fcm_token,
          'Priority Ride Request',
          `Repeat customer requested you: ${trip.pickup_address} -> ${trip.drop_address}`,
          { tripId: trip.id, type: 'ride_request', preferred: true },
          { channelId: 'ride_requests', sound: 'ride_alert' }
        );
      }
      const driverAlerts = [];
      if (u.phone) {
        const sent = await notifyPhone(u.phone, rideRequestText(trip));
        driverAlerts.push({ driverId: prefId, ...publicNotifyResult(sent, { includeLinks: false }) });
      }
      const nextAt = new Date(Date.now() + roundSec * 1000).toISOString();
      await db.query(
        'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
        [-1, nextAt, JSON.stringify(Array.from(alreadyNotified)), trip.id]
      );
      return {
        radiusKm: 0,
        preferredOnly: true,
        notifiedDrivers: [{ driverId: prefId, distanceKm: 0, name: u.name || 'Driver', phone: u.phone || null, vehicleNumber: p.vehicle_number || null }],
        driverAlerts,
        exhausted: false,
      };
    }
  }

  const nearby = await redisSvc.findNearbyDrivers(
    Number(trip.pickup_lat),
    Number(trip.pickup_lng),
    radiusKm,
    trip.vehicle_type,
    15
  );
  const eligible = await filterEligibleDrivers(nearby, trip);
  const toNotify = eligible.filter((d) => !alreadyNotified.has(d.driverId));

  const io = getIO();
  const driverAlertText = rideRequestText(trip);
  const driverAlerts = [];
  const roundSec = getRoundSeconds();

  for (const drv of toNotify) {
    alreadyNotified.add(drv.driverId);
    io?.to(`driver:${drv.driverId}`).emit('trip:new_request', {
      tripId: trip.id,
      pickupAddress: trip.pickup_address,
      dropAddress: trip.drop_address,
      pickupLat: trip.pickup_lat,
      pickupLng: trip.pickup_lng,
      estimatedKm: trip.estimated_km,
      estimatedFare: trip.estimated_fare,
      distanceToPickupKm: drv.distanceKm,
      paymentMethod: trip.payment_method,
      tripType: trip.trip_type,
      pickupNote: trip.pickup_note,
      riderName: trip.rider_name,
      riderPhone: trip.rider_phone,
      passengerCount: trip.passenger_count,
      goodsDetails: trip.goods_details,
      scheduledAt: trip.scheduled_at,
      radiusKm,
      expiresInSec: roundSec,
    });

    if (drv.fcmToken) {
      sendPushNotification(
        drv.fcmToken,
        'New Ride Request',
        `${trip.pickup_address} -> ${trip.drop_address} (Rs.${trip.estimated_fare})`,
        { tripId: trip.id, type: 'ride_request', radiusKm },
        { channelId: 'ride_requests', sound: 'ride_alert' }
      );
    }

    if (drv.phone) {
      const sent = await notifyPhone(drv.phone, driverAlertText);
      driverAlerts.push({
        driverId: drv.driverId,
        ...publicNotifyResult(sent, { includeLinks: false }),
      });
    }
  }

  const nextAt = new Date(Date.now() + roundSec * 1000).toISOString();
  const notifiedList = Array.from(alreadyNotified);
  await db.query(
    'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
    [roundIdx, nextAt, JSON.stringify(notifiedList), trip.id]
  );

  return {
    radiusKm,
    notifiedDrivers: toNotify,
    driverAlerts,
    exhausted: false,
  };
}

async function closeDispatch(tripId, reason = 'closed', notifiedIds = null) {
  let ids = notifiedIds;
  if (!ids) {
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    ids = Array.isArray(rows[0]?.dispatch_notified) ? rows[0].dispatch_notified : [];
  }
  await db.query(
    'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
    [0, null, JSON.stringify([]), tripId]
  );
  const io = getIO();
  for (const driverId of ids || []) {
    io?.to(`driver:${driverId}`).emit('trip:request_closed', { tripId, reason });
  }
}

async function advanceDueDispatches() {
  const { rows } = await db.query(
    "SELECT * FROM trips WHERE status = 'requested' AND driver_id IS NULL AND dispatch_next_at IS NOT NULL AND dispatch_next_at <= NOW()"
  );
  const radii = getRadii();
  for (const trip of rows) {
    const nextRound = Number(trip.dispatch_round || 0) + 1;
    if (nextRound < radii.length) {
      await dispatchRound(trip, nextRound);
    } else {
      await closeDispatch(trip.id, 'timeout', trip.dispatch_notified);
      await catalogService.recordStatus({
        tripId: trip.id,
        status: 'requested',
        actorRole: 'system',
        actorId: null,
        note: 'No driver found in 15 km — tap Retry',
      });
      getIO()?.to(`user:${trip.customer_id}`).emit('trip:no_driver', {
        tripId: trip.id,
        message: 'No drivers available nearby right now. Tap Retry to search again.',
      });
    }
  }
}

function startDispatchLoop() {
  if (loopTimer) return loopTimer;
  loopTimer = setInterval(() => {
    advanceDueDispatches().catch((err) => {
      console.error('Dispatch loop error:', err.message);
    });
  }, 1000);
  if (typeof loopTimer.unref === 'function') loopTimer.unref();
  return loopTimer;
}

function stopDispatchLoop() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
}

module.exports = {
  dispatchRound,
  closeDispatch,
  advanceDueDispatches,
  startDispatchLoop,
  stopDispatchLoop,
  getRadii,
  getRoundSeconds,
};
