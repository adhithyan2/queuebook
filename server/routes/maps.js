const express = require('express');
const { protect } = require('../middleware/auth');

const router = express.Router();

const ROUTES_API_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

async function computeRoute(originLat, originLng, destLat, destLng) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    throw new Error('GOOGLE_MAPS_API_KEY not configured on server');
  }

  const body = {
    origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
    destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
    travelMode: 'DRIVE',
    departureTime: new Date().toISOString(),
    computeAlternativeRoutes: false,
    routePreferences: { departureTime: {} },
    languageCode: 'en-US',
    units: 'METRIC',
  };

  const res = await fetch(ROUTES_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.staticDuration,routes.polyline.encodedPolyline',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Routes API ${res.status}: ${errBody}`);
  }

  return res.json();
}

router.get('/route', protect, async (req, res) => {
  try {
    const { originLat, originLng, destLat, destLng } = req.query;

    const oLat = parseFloat(originLat);
    const oLng = parseFloat(originLng);
    const dLat = parseFloat(destLat);
    const dLng = parseFloat(destLng);

    if ([oLat, oLng, dLat, dLng].some(Number.isNaN)) {
      return res.status(400).json({ message: 'Invalid coordinates' });
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        message: 'Google Maps API not configured',
        travelTimeMin: null,
        distanceMeters: null,
        polyline: null,
      });
    }

    const data = await computeRoute(oLat, oLng, dLat, dLng);

    const route = data.routes?.[0];
    if (!route) {
      return res.json({
        travelTimeMin: null,
        distanceMeters: null,
        polyline: null,
        source: 'none',
      });
    }

    const durationSec = route.duration ? parseInt(route.duration.replace('s', ''), 10) : null;
    const staticDurationSec = route.staticDuration ? parseInt(route.staticDuration.replace('s', ''), 10) : null;
    const travelTimeMin = durationSec !== null ? Math.ceil(durationSec / 60) : null;

    res.json({
      travelTimeMin,
      distanceMeters: route.distanceMeters || null,
      durationSec,
      staticDurationSec,
      polyline: route.polyline?.encodedPolyline || null,
      source: 'google_routes',
    });
  } catch (error) {
    console.error('Routes API error:', error.message);
    res.status(502).json({
      message: 'Failed to calculate route',
      travelTimeMin: null,
      distanceMeters: null,
      polyline: null,
      error: error.message,
    });
  }
});

module.exports = router;
