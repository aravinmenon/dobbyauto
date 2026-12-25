const express = require('express');
const { searchPlaces, reversePlace, mapsConfig } = require('../services/placesService');

const router = express.Router();

router.get('/config', (_req, res) => {
  res.json(mapsConfig());
});

router.get('/search', async (req, res, next) => {
  try {
    const places = await searchPlaces(req.query.q, req.query.lang, {
      lat: req.query.lat,
      lng: req.query.lng,
      tripType: req.query.tripType,
    });
    return res.json({ places });
  } catch (err) {
    return next(err);
  }
});

router.get('/reverse', async (req, res, next) => {
  try {
    const place = await reversePlace(req.query.lat, req.query.lng, req.query.lang);
    return res.json({ place });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
