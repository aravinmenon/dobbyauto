import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export default function BookingMap({ pickup, drop, driverLocation, onMapClick, height = 220 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: false }).setView([12.4231, 78.2169], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OSM',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      onMapClick?.(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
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
  }, [pickup, drop, driverLocation]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%', borderRadius: 16, border: '1px solid #e5e7eb', overflow: 'hidden' }}
    />
  );
}
