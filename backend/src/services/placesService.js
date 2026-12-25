const { LANDMARKS, REGIONAL_PLACES, LOCAL_AREA_KM } = require('../config/landmarks');

const KAVERI = { lat: 12.4231, lng: 78.2169 };
const USER_AGENT = 'TNRide/1.0 (dobbyauto; kaveripattinam booking)';
const LOCAL_TRIP_TYPES = new Set(['local', 'rental']);

function mapsKey() {
  return String(process.env.GOOGLE_MAPS_API_KEY || '').trim();
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\bbustand\b/g, 'bus stand')
    .replace(/[^a-z0-9\u0b80-\u0bff]+/g, ' ')
    .trim();
}

function landmarkLabel(landmark, lang) {
  return lang === 'ta' ? landmark.nameTa : landmark.nameEn;
}

function searchLandmarks(query, lang) {
  const q = normalize(query);
  if (!q) return [];
  return [...LANDMARKS, ...REGIONAL_PLACES].filter((landmark) => {
    const hay = `${normalize(landmark.nameEn)} ${normalize(landmark.nameTa)} ${normalize(landmark.id)}`;
    return hay.includes(q) || q.split(' ').every((part) => hay.includes(part));
  }).map((landmark) => ({
    id: landmark.id,
    name: landmarkLabel(landmark, lang),
    address: landmarkLabel(landmark, lang),
    lat: landmark.lat,
    lng: landmark.lng,
    source: 'landmark',
  }));
}

function parseBias(lat, lng) {
  const biasLat = Number(lat);
  const biasLng = Number(lng);
  if (Number.isFinite(biasLat) && Number.isFinite(biasLng)) {
    return { lat: biasLat, lng: biasLng };
  }
  return KAVERI;
}

function bboxAround(lat, lng, radiusKm) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return {
    minLng: lng - dLng,
    minLat: lat - dLat,
    maxLng: lng + dLng,
    maxLat: lat + dLat,
  };
}

function areaLabel(place) {
  const parts = String(place.address || place.name || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts.slice(-3, -1).join(', ') || parts[1];
  return parts[0] || '';
}

function uniquePlaces(places) {
  const seen = new Set();
  const out = [];
  for (const place of places) {
    const key = `${Number(place.lat).toFixed(4)},${Number(place.lng).toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
  }
  return out;
}

async function fetchJson(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } finally {
    clearTimeout(timer);
  }
}

async function googleSearch(query, bias = KAVERI, { localOnly = false } = {}) {
  const key = mapsKey();
  if (!key) return [];
  const params = {
    input: query,
    key,
    components: 'country:in',
    location: `${bias.lat},${bias.lng}`,
    radius: localOnly ? String(LOCAL_AREA_KM * 1000) : '50000',
    language: 'en',
  };
  if (localOnly) params.strictbounds = 'true';
  const autoUrl =
    'https://maps.googleapis.com/maps/api/place/autocomplete/json?' +
    new URLSearchParams(params);
  const auto = await fetchJson(autoUrl);
  const predictions = Array.isArray(auto.data?.predictions) ? auto.data.predictions.slice(0, 5) : [];
  const places = [];
  for (const prediction of predictions) {
    const detailUrl =
      'https://maps.googleapis.com/maps/api/place/details/json?' +
      new URLSearchParams({
        place_id: prediction.place_id,
        fields: 'geometry,formatted_address,name',
        key,
      });
    const detail = await fetchJson(detailUrl);
    const result = detail.data?.result;
    const lat = Number(result?.geometry?.location?.lat);
    const lng = Number(result?.geometry?.location?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    places.push({
      id: prediction.place_id,
      name: result.name || prediction.structured_formatting?.main_text || prediction.description,
      address: result.formatted_address || prediction.description,
      lat,
      lng,
      source: 'google',
    });
  }
  if (places.length) return places;

  const geoUrl =
    'https://maps.googleapis.com/maps/api/geocode/json?' +
    new URLSearchParams({
      address: query,
      key,
      components: 'country:IN',
    });
  const geo = await fetchJson(geoUrl);
  return (geo.data?.results || []).slice(0, 5).map((result, idx) => ({
    id: result.place_id || `google-geo-${idx}`,
    name: result.formatted_address,
    address: result.formatted_address,
    lat: Number(result.geometry.location.lat),
    lng: Number(result.geometry.location.lng),
    source: 'google',
  }));
}

async function nominatimSearch(query, bias = KAVERI, { localOnly = false } = {}) {
  const cleanQuery = String(query || '').replace(/\bbustand\b/gi, 'bus stand').trim();
  const box = bboxAround(bias.lat, bias.lng, localOnly ? LOCAL_AREA_KM : 250);
  const params = {
    q: localOnly ? `${cleanQuery}, Kaveripattinam, Tamil Nadu, India` : `${cleanQuery}, Tamil Nadu, India`,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '8',
    countrycodes: 'in',
    viewbox: `${box.minLng},${box.maxLat},${box.maxLng},${box.minLat}`,
  };
  if (localOnly) params.bounded = '1';
  const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams(params);
  const res = await fetchJson(url, { 'User-Agent': USER_AGENT, Accept: 'application/json' });
  if (!Array.isArray(res.data)) return [];
  return res.data.map((row, idx) => ({
    id: String(row.place_id || `osm-${idx}`),
    name: row.name || row.display_name,
    address: row.display_name,
    lat: Number(row.lat),
    lng: Number(row.lon),
    source: 'osm',
  }));
}

async function photonSearch(query, bias = KAVERI, { localOnly = false } = {}) {
  const params = {
    q: String(query || '').trim(),
    lat: String(bias.lat),
    lon: String(bias.lng),
    limit: '8',
    lang: 'en',
  };
  if (localOnly) {
    const box = bboxAround(bias.lat, bias.lng, LOCAL_AREA_KM);
    params.bbox = `${box.minLng},${box.minLat},${box.maxLng},${box.maxLat}`;
  }
  const url = 'https://photon.komoot.io/api/?' + new URLSearchParams(params);
  const res = await fetchJson(url, { Accept: 'application/json' });
  const features = Array.isArray(res.data?.features) ? res.data.features : [];
  return features
    .map((feature, idx) => {
      const props = feature.properties || {};
      const lng = Number(feature.geometry?.coordinates?.[0]);
      const lat = Number(feature.geometry?.coordinates?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const area = [props.city || props.town || props.village || props.county, props.state].filter(Boolean).join(', ');
      const name = props.name || area || query;
      return {
        id: String(props.osm_id || `photon-${idx}`),
        name,
        address: [name, area].filter(Boolean).join(', '),
        area: area || name,
        lat,
        lng,
        source: 'photon',
      };
    })
    .filter(Boolean);
}

async function freeSearch(query, bias, options) {
  try {
    const photon = await photonSearch(query, bias, options);
    if (photon.length) return photon;
  } catch {
    // Fall through to Nominatim when Photon is unavailable.
  }
  try {
    return await nominatimSearch(query, bias, options);
  } catch {
    return [];
  }
}

async function googleReverse(lat, lng) {
  const key = mapsKey();
  if (!key) return null;
  const url =
    'https://maps.googleapis.com/maps/api/geocode/json?' +
    new URLSearchParams({
      latlng: `${lat},${lng}`,
      key,
    });
  const res = await fetchJson(url);
  const result = res.data?.results?.[0];
  if (!result) return null;
  return {
    id: result.place_id || 'google-reverse',
    name: result.formatted_address,
    address: result.formatted_address,
    lat,
    lng,
    source: 'google',
  };
}

async function nominatimReverse(lat, lng) {
  const url =
    'https://nominatim.openstreetmap.org/reverse?' +
    new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
    });
  const res = await fetchJson(url, { 'User-Agent': USER_AGENT, Accept: 'application/json' });
  if (!res.data?.display_name) return null;
  return {
    id: String(res.data.place_id || 'osm-reverse'),
    name: res.data.name || res.data.display_name,
    address: res.data.display_name,
    lat,
    lng,
    source: 'osm',
  };
}

function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function shortAddress(text) {
  const parts = String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 2) return parts.join(', ');
  return parts.slice(0, 2).join(', ');
}

function allLandmarks(lang, bias = KAVERI) {
  return LANDMARKS.map((landmark) => ({
    id: landmark.id,
    name: landmarkLabel(landmark, lang),
    address: landmarkLabel(landmark, lang),
    lat: landmark.lat,
    lng: landmark.lng,
    source: 'landmark',
    area: 'Kaveripattinam',
    distanceKm: Number(distanceKm(bias.lat, bias.lng, landmark.lat, landmark.lng).toFixed(1)),
  })).sort((a, b) => a.distanceKm - b.distanceKm);
}

function rankPlaces(places, bias, lang) {
  return uniquePlaces(places)
    .map((place) => {
      const dist = distanceKm(bias.lat, bias.lng, place.lat, place.lng);
      const near = nearestLandmark(place.lat, place.lng, lang);
      const named = near.distanceKm <= 0.25 ? { ...place, name: near.name, address: near.address } : place;
      return {
        ...named,
        area: named.area || areaLabel(named) || near.name,
        distanceKm: Number(dist.toFixed(1)),
        outsideLocalArea: dist > LOCAL_AREA_KM,
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

function nearestLandmark(lat, lng, lang) {
  let best = LANDMARKS[0];
  let bestDist = Infinity;
  for (const landmark of LANDMARKS) {
    const dist = distanceKm(lat, lng, landmark.lat, landmark.lng);
    if (dist < bestDist) {
      best = landmark;
      bestDist = dist;
    }
  }
  return {
    id: best.id,
    name: landmarkLabel(best, lang),
    address: landmarkLabel(best, lang),
    lat,
    lng,
    source: 'landmark',
    distanceKm: bestDist,
  };
}

function friendlyPlace(place, lang) {
  const near = nearestLandmark(place.lat, place.lng, lang);
  if (near.distanceKm <= 0.25) {
    return {
      id: near.id,
      name: near.name,
      address: near.address,
      lat: place.lat,
      lng: place.lng,
      source: 'landmark',
    };
  }
  const label = shortAddress(place.name || place.address);
  return {
    ...place,
    name: label || place.name,
    address: label || place.address,
  };
}

async function searchPlaces(query, lang = 'en', options = {}) {
  const q = String(query || '').trim();
  const bias = parseBias(options.lat, options.lng);
  const tripType = String(options.tripType || 'local');
  const localTrip = LOCAL_TRIP_TYPES.has(tripType);
  if (q.length < 2) return allLandmarks(lang, bias);

  const local = searchLandmarks(q, lang);
  let remote = [];
  try {
    remote = mapsKey()
      ? await googleSearch(q, bias, { localOnly: localTrip })
      : await freeSearch(q, bias, { localOnly: localTrip });
  } catch {
    remote = [];
  }

  let ranked = rankPlaces([...local, ...remote], bias, lang);
  if (localTrip) {
    const nearby = ranked.filter((place) => !place.outsideLocalArea);
    if (nearby.length) return nearby.slice(0, 8);
    try {
      const wider = mapsKey()
        ? await googleSearch(q, bias, { localOnly: false })
        : await freeSearch(q, bias, { localOnly: false });
      ranked = rankPlaces([...local, ...wider], bias, lang);
    } catch {
      ranked = rankPlaces(local, bias, lang);
    }
  }
  return ranked.slice(0, 8);
}

function isLocalTripType(tripType) {
  return LOCAL_TRIP_TYPES.has(String(tripType || 'local'));
}

function assertLocalAreaTrip(tripType, distanceKm) {
  if (!isLocalTripType(tripType)) return;
  if (Number(distanceKm) > LOCAL_AREA_KM) {
    const err = new Error(`Local rides stay within ${LOCAL_AREA_KM} km of the pickup area. Switch to Outstation for this drop.`);
    err.status = 400;
    throw err;
  }
}

async function reversePlace(lat, lng, lang = 'en') {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Enter a valid map location');
  }
  try {
    const google = await googleReverse(latitude, longitude);
    if (google) return friendlyPlace(google, lang);
  } catch {
    // Fall through to the free reverse lookup.
  }
  try {
    const osm = await nominatimReverse(latitude, longitude);
    if (osm) return friendlyPlace(osm, lang);
  } catch {
    // Fall through to the nearest known landmark.
  }
  const near = nearestLandmark(latitude, longitude, lang);
  return {
    id: near.id,
    name: near.name,
    address: near.address,
    lat: near.lat,
    lng: near.lng,
    source: near.source,
  };
}

function mapsConfig() {
  const apiKey = mapsKey();
  return {
    googleMaps: Boolean(apiKey),
    apiKey: apiKey || null,
    center: KAVERI,
  };
}

module.exports = {
  searchPlaces,
  reversePlace,
  mapsConfig,
  searchLandmarks,
  isLocalTripType,
  assertLocalAreaTrip,
  LOCAL_AREA_KM,
};
