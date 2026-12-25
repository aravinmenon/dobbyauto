import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api';

export default function LocationSearch({
  label,
  value,
  placeholder,
  lang,
  active,
  lat,
  lng,
  tripType,
  onFocusField,
  onChangeText,
  onSelect,
}) {
  const [query, setQuery] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [places, setPlaces] = useState([]);
  const boxRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    if (!open) return undefined;
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: query,
          lang,
          tripType: tripType || 'local',
        });
        if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
          params.set('lat', String(lat));
          params.set('lng', String(lng));
        }
        const res = await apiRequest(`/places/search?${params.toString()}`);
        setPlaces(res.places || []);
      } catch {
        setPlaces([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [query, open, lang, lat, lng, tripType]);

  useEffect(() => {
    function onDocClick(event) {
      if (!boxRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div ref={boxRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 10, color: '#6b7280', fontWeight: 700 }}>{label}</div>
      <input
        className="tn-input"
        style={{
          padding: '8px 10px',
          marginTop: 2,
          borderColor: active ? '#f59e0b' : undefined,
          background: active ? '#fffbeb' : undefined,
        }}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          onFocusField?.();
          setOpen(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setOpen(true);
          onChangeText?.(next);
        }}
      />
      {open && (
        <div className="tn-suggest">
          {loading && <div className="tn-suggest-item muted">Searching nearby places...</div>}
          {!loading && places.length === 0 && (
            <div className="tn-suggest-item muted">
              {query.trim().length >= 2 ? 'No place found in this area — try another name or Set on map' : 'Nearby Kaveripattinam places'}
            </div>
          )}
          {places.map((place) => (
            <button
              key={`${place.id}-${place.lat}-${place.lng}`}
              type="button"
              className="tn-suggest-item"
              onClick={() => {
                setQuery(place.address || place.name);
                setOpen(false);
                onSelect?.(place);
              }}
            >
              <b>{place.name}</b>
              <span>
                {[place.area, place.distanceKm != null ? `${place.distanceKm} km` : null, place.outsideLocalArea ? 'Outside local area' : null]
                  .filter(Boolean)
                  .join(' • ')}
              </span>
              {place.address && place.address !== place.name ? <span>{place.address}</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
