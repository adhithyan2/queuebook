const Queue = require('../models/Queue');
const Business = require('../models/Business');
const { getTodayRange } = require('../utils/helpers');
const { estimateWaitMinutes } = require('../services/etaService');

function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getGoogleTravelTime(originLat, originLng, destLat, destLng) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return null;

  try {
    const body = {
      origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
      destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
      travelMode: 'DRIVE',
      departureTime: new Date().toISOString(),
      computeAlternativeRoutes: false,
      languageCode: 'en-US',
      units: 'METRIC',
    };

    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) return null;

    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) return null;

    if (route.duration) {
      const durationSec = parseInt(route.duration.replace('s', ''), 10);
      return Math.ceil(durationSec / 60);
    }
  } catch (err) {
    console.error('Google Routes API travel time failed:', err.message);
  }
  return null;
}

function estimateTravelTime(distanceKm) {
  const avgSpeedKmh = 30;
  return Math.max(5, Math.ceil((distanceKm / avgSpeedKmh) * 60));
}

exports.getRecommendation = async (req, res, next) => {
  try {
    const { lat, lng } = req.query;
    const { start, end } = getTodayRange();

    const activeQueue = await Queue.findOne({
      user: req.user._id,
      queueDate: { $gte: start, $lte: end },
      status: { $in: ['waiting', 'called'] },
    })
      .populate('business', 'name category address location avgServiceTime staff')
      .sort({ tokenNumber: 1 });

    if (!activeQueue) {
      return res.json({ active: false });
    }

    const business = activeQueue.business;
    const peopleAhead = await Queue.countDocuments({
      business: business._id,
      queueDate: { $gte: start, $lte: end },
      tokenNumber: { $lt: activeQueue.tokenNumber },
      status: { $in: ['waiting', 'called'] },
    });

    const currentToken = await Queue.findOne({
      business: business._id,
      queueDate: { $gte: start, $lte: end },
      status: 'called',
    }).sort({ calledAt: -1 });

    const estimatedWaitTime = estimateWaitMinutes(peopleAhead, business);

    let travelTimeMin = null;
    let distanceMeters = null;
    const busLat = business.location?.coordinates?.[1];
    const busLng = business.location?.coordinates?.[0];
    const hasBusinessLocation = !!(
      busLat !== undefined && busLng !== undefined && (busLat !== 0 || busLng !== 0)
    );

    if (lat && lng && hasBusinessLocation) {
      const distanceKm = haversineDistance(parseFloat(lat), parseFloat(lng), busLat, busLng);
      distanceMeters = Math.round(distanceKm * 1000);

      const googleResult = await getGoogleTravelTime(
        parseFloat(lat), parseFloat(lng), busLat, busLng
      );

      if (googleResult !== null) {
        travelTimeMin = googleResult;
      } else {
        travelTimeMin = estimateTravelTime(distanceKm);
      }
    } else {
      travelTimeMin = null;
      distanceMeters = null;
    }

    const now = new Date();
    const leaveInMinutes = travelTimeMin !== null && estimatedWaitTime !== null
      ? Math.max(0, estimatedWaitTime - travelTimeMin)
      : null;

    let recommendation = 'relax';
    let message = 'Live queue update — your token is active. We will notify you when your turn is near.';
    if (leaveInMinutes !== null) {
      if (leaveInMinutes <= 0) {
        recommendation = 'leave_now';
        message = 'Leave now. Based on your current location and live queue status, you will reach on time.';
      } else if (leaveInMinutes <= 3) {
        recommendation = 'hurry';
        message = 'Get ready! You should leave very soon to avoid missing your turn.';
      } else {
        recommendation = 'relax';
        message = `Relax! You still have approximately ${leaveInMinutes} minutes before you need to leave.`;
      }
    }

    const estimatedLeaveTime = leaveInMinutes !== null
      ? new Date(now.getTime() + leaveInMinutes * 60000)
      : null;

    const estimatedServiceTime = leaveInMinutes !== null
      ? new Date(now.getTime() + (leaveInMinutes + travelTimeMin) * 60000)
      : null;

    res.json({
      active: true,
      queueNumber: activeQueue.tokenNumber,
      status: activeQueue.status,
      businessName: business.name,
      businessAddress: business.address,
      peopleAhead,
      currentToken: currentToken?.tokenNumber || null,
      estimatedWaitTime,
      travelTimeMin,
      distanceMeters,
      leaveInMinutes,
      recommendation,
      message,
      estimatedLeaveTime: estimatedLeaveTime?.toISOString(),
      estimatedServiceTime: estimatedServiceTime?.toISOString(),
      avgServiceTime: Number(business.avgServiceTime) > 0 ? business.avgServiceTime : null,
      hasLocation: !!(lat && lng && hasBusinessLocation),
      hasBusinessLocation,
      businessLocation: hasBusinessLocation ? { lat: busLat, lng: busLng } : null,
      hasGoogleMaps: !!process.env.GOOGLE_MAPS_API_KEY,
    });
  } catch (error) {
    next(error);
  }
};
