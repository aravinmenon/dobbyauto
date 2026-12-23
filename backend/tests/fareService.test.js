const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://localhost:5432/test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_unit_tests_only_12345';

const { haversineKm, calculateFare } = require('../src/services/fareService');
const { t } = require('../src/services/i18n');

test('haversineKm returns ~0 for same coordinates', () => {
  const d = haversineKm(12.4231, 78.2169, 12.4231, 78.2169);
  assert.equal(d, 0);
});

test('calculateFare applies base fare within base_km during daytime', () => {
  const config = { base_fare: '40.00', base_km: '1.50', per_km_rate: '18.00', night_multiplier: '1.25' };
  const daytime = new Date('2026-12-21T14:00:00');
  const res = calculateFare(config, 1.2, daytime);
  assert.equal(res.estimatedFare, 40);
  assert.equal(res.isNight, false);
  assert.equal(res.extraKm, 0);
});

test('calculateFare adds per-km rate beyond base_km and applies night multiplier', () => {
  const config = { base_fare: '40.00', base_km: '1.50', per_km_rate: '18.00', night_multiplier: '1.25' };
  const daytime = new Date('2026-12-21T14:00:00');
  const dayRes = calculateFare(config, 3.5, daytime);
  // 40 + (3.5 - 1.5) * 18 = 76
  assert.equal(dayRes.estimatedFare, 76);
  assert.equal(dayRes.extraKm, 2);

  const nighttime = new Date('2026-12-21T23:00:00');
  const nightRes = calculateFare(config, 3.5, nighttime);
  // 76 * 1.25 = 95
  assert.equal(nightRes.estimatedFare, 95);
  assert.equal(nightRes.isNight, true);
});

test('i18n returns Tamil and English messages', () => {
  assert.ok(t('en', 'trip_accepted').includes('Driver'));
  assert.ok(t('ta', 'trip_accepted').includes('ஓட்டுநர்'));
});
