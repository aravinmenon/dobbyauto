import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import L from 'leaflet';
import { apiRequest, SOCKET_URL, apkDownloadUrl } from './api';

function LiveMap({ trip, driverLocation }) {
  const ref = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, { zoomControl: false }).setView([12.4231, 78.2169], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    if (!group || !trip) return;
    group.clearLayers();
    const pickup = [Number(trip.pickup_lat), Number(trip.pickup_lng)];
    const drop = [Number(trip.drop_lat), Number(trip.drop_lng)];
    L.circleMarker(pickup, { radius: 8, color: '#166534', fillColor: '#22c55e', fillOpacity: 1 }).addTo(group);
    L.circleMarker(drop, { radius: 8, color: '#b91c1c', fillColor: '#ef4444', fillOpacity: 1 }).addTo(group);
    L.polyline([pickup, drop], { color: '#f59e0b', weight: 4, dashArray: '8 6' }).addTo(group);
    const points = [pickup, drop];
    if (driverLocation) {
      const here = [driverLocation.lat, driverLocation.lng];
      L.circleMarker(here, { radius: 10, color: '#111827', fillColor: '#facc15', fillOpacity: 1 }).addTo(group);
      points.push(here);
    }
    mapRef.current?.fitBounds(points, { padding: [24, 24], maxZoom: 16 });
  }, [trip, driverLocation]);

  return <div ref={ref} style={{ height: 220, borderRadius: 16, overflow: 'hidden', border: '1px solid #e5e7eb' }} />;
}

export default function App() {
  const [phone, setPhone] = useState('9111111111');
  const [otp, setOtp] = useState('1234');
  const [token, setToken] = useState(() => localStorage.getItem('dobby_drv_token') || '');
  const [driver, setDriver] = useState(null);
  const [openTrips, setOpenTrips] = useState([]);
  const [incoming, setIncoming] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [rideOtp, setRideOtp] = useState('');
  const [driverLocation, setDriverLocation] = useState({ lat: 12.4231, lng: 78.2169 });
  const [distanceKm, setDistanceKm] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [profile, active, open] = await Promise.all([
        apiRequest('/driver/profile', { token }),
        apiRequest('/trips/active', { token }),
        apiRequest('/driver/trips/open', { token }),
      ]);
      setDriver(profile.driver);
      setActiveTrip(active.trip);
      setOpenTrips(open.trips || []);
      if (!incoming && open.trips?.[0] && !active.trip) setIncoming(open.trips[0]);
      if (active.trip?.id) {
        const track = await apiRequest(`/trips/${active.trip.id}/track`, { token });
        if (track.driverLocation) setDriverLocation(track.driverLocation);
        setDistanceKm(track.distanceKm);
      }
    } catch (err) {
      if (String(err.message).toLowerCase().includes('token')) {
        localStorage.removeItem('dobby_drv_token');
        setToken('');
      }
    }
  }, [token, incoming]);

  useEffect(() => {
    if (!token) return undefined;
    refresh();
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('trip:new_request', (payload) => {
      setIncoming({
        id: payload.tripId,
        pickup_address: payload.pickupAddress,
        drop_address: payload.dropAddress,
        pickup_lat: payload.pickupLat,
        pickup_lng: payload.pickupLng,
        estimated_fare: payload.estimatedFare,
        estimated_km: payload.estimatedKm,
        payment_method: payload.paymentMethod,
        pickup_note: payload.pickupNote,
        rider_name: payload.riderName,
        rider_phone: payload.riderPhone,
        passenger_count: payload.passengerCount,
        goods_details: payload.goodsDetails,
        scheduled_at: payload.scheduledAt,
      });
      setNote('New booking alert received');
    });
    socket.on('trip:driver_location', (loc) => {
      setDriverLocation({ lat: Number(loc.lat), lng: Number(loc.lng) });
    });
    const timer = setInterval(refresh, 3000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, refresh]);

  async function sendOtp() {
    setError('');
    try {
      const res = await apiRequest('/auth/send-otp', { method: 'POST', body: { phone } });
      const channels = [res.liveSms ? 'SMS' : null, res.liveWhatsApp ? 'WhatsApp' : null].filter(Boolean);
      setNote(channels.length ? `OTP sent to +91 ${phone} by ${channels.join(' and ')}` : `OTP requested for +91 ${phone}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function login(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { phone, name: 'Senthil Kumar', role: 'driver', language: 'en', otp },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
    } catch (err) {
      setError(err.message);
    }
  }

  async function goOnline() {
    setError('');
    try {
      await apiRequest('/driver/status', {
        method: 'PATCH',
        token,
        body: { isOnline: true, lat: driverLocation.lat, lng: driverLocation.lng },
      });
      await apiRequest('/driver/location', {
        method: 'POST',
        token,
        body: driverLocation,
      });
      setNote('You are online. Waiting for bookings.');
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function acceptRide() {
    if (!incoming) return;
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${incoming.id}/accept`, { method: 'POST', token });
      setActiveTrip(res.trip);
      setIncoming(null);
      setNote(`Booking confirmed for ${res.trip.pickup_address}. Customer and driver alerted.`);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markArrived() {
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${activeTrip.id}/arrived`, { method: 'POST', token });
      setActiveTrip(res.trip);
      setNote('Arrived at pickup. Ask customer for ride OTP.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function startRide() {
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${activeTrip.id}/start`, {
        method: 'POST',
        token,
        body: { otp: rideOtp },
      });
      setActiveTrip(res.trip);
      setRideOtp('');
      setNote('OTP verified. Ride started.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function completeRide(method) {
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${activeTrip.id}/complete`, {
        method: 'POST',
        token,
        body: { paymentMethod: method },
      });
      setNote(`Ride submitted. ${res.trip.pickup_address} → ${res.trip.drop_address}. Fare ₹${res.trip.final_fare}`);
      setActiveTrip(null);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!token) {
    return (
      <div className="shell">
        <h1 style={{ margin: 0 }}>TN RIDE Driver</h1>
        <p style={{ margin: 0, color: '#6b7280' }}>Login to receive bookings, send live location, and complete rides.</p>
        {error && <div className="card" style={{ color: '#991b1b' }}>{error}</div>}
        {note && <div className="card">{note}</div>}
        <form className="card" onSubmit={login} style={{ display: 'grid', gap: 10 }}>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Driver mobile" />
          <button type="button" className="btn outline" onClick={sendOtp}>Send OTP</button>
          <input className="input" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="OTP 1234" />
          <button className="btn gold" type="submit">Login as driver</button>
        </form>
        {!window.Capacitor?.isNativePlatform?.() && (
          <a className="btn dark" href={apkDownloadUrl('driver')} style={{ textAlign: 'center', textDecoration: 'none' }}>
            Download Driver APK 0.2.0
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="shell">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 900, fontSize: 22 }}>TN RIDE Driver</div>
          <div style={{ fontSize: 12, color: '#6b7280' }}>{driver?.vehicle_number || 'Senthil Kumar'} • {driver?.is_online ? 'Online' : 'Offline'}</div>
        </div>
        <button className="btn outline" style={{ width: 'auto' }} onClick={() => { localStorage.removeItem('dobby_drv_token'); setToken(''); }}>Logout</button>
      </div>
      {error && <div className="card" style={{ color: '#991b1b' }}>{error}</div>}
      {note && <div className="card" style={{ background: '#dcfce7' }}>{note}</div>}

      {!driver?.is_online && (
        <button className="btn gold" onClick={goOnline}>Go online</button>
      )}

      {incoming && !activeTrip && (
        <div className="card" style={{ background: '#111827', color: '#fff' }}>
          <div style={{ color: '#facc15', fontWeight: 900 }}>New booking</div>
          <div style={{ fontSize: 28, fontWeight: 900, margin: '8px 0' }}>₹{incoming.estimated_fare}</div>
          <div>{incoming.pickup_address} → {incoming.drop_address}</div>
          {incoming.pickup_note && <div style={{ marginTop: 6, color: '#d1d5db' }}>Pickup note: {incoming.pickup_note}</div>}
          {incoming.customer_name && <div style={{ marginTop: 6, color: '#d1d5db' }}>Customer: {incoming.customer_name}</div>}
          {incoming.rider_name && <div style={{ color: '#d1d5db' }}>Rider: {incoming.rider_name} {incoming.rider_phone || ''}</div>}
          {incoming.passenger_count && <div style={{ color: '#d1d5db' }}>Passengers: {incoming.passenger_count}</div>}
          {incoming.goods_details && <div style={{ color: '#d1d5db' }}>Goods: {incoming.goods_details}</div>}
          {incoming.payment_method && <div style={{ color: '#d1d5db' }}>Pay: {String(incoming.payment_method).toUpperCase()}</div>}
          {incoming.scheduled_at && <div style={{ color: '#d1d5db' }}>Scheduled: {new Date(incoming.scheduled_at).toLocaleString()}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="btn gold" onClick={acceptRide}>Accept booking</button>
            <button className="btn outline" onClick={() => setIncoming(null)}>Skip</button>
          </div>
        </div>
      )}

      {activeTrip && (
        <div className="card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ fontWeight: 900 }}>Active booking • {activeTrip.status}</div>
          <LiveMap trip={activeTrip} driverLocation={driverLocation} />
          <div>{activeTrip.pickup_address} → {activeTrip.drop_address}</div>
          {activeTrip.pickup_note && <div style={{ fontSize: 13, color: '#6b7280' }}>Pickup note: {activeTrip.pickup_note}</div>}
          <div style={{ fontSize: 13, color: '#6b7280' }}>
            Customer: {activeTrip.customer_name} {activeTrip.customer_phone}
            {distanceKm != null ? ` • Distance ${distanceKm} km` : ''}
          </div>
          {activeTrip.rider_name && (
            <div style={{ fontSize: 13, color: '#6b7280' }}>
              Rider: {activeTrip.rider_name} {activeTrip.rider_phone || ''}
            </div>
          )}
          {activeTrip.payment_method && (
            <div style={{ fontSize: 13, color: '#6b7280' }}>Pay: {String(activeTrip.payment_method).toUpperCase()}</div>
          )}
          {activeTrip.status === 'accepted' && (
            <button className="btn gold" onClick={markArrived}>Mark arrived at pickup</button>
          )}
          {(activeTrip.status === 'accepted' || activeTrip.status === 'arrived') && (
            <>
              <input className="input" value={rideOtp} onChange={(e) => setRideOtp(e.target.value)} placeholder="Customer 6-digit ride OTP" maxLength={6} />
              <button className="btn gold" onClick={startRide}>Validate OTP and start</button>
            </>
          )}
          {activeTrip.status === 'started' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn gold" onClick={() => completeRide('cash')}>Complete cash</button>
              <button className="btn dark" onClick={() => completeRide('upi')}>Complete UPI</button>
            </div>
          )}
        </div>
      )}

      {!incoming && !activeTrip && (
        <div className="card">
          <b>Waiting for customer booking</b>
          <div style={{ fontSize: 13, color: '#6b7280', marginTop: 6 }}>
            {openTrips.length ? `${openTrips.length} open ride(s)` : 'No open rides yet. Ask the customer to book on port 5174.'}
          </div>
        </div>
      )}
    </div>
  );
}
