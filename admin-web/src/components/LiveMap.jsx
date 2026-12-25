import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

const KAVERIPATTINAM_CENTER = [12.4231, 78.2169];

export default function LiveMap({ trips = [], driverLocations = {}, sosAlerts = [] }) {
  const mapRef = useRef(null);
  const instanceRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current || instanceRef.current) return;
    const map = L.map(mapRef.current).setView(KAVERIPATTINAM_CENTER, 14);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    instanceRef.current = map;

    return () => {
      map.remove();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    // Active trips pickup & drop markers
    trips.forEach((t) => {
      L.circleMarker([t.pickup_lat, t.pickup_lng], {
        radius: 7,
        color: '#16a34a',
        fillColor: '#22c55e',
        fillOpacity: 0.9,
      })
        .bindPopup(`<b>Pickup:</b> ${t.pickup_address}<br/>Status: ${t.status}<br/>Fare: ₹${t.estimated_fare}`)
        .addTo(group);

      L.circleMarker([t.drop_lat, t.drop_lng], {
        radius: 7,
        color: '#2563eb',
        fillColor: '#3b82f6',
        fillOpacity: 0.9,
      })
        .bindPopup(`<b>Drop:</b> ${t.drop_address}`)
        .addTo(group);
    });

    // Live driver dots
    Object.entries(driverLocations).forEach(([driverId, loc]) => {
      L.circleMarker([loc.lat, loc.lng], {
        radius: 8,
        color: '#0f172a',
        fillColor: '#f59e0b',
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`<b>Auto Driver</b><br/>ID: ${driverId.slice(0, 8)}`)
        .addTo(group);
    });

    // Active SOS alerts
    sosAlerts
      .filter((s) => s.status === 'active')
      .forEach((s) => {
        L.circleMarker([s.lat, s.lng], {
          radius: 12,
          color: '#991b1b',
          fillColor: '#ef4444',
          fillOpacity: 0.9,
          weight: 3,
        })
          .bindPopup(`<b>SOS ALERT!</b><br/>${s.name} (${s.phone})`)
          .addTo(group);
      });
  }, [trips, driverLocations, sosAlerts]);

  return (
    <div
      ref={mapRef}
      style={{ height: 340, width: '100%', borderRadius: 10, border: '1px solid #e2e8f0' }}
    />
  );
}
