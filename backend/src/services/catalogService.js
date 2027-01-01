const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const { getDemoState } = require('../config/demoStore');

const uuid = () => crypto.randomUUID();

function demo() {
  const state = getDemoState();
  state.favourites = state.favourites || [];
  state.payments = state.payments || [];
  state.status_history = state.status_history || [];
  state.destinations = state.destinations || [];
  state.vehicle_categories = state.vehicle_categories || [];
  state.vehicles = state.vehicles || [];
  state.banners = state.banners || [];
  state.support_tickets = state.support_tickets || state.complaints || [];
  state.app_config = state.app_config || {
    themeMode: 'normal',
    androidTemplate: 'tn_ride_gold',
    requireScreenApproval: true,
    approvedScreens: ['home', 'booking', 'tracking', 'profile'],
  };
  return state;
}

function getAppConfig() {
  return demo().app_config;
}

function updateAppConfig(patch = {}) {
  const curr = getAppConfig();
  const next = {
    ...curr,
    ...(patch.themeMode ? { themeMode: patch.themeMode } : {}),
    ...(patch.androidTemplate ? { androidTemplate: patch.androidTemplate } : {}),
    ...(typeof patch.requireScreenApproval === 'boolean'
      ? { requireScreenApproval: patch.requireScreenApproval }
      : {}),
    ...(Array.isArray(patch.approvedScreens) ? { approvedScreens: patch.approvedScreens } : {}),
    updatedAt: new Date().toISOString(),
  };
  demo().app_config = next;
  return next;
}

function mapCity(row) {
  return {
    id: row.id,
    name: row.name,
    nameTa: row.nameTa || row.name_ta || row.name,
    tagline: row.tagline,
    lat: Number(row.lat),
    lng: Number(row.lng),
    startingFare: Number(row.startingFare ?? row.starting_fare ?? 149),
    isPopular: row.isPopular ?? row.is_popular ?? true,
    color: row.color || '#FFD000',
  };
}

function mapPackage(row) {
  return {
    id: row.id,
    title: row.title,
    titleTa: row.titleTa || row.title_ta || row.title,
    from: row.from || row.from_city,
    to: row.to || row.to_city,
    duration: row.duration,
    vehicleType: row.vehicleType || row.vehicle_type,
    price: Number(row.price),
    active: row.active !== false,
  };
}

function mapCoupon(row) {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    discountType: row.discountType || row.discount_type,
    discountValue: Number(row.discountValue ?? row.discount_value),
    minFare: Number(row.minFare ?? row.min_fare ?? 0),
    maxDiscount: Number(row.maxDiscount ?? row.max_discount ?? 500),
    active: row.active !== false,
  };
}

async function getHomeData() {
  if (env.demoMode) {
    const state = demo();
    return {
      cities: (state.cities || []).map(mapCity),
      travelPackages: (state.travel_packages || []).filter((p) => p.active).map(mapPackage),
      banners: (state.banners || []).filter((b) => b.active !== false),
      coupons: (state.coupons || []).filter((c) => c.active).map(mapCoupon),
      destinations: state.destinations || [],
      vehicleCategories: state.vehicle_categories || [],
    };
  }
  const [cities, packages, banners, coupons, destinations, categories] = await Promise.all([
    db.query('SELECT * FROM cities ORDER BY name'),
    db.query('SELECT * FROM travel_packages WHERE active = TRUE ORDER BY price'),
    db.query('SELECT * FROM banners WHERE active = TRUE'),
    db.query('SELECT * FROM coupons WHERE active = TRUE'),
    db.query('SELECT * FROM destinations ORDER BY name'),
    db.query('SELECT * FROM vehicle_categories WHERE is_active = TRUE'),
  ]);
  return {
    cities: cities.rows.map(mapCity),
    travelPackages: packages.rows.map(mapPackage),
    banners: banners.rows,
    coupons: coupons.rows.map(mapCoupon),
    destinations: destinations.rows,
    vehicleCategories: categories.rows,
  };
}

async function listCoupons() {
  if (env.demoMode) return (demo().coupons || []).map(mapCoupon);
  const { rows } = await db.query('SELECT * FROM coupons ORDER BY code');
  return rows.map(mapCoupon);
}

async function findCoupon(code) {
  const normalized = String(code || '').trim().toUpperCase();
  const coupons = await listCoupons();
  return coupons.find((c) => c.code.toUpperCase() === normalized && c.active) || null;
}

async function createCoupon(data) {
  const coupon = {
    id: env.demoMode ? `cpn-${Date.now()}` : uuid(),
    code: data.code.toUpperCase(),
    title: data.title,
    discountType: data.discountType,
    discountValue: data.discountValue,
    minFare: data.minFare || 0,
    maxDiscount: data.maxDiscount || 500,
    active: true,
  };
  if (env.demoMode) {
    demo().coupons.unshift(coupon);
    return coupon;
  }
  await db.query(
    `INSERT INTO coupons (id, code, title, discount_type, discount_value, min_fare, max_discount, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)`,
    [coupon.id, coupon.code, coupon.title, coupon.discountType, coupon.discountValue, coupon.minFare, coupon.maxDiscount]
  );
  return coupon;
}

async function deleteCoupon(id) {
  if (env.demoMode) {
    const state = demo();
    state.coupons = (state.coupons || []).filter((c) => c.id !== id);
    return;
  }
  await db.query('DELETE FROM coupons WHERE id = $1', [id]);
}

async function listCities() {
  if (env.demoMode) return (demo().cities || []).map(mapCity);
  const { rows } = await db.query('SELECT * FROM cities ORDER BY name');
  return rows.map(mapCity);
}

async function createCity(data) {
  const city = {
    id: env.demoMode ? `city-${Date.now()}` : uuid(),
    name: data.name,
    nameTa: data.nameTa || data.name,
    tagline: data.tagline || 'Tamil Nadu Intercity & Local',
    lat: data.lat || 11.6643,
    lng: data.lng || 78.146,
    startingFare: data.startingFare || 149,
    isPopular: true,
    color: '#FFD000',
  };
  if (env.demoMode) {
    demo().cities.push(city);
    return city;
  }
  await db.query(
    `INSERT INTO cities (id, name, name_ta, tagline, lat, lng, starting_fare, is_popular, color)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)`,
    [city.id, city.name, city.nameTa, city.tagline, city.lat, city.lng, city.startingFare, city.color]
  );
  return city;
}

async function deleteCity(id) {
  if (env.demoMode) {
    const state = demo();
    state.cities = (state.cities || []).filter((c) => c.id !== id);
    return;
  }
  await db.query('DELETE FROM cities WHERE id = $1', [id]);
}

async function listPackages() {
  if (env.demoMode) return (demo().travel_packages || []).map(mapPackage);
  const { rows } = await db.query('SELECT * FROM travel_packages ORDER BY price');
  return rows.map(mapPackage);
}

async function createPackage(data) {
  const pkg = {
    id: env.demoMode ? `pkg-${Date.now()}` : uuid(),
    title: data.title,
    titleTa: data.title,
    from: data.from,
    to: data.to,
    duration: data.duration,
    vehicleType: data.vehicleType,
    price: data.price,
    active: true,
  };
  if (env.demoMode) {
    demo().travel_packages.unshift(pkg);
    return pkg;
  }
  await db.query(
    `INSERT INTO travel_packages (id, title, title_ta, from_city, to_city, duration, vehicle_type, price, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)`,
    [pkg.id, pkg.title, pkg.titleTa, pkg.from, pkg.to, pkg.duration, pkg.vehicleType, pkg.price]
  );
  return pkg;
}

async function deletePackage(id) {
  if (env.demoMode) {
    const state = demo();
    state.travel_packages = (state.travel_packages || []).filter((p) => p.id !== id);
    return;
  }
  await db.query('DELETE FROM travel_packages WHERE id = $1', [id]);
}

async function listBanners() {
  if (env.demoMode) return demo().banners || [];
  const { rows } = await db.query('SELECT * FROM banners ORDER BY title');
  return rows;
}

async function createBanner(data) {
  const banner = {
    id: env.demoMode ? `bnr-${Date.now()}` : uuid(),
    title: data.title,
    subtitle: data.subtitle || '',
    badge: data.badge || '',
    theme: data.theme || 'yellow',
    active: true,
  };
  if (env.demoMode) {
    demo().banners.unshift(banner);
    return banner;
  }
  await db.query(
    `INSERT INTO banners (id, title, subtitle, badge, theme, active) VALUES ($1,$2,$3,$4,$5,TRUE)`,
    [banner.id, banner.title, banner.subtitle, banner.badge, banner.theme]
  );
  return banner;
}

async function deleteBanner(id) {
  if (env.demoMode) {
    const state = demo();
    state.banners = (state.banners || []).filter((b) => b.id !== id);
    return;
  }
  await db.query('DELETE FROM banners WHERE id = $1', [id]);
}

async function listDestinations() {
  if (env.demoMode) return demo().destinations || [];
  const { rows } = await db.query('SELECT * FROM destinations ORDER BY name');
  return rows;
}

async function createDestination(data) {
  const dest = {
    id: env.demoMode ? `dest-${Date.now()}` : uuid(),
    cityId: data.cityId || null,
    name: data.name,
    nameTa: data.nameTa || data.name,
    lat: data.lat || null,
    lng: data.lng || null,
  };
  if (env.demoMode) {
    demo().destinations.push(dest);
    return dest;
  }
  await db.query(
    `INSERT INTO destinations (id, city_id, name, name_ta, lat, lng) VALUES ($1,$2,$3,$4,$5,$6)`,
    [dest.id, dest.cityId, dest.name, dest.nameTa, dest.lat, dest.lng]
  );
  return dest;
}

async function deleteDestination(id) {
  if (env.demoMode) {
    const state = demo();
    state.destinations = (state.destinations || []).filter((d) => d.id !== id);
    return;
  }
  await db.query('DELETE FROM destinations WHERE id = $1', [id]);
}

async function listNotifications(user) {
  if (env.demoMode) {
    return (demo().notifications || []).filter(
      (n) => n.user_id === user.id || n.user_id === 'all' || n.target_role === user.role
    );
  }
  const { rows } = await db.query(
    `SELECT * FROM notifications
     WHERE user_id = $1 OR user_id = 'all' OR target_role = $2
     ORDER BY created_at DESC LIMIT 50`,
    [user.id, user.role]
  );
  return rows;
}

async function markNotificationsRead(user) {
  if (env.demoMode) {
    for (const n of demo().notifications || []) {
      if (n.user_id === user.id || n.user_id === 'all' || n.target_role === user.role) n.read = true;
    }
    return;
  }
  await db.query(
    `UPDATE notifications SET read = TRUE
     WHERE user_id = $1 OR user_id = 'all' OR target_role = $2`,
    [user.id, user.role]
  );
}

async function broadcastNotification({ title, message, targetRole }) {
  const item = {
    id: uuid(),
    user_id: 'all',
    target_role: targetRole,
    title,
    message,
    read: false,
    created_at: new Date().toISOString(),
  };
  if (env.demoMode) {
    demo().notifications.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO notifications (id, user_id, target_role, title, message, read)
     VALUES ($1,$2,$3,$4,$5,FALSE)`,
    [item.id, item.user_id, item.target_role, item.title, item.message]
  );
  return item;
}

async function listWithdrawals() {
  if (env.demoMode) {
    const state = demo();
    return (state.withdrawal_requests || []).map((w) => {
      const u = (state.users || []).find((x) => x.id === w.driver_id);
      return { ...w, driver_name: u?.name || 'Driver', driver_phone: u?.phone || '' };
    });
  }
  const { rows } = await db.query(
    `SELECT w.*, u.name AS driver_name, u.phone AS driver_phone
     FROM withdrawal_requests w
     LEFT JOIN users u ON u.id = w.driver_id
     ORDER BY w.created_at DESC`
  );
  return rows;
}

async function createWithdrawal({ driverId, amount, upiId }) {
  const item = {
    id: uuid(),
    driver_id: driverId,
    amount,
    upi_id: upiId || null,
    status: 'pending',
    created_at: new Date().toISOString(),
    processed_at: null,
  };
  if (env.demoMode) {
    demo().withdrawal_requests.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO withdrawal_requests (id, driver_id, amount, upi_id, status)
     VALUES ($1,$2,$3,$4,'pending')`,
    [item.id, item.driver_id, item.amount, item.upi_id]
  );
  return item;
}

async function updateWithdrawal(id, status) {
  if (env.demoMode) {
    const w = (demo().withdrawal_requests || []).find((x) => x.id === id);
    if (!w) return null;
    w.status = status;
    w.processed_at = new Date().toISOString();
    return w;
  }
  const { rows } = await db.query(
    `UPDATE withdrawal_requests SET status = $1, processed_at = NOW() WHERE id = $2 RETURNING *`,
    [status, id]
  );
  return rows[0] || null;
}

async function listAuditLogs() {
  if (env.demoMode) return (demo().audit_logs || []).slice(0, 100);
  const { rows } = await db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
  return rows;
}

async function logAdminAction(adminId, action, details) {
  const item = {
    id: uuid(),
    admin_id: adminId,
    action,
    details,
    created_at: new Date().toISOString(),
  };
  if (env.demoMode) {
    const state = demo();
    state.audit_logs = state.audit_logs || [];
    state.audit_logs.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO audit_logs (id, admin_id, action, details) VALUES ($1,$2,$3,$4)`,
    [item.id, item.admin_id, item.action, item.details]
  );
  return item;
}

async function recordStatus({ tripId, status, actorRole, actorId, note }) {
  const item = {
    id: uuid(),
    trip_id: tripId,
    status,
    actor_role: actorRole || null,
    actor_id: actorId || null,
    note: note || null,
    created_at: new Date().toISOString(),
  };
  if (env.demoMode) {
    demo().status_history.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO booking_status_history (id, trip_id, status, actor_role, actor_id, note)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [item.id, item.trip_id, item.status, item.actor_role, item.actor_id, item.note]
  );
  return item;
}

async function listStatusHistory(tripId) {
  if (env.demoMode) return (demo().status_history || []).filter((s) => s.trip_id === tripId);
  const { rows } = await db.query(
    'SELECT * FROM booking_status_history WHERE trip_id = $1 ORDER BY created_at ASC',
    [tripId]
  );
  return rows;
}

async function recordPayment({ tripId, customerId, amount, method, status, providerRef }) {
  const item = {
    id: uuid(),
    trip_id: tripId,
    customer_id: customerId,
    amount,
    method,
    status: status || 'pending',
    provider_ref: providerRef || null,
    created_at: new Date().toISOString(),
  };
  if (env.demoMode) {
    demo().payments.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO payments (id, trip_id, customer_id, amount, method, status, provider_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [item.id, item.trip_id, item.customer_id, item.amount, item.method, item.status, item.provider_ref]
  );
  return item;
}

async function listPayments() {
  if (env.demoMode) {
    const state = demo();
    const existingTripIds = new Set((state.payments || []).map((p) => p.trip_id));
    for (const t of state.trips || []) {
      if (existingTripIds.has(t.id)) continue;
      state.payments.push({
        id: `pay-${t.id}`,
        trip_id: t.id,
        customer_id: t.customer_id,
        amount: Number(t.final_fare || t.estimated_fare || 0),
        method: t.payment_method,
        status: t.payment_status || (t.status === 'completed' ? 'paid' : 'pending'),
        created_at: t.completed_at || t.created_at,
        pickup_address: t.pickup_address,
        drop_address: t.drop_address,
      });
    }
    return state.payments;
  }
  const { rows } = await db.query(
    `SELECT p.*, t.pickup_address, t.drop_address
     FROM payments p
     LEFT JOIN trips t ON t.id = p.trip_id
     ORDER BY p.created_at DESC`
  );
  return rows;
}

async function updatePayment(id, status) {
  if (env.demoMode) {
    const pay = (demo().payments || []).find((p) => p.id === id);
    if (pay) pay.status = status;
    return pay || null;
  }
  const { rows } = await db.query('UPDATE payments SET status = $1 WHERE id = $2 RETURNING *', [status, id]);
  return rows[0] || null;
}

async function listFavourites(userId) {
  if (env.demoMode) return (demo().favourites || []).filter((f) => f.user_id === userId);
  const { rows } = await db.query(
    'SELECT * FROM saved_addresses WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return rows;
}

async function addFavourite(userId, data) {
  const item = {
    id: uuid(),
    user_id: userId,
    label: data.label,
    address: data.address,
    lat: data.lat || null,
    lng: data.lng || null,
    is_favourite: data.isFavourite !== false,
    created_at: new Date().toISOString(),
  };
  if (env.demoMode) {
    demo().favourites.unshift(item);
    return item;
  }
  await db.query(
    `INSERT INTO saved_addresses (id, user_id, label, address, lat, lng, is_favourite)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [item.id, item.user_id, item.label, item.address, item.lat, item.lng, item.is_favourite]
  );
  return item;
}

async function deleteFavourite(userId, id) {
  if (env.demoMode) {
    const state = demo();
    state.favourites = (state.favourites || []).filter((f) => !(f.id === id && f.user_id === userId));
    return;
  }
  await db.query('DELETE FROM saved_addresses WHERE id = $1 AND user_id = $2', [id, userId]);
}

async function listVehicleCategories() {
  if (env.demoMode) return demo().vehicle_categories || [];
  const { rows } = await db.query('SELECT * FROM vehicle_categories ORDER BY seats');
  return rows;
}

async function listVehicles() {
  if (env.demoMode) {
    const state = demo();
    if ((state.vehicles || []).length) return state.vehicles;
    return (state.drivers || []).map((d) => ({
      id: d.user_id,
      driver_id: d.user_id,
      category_id: d.vehicle_type,
      vehicle_number: d.vehicle_number,
      model: d.vehicle_model || d.vehicle_type,
      seats: d.seating_capacity || 4,
      is_available: d.approval_status === 'approved',
    }));
  }
  const { rows } = await db.query('SELECT * FROM vehicles ORDER BY created_at DESC');
  return rows;
}

module.exports = {
  getHomeData,
  listCoupons,
  findCoupon,
  createCoupon,
  deleteCoupon,
  listCities,
  createCity,
  deleteCity,
  listPackages,
  createPackage,
  deletePackage,
  listBanners,
  createBanner,
  deleteBanner,
  listDestinations,
  createDestination,
  deleteDestination,
  listNotifications,
  markNotificationsRead,
  broadcastNotification,
  listWithdrawals,
  createWithdrawal,
  updateWithdrawal,
  listAuditLogs,
  logAdminAction,
  recordStatus,
  listStatusHistory,
  recordPayment,
  listPayments,
  updatePayment,
  listFavourites,
  addFavourite,
  deleteFavourite,
  listVehicleCategories,
  listVehicles,
  getAppConfig,
  updateAppConfig,
};
