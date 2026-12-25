import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { apiRequest } from '../api';

function loadGoogleMaps(apiKey) {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__tnRideMapsPromise) return window.__tnRideMapsPromise;
  window.__tnRideMapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
  return window.__tnRideMapsPromise;
}

function googleEmbedUrl(pickup, drop) {
  if (pickup && drop) {
    return `https://maps.google.com/maps?saddr=${pickup.lat},${pickup.lng}&daddr=${drop.lat},${drop.lng}&hl=en&z=14&output=embed`;
  }
  const point = pickup || drop;
  if (!point) return 'https://maps.google.com/maps?q=12.4231,78.2169&z=14&output=embed';
  return `https://maps.google.com/maps?q=${point.lat},${point.lng}&z=15&output=embed`;
}

export default function BookingMap({ pickup, drop, driverLocation, onMapClick, height = 220 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const googleMapRef = useRef(null);
  const googleMarkersRef = useRef([]);
  const [mode, setMode] = useState('loading');
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const interactive = Boolean(onMapClick) || Boolean(driverLocation);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/places/config')
      .then(async (config) => {
        if (cancelled) return;
        if (config.googleMaps && config.apiKey) {
          try {
            await loadGoogleMaps(config.apiKey);
            if (!cancelled) setMode('google');
            return;
          } catch {
            // Use the Google Maps embed when the JavaScript map cannot load.
          }
        }
        if (!cancelled) setMode(interactive ? 'picker' : 'embed');
      })
      .catch(() => {
        if (!cancelled) setMode(interactive ? 'picker' : 'embed');
      });
    return () => {
      cancelled = true;
    };
  }, [interactive]);

  useEffect(() => {
    if (mode !== 'picker' || !containerRef.current || mapRef.current) return undefined;
    const map = L.map(containerRef.current, { zoomControl: false }).setView([12.4231, 78.2169], 14);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      onMapClickRef.current?.(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'google' || !containerRef.current || googleMapRef.current || !window.google?.maps) return undefined;
    const map = new window.google.maps.Map(containerRef.current, {
      center: { lat: 12.4231, lng: 78.2169 },
      zoom: 14,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
    });
    map.addListener('click', (event) => {
      onMapClickRef.current?.(event.latLng.lat(), event.latLng.lng());
    });
    googleMapRef.current = map;
    return undefined;
  }, [mode]);

  useEffect(() => {
    if (mode !== 'picker') return;
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    if (pickup) {
      L.circleMarker([pickup.lat, pickup.lng], {
        radius: 8,
        color: '#166534',
        fillColor: '#22c55e',
        fillOpacity: 1,
        weight: 3,
      }).addTo(group);
    }
    if (drop) {
      L.circleMarker([drop.lat, drop.lng], {
        radius: 8,
        color: '#b91c1c',
        fillColor: '#ef4444',
        fillOpacity: 1,
        weight: 3,
      }).addTo(group);
    }
    if (pickup && drop) {
      L.polyline(
        [
          [pickup.lat, pickup.lng],
          [drop.lat, drop.lng],
        ],
        { color: '#f59e0b', weight: 4, dashArray: '8 6' }
      ).addTo(group);
    }
    if (driverLocation) {
      L.circleMarker([driverLocation.lat, driverLocation.lng], {
        radius: 10,
        color: '#111827',
        fillColor: '#facc15',
        fillOpacity: 1,
        weight: 3,
      }).addTo(group);
    }

    const points = [];
    if (pickup) points.push([pickup.lat, pickup.lng]);
    if (drop) points.push([drop.lat, drop.lng]);
    if (driverLocation) points.push([driverLocation.lat, driverLocation.lng]);
    if (points.length && mapRef.current) {
      mapRef.current.fitBounds(points, { padding: [28, 28], maxZoom: 16 });
    }
  }, [mode, pickup, drop, driverLocation]);

  useEffect(() => {
    const map = googleMapRef.current;
    if (mode !== 'google' || !map || !window.google?.maps) return;
    googleMarkersRef.current.forEach((marker) => marker.setMap(null));
    googleMarkersRef.current = [];
    const bounds = new window.google.maps.LatLngBounds();

    const addMarker = (point, color, title) => {
      if (!point) return;
      const marker = new window.google.maps.Marker({
        map,
        position: { lat: point.lat, lng: point.lng },
        title,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: '#111827',
          strokeWeight: 2,
        },
      });
      googleMarkersRef.current.push(marker);
      bounds.extend(marker.getPosition());
    };

    addMarker(pickup, '#22c55e', 'Pickup');
    addMarker(drop, '#ef4444', 'Drop');
    addMarker(driverLocation, '#facc15', 'Driver');
    if (!bounds.isEmpty()) map.fitBounds(bounds, 36);
  }, [mode, pickup, drop, driverLocation]);

  if (mode === 'embed') {
    return (
      <iframe
        title="Google Map"
        src={googleEmbedUrl(pickup, drop)}
        style={{ height, width: '100%', border: '1px solid #e5e7eb', borderRadius: 16 }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%', borderRadius: 16, border: '1px solid #e5e7eb', overflow: 'hidden', background: '#f3f4f6' }}
    />
  );
}
