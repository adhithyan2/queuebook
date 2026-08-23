import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { smartArrivalAPI, mapsAPI } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import GoogleMap from '../maps/GoogleMap';
import {
  HiOutlineClock, HiOutlineUsers, HiOutlineLocationMarker, HiOutlineArrowRight,
  HiOutlineCheckCircle, HiOutlineExclamationCircle, HiOutlineSparkles,
} from 'react-icons/hi';
import { HiOutlineArrowPath } from 'react-icons/hi2';

function formatTime(iso) {
  if (!iso) return '--:--';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDistance(meters) {
  if (meters === null || meters === undefined) return null;
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatCountdown(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds <= 0) return null;
  const m = Math.floor(totalSeconds / 60);
  const s = Math.round(totalSeconds % 60);
  return { m, s };
}

export default function SmartArrivalWidget() {
  const socket = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [routeData, setRouteData] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const leaveByRef = useRef(null);
  const routeCacheRef = useRef({});

  const fetchRecommendation = useCallback(() => {
    const params = {};
    if (userLocation) {
      params.lat = userLocation.lat;
      params.lng = userLocation.lng;
    }
    smartArrivalAPI.getRecommendation(params)
      .then(res => {
        setData(res.data);
        if (res.data?.active && res.data.leaveInMinutes !== null) {
          leaveByRef.current = Date.now() + res.data.leaveInMinutes * 60000;
        } else {
          leaveByRef.current = null;
        }
        setCountdown(formatCountdown(res.data?.active ? res.data.leaveInMinutes : null));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userLocation]);

  const fetchRoute = useCallback(async (originLat, originLng, destLat, destLng) => {
    const cacheKey = `${originLat.toFixed(4)},${originLng.toFixed(4)},${destLat.toFixed(4)},${destLng.toFixed(4)}`;
    if (routeCacheRef.current[cacheKey]) {
      setRouteData(routeCacheRef.current[cacheKey]);
      return;
    }

    setRouteLoading(true);
    setRouteError(false);
    try {
      const res = await mapsAPI.getRoute({
        originLat, originLng, destLat, destLng,
      });
      const result = res.data;
      routeCacheRef.current[cacheKey] = result;
      setRouteData(result);
    } catch (err) {
      console.error('Route fetch failed:', err);
      setRouteError(true);
      setRouteData(null);
    } finally {
      setRouteLoading(false);
    }
  }, []);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }, []);

  useEffect(() => {
    fetchRecommendation();
    const interval = setInterval(fetchRecommendation, 30000);
    return () => clearInterval(interval);
  }, [fetchRecommendation]);

  useEffect(() => {
    if (!socket || !data?.active) return;
    const handleRefresh = () => fetchRecommendation();
    socket.on('queue-refresh', handleRefresh);
    return () => socket.off('queue-refresh', handleRefresh);
  }, [socket, data?.active, fetchRecommendation]);

  useEffect(() => {
    if (!data?.active || data.leaveInMinutes === null || !leaveByRef.current) return;
    const tick = () => {
      const remaining = (leaveByRef.current - Date.now()) / 1000;
      setCountdown(formatCountdown(remaining));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [data?.active, data?.leaveInMinutes]);

  useEffect(() => {
    if (!data?.active || !data.hasBusinessLocation || !data.businessLocation) {
      setRouteData(null);
      return;
    }
    if (userLocation && userLocation.lat && userLocation.lng) {
      fetchRoute(userLocation.lat, userLocation.lng, data.businessLocation.lat, data.businessLocation.lng);
    } else {
      setRouteData(null);
    }
  }, [data?.active, data?.businessLocation, data?.hasBusinessLocation, userLocation, fetchRoute]);

  if (loading) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <HiOutlineSparkles className="w-5 h-5 text-primary animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Smart Arrival Assistant</h3>
            <p className="text-xs text-zinc-400">Analyzing queue status...</p>
          </div>
        </div>
        <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div className="h-full w-1/3 bg-indigo-200 rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data?.active) return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gradient-to-br from-zinc-50 to-primary/5 dark:from-zinc-900 dark:to-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6"
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-xl bg-white dark:bg-zinc-800 flex items-center justify-center">
          <HiOutlineSparkles className="w-5 h-5 text-primary/60" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Smart Arrival Assistant</h3>
          <p className="text-xs text-zinc-400">Join a queue to get smart departure recommendations</p>
        </div>
      </div>
      <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-5 text-center">
        <HiOutlineClock className="w-8 h-8 text-zinc-300 dark:text-zinc-500 mx-auto mb-2" />
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No active queue. Book an appointment to enable smart arrival.</p>
      </div>
    </motion.div>
  );

  const hasLocation = data.hasLocation;
  const hasBizLocation = data.hasBusinessLocation;
  const googleTravelTime = routeData?.travelTimeMin ?? data.travelTimeMin;
  const googleDistance = routeData?.distanceMeters ?? data.distanceMeters;
  const polyline = routeData?.polyline || null;

  const statusConfig = {
    leave_now: {
      bg: 'from-rose-50 to-red-50',
      border: 'border-rose-200',
      icon: HiOutlineExclamationCircle,
      iconColor: 'text-red-500',
      badge: 'bg-red-100 text-red-700',
      badgeText: 'Go Now!',
      progressColor: 'bg-red-500',
      message: data.message,
    },
    hurry: {
      bg: 'from-amber-50 to-orange-50',
      border: 'border-amber-200',
      icon: HiOutlineExclamationCircle,
      iconColor: 'text-amber-500',
      badge: 'bg-amber-100 text-amber-700',
      badgeText: 'Leave Soon',
      progressColor: 'bg-amber-500',
      message: data.message,
    },
    relax: {
      bg: 'from-emerald-50 to-green-50',
      border: 'border-emerald-200',
      icon: HiOutlineCheckCircle,
      iconColor: 'text-emerald-500',
      badge: 'bg-emerald-100 text-emerald-700',
      badgeText: 'You have time',
      progressColor: 'bg-emerald-500',
      message: data.message,
    },
  };

  const status = statusConfig[data.recommendation] || statusConfig.relax;
  const StatusIcon = status.icon;

  const leaveProgress = data.leaveInMinutes !== null
    ? Math.min(100, Math.max(0, ((data.estimatedWaitTime - data.leaveInMinutes) / Math.max(data.estimatedWaitTime, 1)) * 100))
    : 0;

  const destLabel = data.businessLocation
    ? `${data.businessLocation.lat},${data.businessLocation.lng}`
    : encodeURIComponent(data.businessName + ' ' + (data.businessAddress || ''));
  const navUrl = hasLocation && hasBizLocation
    ? `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${destLabel}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${destLabel}`;

  const mapCenter = hasBizLocation
    ? { lat: data.businessLocation.lat, lng: data.businessLocation.lng }
    : null;

  const mapMarkers = [];
  if (hasBizLocation) {
    mapMarkers.push({
      position: { lat: data.businessLocation.lat, lng: data.businessLocation.lng },
      title: data.businessName,
      infoWindow: `<div style="font-size:13px"><b>${data.businessName}</b><br/>${data.businessAddress || ''}</div>`,
    });
  }
  if (hasLocation && userLocation) {
    mapMarkers.push({
      position: { lat: userLocation.lat, lng: userLocation.lng },
      title: 'Your location',
      icon: { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="8" fill="#3B82F6" stroke="white" stroke-width="3"/></svg>') },
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-gradient-to-br ${status.bg} dark:from-zinc-900 dark:to-zinc-900 rounded-2xl border ${status.border} dark:border-zinc-800 p-6`}
    >
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white/80 dark:bg-zinc-800 flex items-center justify-center">
            <HiOutlineSparkles className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Smart Arrival Assistant</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{data.businessName}</p>
          </div>
        </div>
        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${status.badge}`}>
          {status.badgeText}
        </span>
      </div>

      {mapCenter && (
        <div className="mb-6 rounded-xl overflow-hidden">
          <GoogleMap
            center={mapCenter}
            markers={mapMarkers}
            polyline={polyline}
            height="180px"
            zoom={13}
          />
          {routeLoading && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/60 dark:bg-zinc-800/60 text-[11px] text-zinc-400">
              <HiOutlineArrowPath className="w-3 h-3 animate-spin" />
              Calculating route...
            </div>
          )}
          {googleDistance !== null && googleDistance !== undefined && (
            <div className="flex items-center justify-between px-3 py-1.5 bg-white/60 dark:bg-zinc-800/60 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>{formatDistance(googleDistance)} via {routeData?.source === 'google_routes' ? 'Google Routes' : 'estimated'}</span>
              {googleTravelTime !== null && <span>~{googleTravelTime} min drive</span>}
            </div>
          )}
        </div>
      )}

      {!mapCenter && hasLocation && (
        <div className="mb-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 rounded-xl p-3">
          <div className="flex items-center gap-2">
            <HiOutlineLocationMarker className="w-4 h-4 text-amber-500 flex-shrink-0" />
            <p className="text-xs text-amber-600 dark:text-amber-400">Business hasn't set its location on the map yet.</p>
          </div>
        </div>
      )}

      {!hasLocation && hasBizLocation && (
        <div className="mb-4 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 rounded-xl p-3">
          <div className="flex items-center gap-2">
            <HiOutlineLocationMarker className="w-4 h-4 text-blue-500 flex-shrink-0" />
            <p className="text-xs text-blue-600 dark:text-blue-400">Enable location for live travel time and route.</p>
          </div>
        </div>
      )}

      {routeError && (
        <div className="mb-4 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-xl p-3">
          <div className="flex items-center gap-2">
            <HiOutlineExclamationCircle className="w-4 h-4 text-zinc-400 flex-shrink-0" />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Travel time unavailable — route calculation failed. Check your connection.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-3.5 text-center">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">Queue No.</p>
          <p className="text-xl font-bold text-primary">Q{String(data.queueNumber).padStart(3, '0')}</p>
        </div>
        <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-3.5 text-center">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">People Ahead</p>
          <p className="text-xl font-bold text-amber-600">{data.peopleAhead}</p>
        </div>
        <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-3.5 text-center">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">Wait Time</p>
          <p className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{data.estimatedWaitTime}m</p>
        </div>
        <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-3.5 text-center">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">Travel Time</p>
          <p className="text-xl font-bold text-blue-600">
            {googleTravelTime !== null ? `${googleTravelTime}m` : routeError ? '—' : hasLocation ? '...' : '—'}
          </p>
        </div>
      </div>

      {data.leaveInMinutes !== null && (
        <div className="bg-white/60 dark:bg-zinc-800/60 backdrop-blur-sm rounded-xl p-5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">Departure Countdown</span>
            <StatusIcon className={`w-5 h-5 ${status.iconColor}`} />
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={data.recommendation}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="text-center mb-4"
            >
              {data.recommendation === 'leave_now' || (leaveByRef.current && !countdown) ? (
                <p className="text-3xl font-extrabold text-red-600 animate-pulse">GO NOW!</p>
              ) : (
                <p className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
                  {countdown ? `${countdown.m}:${String(countdown.s).padStart(2, '0')}` : `${data.leaveInMinutes}m`}
                </p>
              )}
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {data.recommendation === 'leave_now' ? 'Leave immediately' : 'until you should leave'}
              </p>
            </motion.div>
          </AnimatePresence>
          <div className="h-2 bg-zinc-200 dark:bg-zinc-600 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${leaveProgress}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className={`h-full ${status.progressColor} rounded-full`}
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4">
          {data.estimatedLeaveTime && (
            <div className="flex items-center gap-2">
              <HiOutlineClock className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
              <span className="text-xs text-zinc-600 dark:text-zinc-300">Leave by <span className="font-semibold">{formatTime(data.estimatedLeaveTime)}</span></span>
            </div>
          )}
          {data.estimatedServiceTime && (
            <div className="flex items-center gap-2">
              <HiOutlineUsers className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
              <span className="text-xs text-zinc-600 dark:text-zinc-300">Service ~<span className="font-semibold">{formatTime(data.estimatedServiceTime)}</span></span>
            </div>
          )}
        </div>
      </div>

      <a
        href={navUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 w-full py-3 bg-primary hover:bg-primary-dark text-white text-sm font-semibold rounded-xl transition-colors"
      >
        <HiOutlineLocationMarker className="w-4 h-4" />
        {data.recommendation === 'leave_now' ? 'Navigate Now' : 'Open in Google Maps'}
        <HiOutlineArrowRight className="w-4 h-4" />
      </a>
    </motion.div>
  );
}
