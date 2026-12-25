const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';

const { searchLandmarks, searchPlaces, assertLocalAreaTrip } = require('../src/services/placesService');

test('landmark search finds KGISL by short area name', () => {
  const places = searchLandmarks('kgisl', 'en');
  assert.ok(places.some((place) => place.id === 'kgisl'));
  assert.match(places.find((place) => place.id === 'kgisl').name, /KGISL/);
});

test('short queries return nearby Kaveripattinam landmarks first', async () => {
  const places = await searchPlaces('', 'en', { lat: 12.4231, lng: 78.2169, tripType: 'local' });
  assert.ok(places.length >= 5);
  assert.equal(places[0].id, 'bus_stand');
  assert.ok(places.every((place) => place.distanceKm <= 2));
});

test('local kgisl search still shows the matching outstation campus', async () => {
  const places = await searchPlaces('kgisl', 'en', {
    lat: 12.4231,
    lng: 78.2169,
    tripType: 'local',
  });
  assert.ok(places.length >= 1);
  assert.ok(places.some((place) => /kgisl/i.test(`${place.name} ${place.address} ${place.id}`)));
  assert.ok(places.some((place) => place.outsideLocalArea));
});

test('local booking rejects drops outside the pickup area', () => {
  assert.throws(() => assertLocalAreaTrip('local', 120), /Outstation/);
  assert.doesNotThrow(() => assertLocalAreaTrip('local', 8));
  assert.doesNotThrow(() => assertLocalAreaTrip('outstation', 120));
});
