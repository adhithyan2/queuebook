import { useEffect, useRef, useState, useCallback } from 'react';
import { Loader } from '@googlemaps/js-api-loader';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

let googleInstance = null;
let loaderPromise = null;

function getLoader() {
  if (!loaderPromise && GOOGLE_MAPS_API_KEY) {
    loaderPromise = new Loader({
      apiKey: GOOGLE_MAPS_API_KEY,
      version: 'weekly',
      libraries: ['geometry'],
    }).load().then((g) => {
      googleInstance = g;
      return g;
    }).catch((err) => {
      console.error('Google Maps failed to load:', err);
      loaderPromise = null;
      throw err;
    });
  }
  return loaderPromise;
}

function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export default function GoogleMap({
  center,
  markers = [],
  polyline = null,
  height = '300px',
  className = '',
  onMarkerClick = null,
  disableDefaultUI = false,
  zoom = 13,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const polylineRef = useRef(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);

  const initMap = useCallback(async () => {
    if (!GOOGLE_MAPS_API_KEY) {
      setLoadError(true);
      setLoading(false);
      return;
    }
    try {
      const g = await getLoader();
      if (!containerRef.current || mapRef.current) return;

      const map = new g.maps.Map(containerRef.current, {
        center: center || { lat: 20.5937, lng: 78.9629 },
        zoom,
        disableDefaultUI,
        zoomControl: true,
        streetViewControl: false,
        fullscreenControl: false,
        mapTypeControl: false,
        styles: [
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
        ],
      });
      mapRef.current = map;
      setLoading(false);
    } catch (err) {
      console.error('Failed to initialize Google Map:', err);
      setLoadError(true);
      setLoading(false);
    }
  }, [center, zoom, disableDefaultUI]);

  useEffect(() => {
    initMap();
    return () => {
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const g = googleInstance;
    if (!map || !g) return;

    if (center) {
      map.panTo(center);
    }
  }, [center]);

  useEffect(() => {
    const map = mapRef.current;
    const g = googleInstance;
    if (!map || !g) return;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    markers.forEach((m) => {
      const marker = new g.maps.Marker({
        position: m.position,
        map,
        title: m.title || '',
        icon: m.icon || undefined,
        label: m.label || undefined,
      });
      if (m.infoWindow) {
        const infoWindow = new g.maps.InfoWindow({ content: m.infoWindow });
        marker.addListener('click', () => infoWindow.open(map, marker));
      }
      if (onMarkerClick) {
        marker.addListener('click', () => onMarkerClick(m));
      }
      markersRef.current.push(marker);
    });

    if (markers.length === 1 && markers[0].position) {
      map.panTo(markers[0].position);
    } else if (markers.length > 1) {
      const bounds = new g.maps.LatLngBounds();
      markers.forEach((m) => bounds.extend(m.position));
      map.fitBounds(bounds, 40);
    }
  }, [markers, onMarkerClick]);

  useEffect(() => {
    const map = mapRef.current;
    const g = googleInstance;
    if (!map || !g) return;

    polylineRef.current?.setMap(null);
    polylineRef.current = null;

    if (polyline) {
      const path = typeof polyline === 'string' ? decodePolyline(polyline) : polyline;
      if (path.length > 0) {
        const line = new g.maps.Polyline({
          path,
          geodesic: true,
          strokeColor: '#6D5EF7',
          strokeOpacity: 0.9,
          strokeWeight: 4,
          map,
        });
        polylineRef.current = line;

        const bounds = new g.maps.LatLngBounds();
        path.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 40);
      }
    }
  }, [polyline]);

  if (loadError) {
    return (
      <div
        className={`flex items-center justify-center bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-xl ${className}`}
        style={{ height }}
      >
        <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center px-4">
          Map unavailable — Google Maps API key not configured
        </p>
      </div>
    );
  }

  return (
    <div className={`relative rounded-xl overflow-hidden ${className}`} style={{ height }}>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-50 dark:bg-zinc-800/50 z-10">
          <div className="w-5 h-5 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
}

export { getLoader, decodePolyline };
