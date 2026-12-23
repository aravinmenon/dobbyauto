import React, { useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Crosshair,
  Headphones,
  History,
  Home,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  ShieldAlert,
  Star,
  Car,
  User,
} from 'lucide-react';
import { apiRequest, SOCKET_URL } from './api';
import { STRINGS } from './i18n';
import BookingMap from './components/BookingMap';
import { TnRideLogo, VehicleIllustration } from './components/TnRideLogo';

const VEHICLES = [
  { id: 'auto', label: 'Auto', sub: '₹40 onwards', capacity: '3 Seater' },
  { id: 'mini', label: 'Car', sub: '₹199 onwards', capacity: '4 Seater' },
  { id: 'suv', label: 'Goods Vehicle', sub: '₹499 onwards', capacity: '750 kg' },
];

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('dobby_lang') || 'en');
  const [token, setToken] = useState(() => localStorage.getItem('dobby_cust_token') || '');
  const [authStep, setAuthStep] = useState('phone'); // phone | otp | profile
  const [navTab, setNavTab] = useState('home'); // home | trips | history | support | profile
  const [bookingStep, setBookingStep] = useState('home'); // home | review

  const [phone, setPhone] = useState('9597072006');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [demoSmsBanner, setDemoSmsBanner] = useState('');
  const [otpLinkNote, setOtpLinkNote] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [driverNotifyNote, setDriverNotifyNote] = useState('');
  const otpRefs = [useRef(), useRef(), useRef(), useRef()];
  const [name, setName] = useState('Aravindhan');
  const [email, setEmail] = useState('');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [landmarks, setLandmarks] = useState([]);
  const [vehicleType, setVehicleType] = useState('auto');
  const [pickup, setPickup] = useState({ lat: 12.4231, lng: 78.2169, address: 'Kaveripattinam Bus Stand' });
  const [drop, setDrop] = useState({ lat: 12.4292, lng: 78.2175, address: 'Krishnagiri Road Junction' });
  const [estimate, setEstimate] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [completedTrip, setCompletedTrip] = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);
  const [liveTrack, setLiveTrack] = useState(null);
  const [notifiedDrivers, setNotifiedDrivers] = useState([]);
  const [history, setHistory] = useState([]);
  const activeTripRef = useRef(null);

  const [ratingStars, setRatingStars] = useState(5);
  const [tipAmount, setTipAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [emergencyContact, setEmergencyContact] = useState('');

  const s = STRINGS[lang];

  const switchLang = async (next) => {
    setLang(next);
    localStorage.setItem('dobby_lang', next);
    if (token) {
      await apiRequest('/auth/language', { method: 'PATCH', token, body: { language: next } }).catch(() => {});
    }
  };

  const refreshAll = useCallback(async () => {
    if (!token) return;
    try {
      const [meRes, activeRes, histRes] = await Promise.all([
        apiRequest('/auth/me', { token }),
        apiRequest('/trips/active', { token }),
        apiRequest('/trips/history', { token }),
      ]);
      setUser(meRes.user);
      setName(meRes.user.name || 'Rider');
      setEmergencyContact(meRes.user.emergency_contact || '');
      setActiveTrip(activeRes.trip);
      activeTripRef.current = activeRes.trip;
      setHistory(histRes.trips || []);
      if (!activeRes.trip) {
        setDriverLocation(null);
        setLiveTrack(null);
      }
    } catch (err) {
      if (err.message.toLowerCase().includes('token')) {
        localStorage.removeItem('dobby_cust_token');
        setToken('');
      }
    }
  }, [token]);

  useEffect(() => {
    apiRequest('/landmarks')
      .then((res) => setLandmarks(res.landmarks || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    refreshAll();
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('trip:status_changed', (payload) => {
      if (payload.status === 'completed') {
        const current = activeTripRef.current;
        setCompletedTrip({
          id: payload.tripId,
          final_fare: Number(payload.finalFare || current?.estimated_fare || 40),
          payment_method: payload.paymentMethod || current?.payment_method || 'upi',
          pickup_address: payload.pickupAddress || current?.pickup_address,
          drop_address: payload.dropAddress || current?.drop_address,
          pickup_lat: current?.pickup_lat,
          pickup_lng: current?.pickup_lng,
          drop_lat: current?.drop_lat,
          drop_lng: current?.drop_lng,
        });
      }
      refreshAll();
    });
    socket.on('trip:driver_location', (loc) => {
      setDriverLocation({ lat: Number(loc.lat), lng: Number(loc.lng) });
    });
    const timer = setInterval(refreshAll, 5000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, refreshAll]);

  useEffect(() => {
    activeTripRef.current = activeTrip;
    if (!token || !activeTrip?.id) return undefined;
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.emit('trip:join', activeTrip.id);
    const poll = async () => {
      try {
        const track = await apiRequest(`/trips/${activeTrip.id}/track`, { token });
        setLiveTrack(track);
        if (track.driverLocation) setDriverLocation(track.driverLocation);
      } catch {
        // Tracking is best-effort while the ride is live
      }
    };
    poll();
    const timer = setInterval(poll, 3000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, activeTrip?.id]);

  function handleOtpChange(idx, val) {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 3) otpRefs[idx + 1].current?.focus();
  }

  async function requestOtp() {
    setError('');
    setDemoSmsBanner('');
    setOtpLinkNote('');
    setDemoOtpHint('');
    try {
      const res = await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: { phone },
      });
      const liveBits = [res.liveSms ? 'Live SMS sent' : null, res.liveWhatsApp ? 'Live WhatsApp sent' : null].filter(Boolean);
      const banners = liveBits.length ? liveBits : [res.demoSmsText, res.demoWhatsAppText].filter(Boolean);
      if (banners.length) {
        setDemoSmsBanner(banners.join(' • '));
      }
      if (res.demoOtp) setDemoOtpHint(res.demoOtp);
      if (!res.liveWhatsApp && res.whatsappQrPage) {
        const qrUrl = `${SOCKET_URL}/notify/whatsapp`;
        setOtpLinkNote(
          res.pairingCode
            ? `Free WhatsApp OTP needs linking. Open ${qrUrl} and enter pairing code ${res.pairingCode} on +91 ${phone}.`
            : `Free WhatsApp OTP needs linking. Open ${qrUrl} and scan with +91 ${phone}.`
        );
      }
      setAuthStep('otp');
    } catch (err) {
      setError(err.message);
    }
  }

  async function verifyOtpAndLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const otp = otpDigits.join('');
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { phone, name, role: 'customer', language: lang, otp },
      });
      localStorage.setItem('dobby_cust_token', res.token);
      setToken(res.token);
      setUser(res.user);
      setAuthStep('profile');
    } catch (err) {
      setError(err.message);
    }
  }

  async function checkEstimateAndReview() {
    setError('');
    try {
      const res = await apiRequest('/trips/estimate', {
        method: 'POST',
        token,
        body: {
          pickupLat: pickup.lat,
          pickupLng: pickup.lng,
          dropLat: drop.lat,
          dropLng: drop.lng,
          vehicleType,
          tripType: 'local',
        },
      });
      setEstimate(res);
      setBookingStep('review');
    } catch (err) {
      setError(err.message);
    }
  }

  async function bookNow() {
    setError('');
    try {
      const res = await apiRequest('/trips', {
        method: 'POST',
        token,
        body: {
          pickupLat: pickup.lat,
          pickupLng: pickup.lng,
          pickupAddress: pickup.address,
          dropLat: drop.lat,
          dropLng: drop.lng,
          dropAddress: drop.address,
          vehicleType,
          tripType: 'local',
          paymentMethod,
        },
      });
      setActiveTrip(res.trip);
      setBookingStep('home');
      setNotifiedDrivers(res.notifiedDrivers || []);
      const names = (res.notifiedDrivers || []).map((d) => d.name).filter(Boolean);
      const alerted = Array.isArray(res.driverAlerts) ? res.driverAlerts.length : res.nearbyDriversNotified;
      setDriverNotifyNote(
        names.length
          ? `${s.nearbyDrivers}: ${names.join(', ')}`
          : alerted
            ? `${s.driverAlerted} (${alerted})`
            : s.findingSub
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function cancelActiveTrip() {
    if (!activeTrip) return;
    await apiRequest(`/trips/${activeTrip.id}/cancel`, {
      method: 'POST',
      token,
      body: { reason: 'Cancelled by customer' },
    });
    setActiveTrip(null);
    refreshAll();
  }

  async function triggerSos() {
    if (!activeTrip) return;
    await apiRequest(`/trips/${activeTrip.id}/sos`, {
      method: 'POST',
      token,
      body: { lat: pickup.lat, lng: pickup.lng },
    });
    setNotice(s.sosSent);
    setTimeout(() => setNotice(''), 5000);
  }

  async function finishCompletedTrip() {
    if (completedTrip) {
      await apiRequest(`/trips/${completedTrip.id}/rate`, {
        method: 'POST',
        token,
        body: { stars: ratingStars, comment: tipAmount ? `Tip ₹${tipAmount}` : '' },
      }).catch(() => {});
    }
    setCompletedTrip(null);
    setTipAmount(0);
    refreshAll();
  }

  function handleLogout() {
    localStorage.removeItem('dobby_cust_token');
    setToken('');
    setUser(null);
    setActiveTrip(null);
    setCompletedTrip(null);
    setEstimate(null);
    setDriverLocation(null);
    setAuthStep('phone');
    setNavTab('home');
    setBookingStep('home');
    setOtpDigits(['', '', '', '']);
    setDemoSmsBanner('');
    setOtpLinkNote('');
    setDemoOtpHint('');
    setError('');
    setNotice('');
  }

  function swapLocations() {
    const prevPickup = pickup;
    setPickup(drop);
    setDrop(prevPickup);
    setEstimate(null);
  }

  const completedCount = history.filter((t) => t.status === 'completed').length;
  const totalSpent = history
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + Number(t.final_fare || t.estimated_fare || 0), 0);

  // AUTH FLOW (Pages 3, 4, 5)
  if (!token) {
    return (
      <div className="tn-shell" style={{ padding: 20, justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <TnRideLogo />
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={() => switchLang('ta')} style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid #e5e7eb', background: lang === 'ta' ? '#facc15' : '#fff', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>தமிழ்</button>
            <button onClick={() => switchLang('en')} style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid #e5e7eb', background: lang === 'en' ? '#facc15' : '#fff', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>EN</button>
          </div>
        </div>

        {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}

        {authStep === 'phone' ? (
          <div style={{ display: 'grid', gap: 14, margin: 'auto 0' }}>
            <div style={{ textAlign: 'center' }}>
              <h1 style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>{s.welcomeTitle}</h1>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#eab308' }}>{s.welcomeBrand}</div>
              <p style={{ color: '#6b7280', fontSize: 14, marginTop: 6 }}>{s.welcomeSub}</p>
            </div>

            <div className="tn-card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px' }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>🇮🇳 +91</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98765 43210"
                style={{ border: 'none', outline: 'none', fontSize: 16, fontWeight: 600, flex: 1, background: 'transparent' }}
              />
            </div>

            <button onClick={requestOtp} className="tn-btn-gold">
              {s.getOtp} <ArrowRight size={18} />
            </button>

            <div style={{ textAlign: 'center', color: '#9ca3af', fontSize: 12 }}>or</div>

            <button onClick={requestOtp} className="tn-btn-outline">
              <span style={{ fontWeight: 900, color: '#ea4335' }}>G</span> {s.continueGoogle}
            </button>
          </div>
        ) : (
          <form onSubmit={verifyOtpAndLogin} style={{ display: 'grid', gap: 16, margin: 'auto 0', textAlign: 'center' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900 }}>{s.verifyTitle}</h1>
              <p style={{ color: '#6b7280', fontSize: 13 }}>{s.verifySub} <b>+91 {phone}</b></p>
              {demoSmsBanner && (
                <p style={{ marginTop: 10, background: '#ecfdf5', color: '#065f46', padding: 10, borderRadius: 12, fontSize: 13, fontWeight: 700 }}>
                  {demoSmsBanner}
                </p>
              )}
              {otpLinkNote && (
                <div style={{ marginTop: 8, background: '#fff7ed', color: '#9a3412', padding: 10, borderRadius: 12, fontSize: 12 }}>
                  <p style={{ margin: 0 }}>{otpLinkNote}</p>
                  <a
                    href={`${SOCKET_URL}/notify/whatsapp`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'inline-block', marginTop: 8, fontWeight: 800, color: '#9a3412' }}
                  >
                    Open WhatsApp link page
                  </a>
                </div>
              )}
              {demoOtpHint && (
                <p style={{ marginTop: 8, color: '#854d0e', fontSize: 13, fontWeight: 800 }}>
                  Demo OTP: {demoOtpHint}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
              {otpDigits.map((d, idx) => (
                <input
                  key={idx}
                  ref={otpRefs[idx]}
                  className="tn-otp-box"
                  value={d}
                  maxLength={1}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                />
              ))}
            </div>

            <button type="submit" className="tn-btn-gold">
              {s.verifyBtn} <ArrowRight size={18} />
            </button>

            <button type="button" onClick={() => setAuthStep('phone')} style={{ border: 'none', background: 'transparent', color: '#111827', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
              {s.changeNumber}
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', fontSize: 11, color: '#6b7280', paddingBottom: 8 }}>
          By continuing, you agree to our <b>Terms of Service</b> and <b>Privacy Policy</b>
        </div>
      </div>
    );
  }

  // PROFILE SETUP STEP (Page 5)
  if (authStep === 'profile') {
    return (
      <div className="tn-shell" style={{ padding: 20, justifyContent: 'space-between' }}>
        <TnRideLogo />
        <div style={{ display: 'grid', gap: 14, margin: 'auto 0' }}>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 900 }}>{s.setupTitle}</h1>
            <p style={{ color: '#6b7280', fontSize: 13 }}>{s.setupSub}</p>
          </div>
          <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.fullName}
              <input className="tn-input" style={{ marginTop: 4 }} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.emailOpt}
              <input className="tn-input" style={{ marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" />
            </label>
          </div>
          <button onClick={() => setAuthStep('done')} className="tn-btn-gold">
            {s.continueBtn} <ArrowRight size={18} />
          </button>
          <button onClick={() => setAuthStep('done')} style={{ border: 'none', background: 'transparent', color: '#6b7280', fontWeight: 600, cursor: 'pointer' }}>
            {s.skip}
          </button>
        </div>
        <div />
      </div>
    );
  }

  // TRIP COMPLETED SCREEN (Page 12)
  if (completedTrip) {
    const totalPayable = Number(completedTrip.final_fare) + tipAmount;
    return (
      <div className="tn-shell" style={{ padding: 18, gap: 14 }}>
        <TnRideLogo compact />
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'grid', placeItems: 'center', margin: '0 auto 8px' }}>
            <CheckCircle2 size={30} />
          </div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>{s.completedTitle}</h2>
          <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: 13 }}>{s.completedSub}</p>
        </div>

        <div className="tn-card" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Rate your ride</div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={28}
                onClick={() => setRatingStars(n)}
                style={{ cursor: 'pointer' }}
                color="#facc15"
                fill={n <= ratingStars ? '#facc15' : 'none'}
              />
            ))}
          </div>
        </div>

        <div className="tn-card">
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{s.addTip}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[50, 100, 150, 0].map((amt) => (
              <button
                key={amt}
                onClick={() => setTipAmount(amt)}
                style={{
                  flex: 1,
                  padding: '8px 4px',
                  borderRadius: 10,
                  border: tipAmount === amt ? '2px solid #f59e0b' : '1px solid #e5e7eb',
                  background: tipAmount === amt ? '#fef3c7' : '#fff',
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {amt === 0 ? 'No Tip' : `₹${amt}`}
              </button>
            ))}
          </div>
        </div>

        {(completedTrip.pickup_address || completedTrip.drop_address) && (
          <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{s.bookingLocation}</div>
            <BookingMap
              pickup={
                completedTrip.pickup_lat
                  ? { lat: Number(completedTrip.pickup_lat), lng: Number(completedTrip.pickup_lng) }
                  : pickup
              }
              drop={
                completedTrip.drop_lat
                  ? { lat: Number(completedTrip.drop_lat), lng: Number(completedTrip.drop_lng) }
                  : drop
              }
              height={160}
            />
            <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 700 }}>● {completedTrip.pickup_address}</div>
            <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 700 }}>● {completedTrip.drop_address}</div>
          </div>
        )}

        <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 13 }}>{s.fareBreakdown}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span>Ride Fare</span><span>₹{completedTrip.final_fare}</span>
          </div>
          {tipAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>Driver Tip</span><span>₹{tipAmount}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: 16, background: '#fef9c3', padding: '8px 10px', borderRadius: 10 }}>
            <span>Total Payable</span><span>₹{totalPayable}</span>
          </div>
        </div>

        <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 13 }}>{s.paymentMethod}</div>
          {['upi', 'cash', 'card'].map((m) => (
            <label key={m} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, border: paymentMethod === m ? '1.5px solid #f59e0b' : '1px solid #e5e7eb', background: paymentMethod === m ? '#fffbeb' : '#fff', cursor: 'pointer' }}>
              <span style={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>{m}</span>
              <input type="radio" checked={paymentMethod === m} onChange={() => setPaymentMethod(m)} />
            </label>
          ))}
        </div>

        <button onClick={finishCompletedTrip} className="tn-btn-gold">
          Pay ₹{totalPayable} <ArrowRight size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="tn-shell">
      {/* Header */}
      <header style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <TnRideLogo compact />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => switchLang(lang === 'ta' ? 'en' : 'ta')} style={{ padding: '5px 10px', borderRadius: 999, border: '1px solid #e5e7eb', background: '#fff', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>
            {lang === 'ta' ? 'EN' : 'தமிழ்'}
          </button>
          <button
            onClick={() => setNavTab('profile')}
            title="Profile"
            style={{ width: 32, height: 32, borderRadius: '50%', background: '#facc15', border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13 }}
          >
            {(user?.name || name || 'R')[0].toUpperCase()}
          </button>
          <button
            onClick={handleLogout}
            title="Logout"
            style={{ width: 32, height: 32, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      <main style={{ flex: 1, padding: '0 14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}
        {notice && <div style={{ background: '#dcfce7', color: '#166534', padding: 10, borderRadius: 12, fontSize: 13 }}>{notice}</div>}

        {/* ACTIVE TRIP FLOW (Pages 8, 10, 11) */}
        {activeTrip ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <BookingMap
              pickup={{
                lat: Number(activeTrip.pickup_lat || pickup.lat),
                lng: Number(activeTrip.pickup_lng || pickup.lng),
              }}
              drop={{
                lat: Number(activeTrip.drop_lat || drop.lat),
                lng: Number(activeTrip.drop_lng || drop.lng),
              }}
              driverLocation={driverLocation}
              height={240}
            />
            {liveTrack?.distanceKm != null && (
              <div className="tn-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 700 }}>{s.liveDistance}</div>
                  <div style={{ fontWeight: 900, fontSize: 20 }}>{liveTrack.distanceKm} km</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 12, color: '#6b7280' }}>
                  {liveTrack.target === 'drop' ? 'To drop' : 'To pickup'} • {liveTrack.etaMin} min
                </div>
              </div>
            )}

            {activeTrip.status === 'requested' && (
              <div className="tn-card" style={{ textAlign: 'center', display: 'grid', gap: 12 }}>
                <div className="tn-radar">
                  <VehicleIllustration type={activeTrip.vehicle_type} size={36} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>{s.findingTitle}</h2>
                  <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: 12 }}>{s.findingSub}</p>
                  {driverNotifyNote && (
                    <p style={{ margin: '8px 0 0', color: '#166534', fontSize: 12, fontWeight: 700 }}>{driverNotifyNote}</p>
                  )}
                  {notifiedDrivers.length > 0 && (
                    <div style={{ display: 'grid', gap: 6, textAlign: 'left' }}>
                      {notifiedDrivers.map((drv) => (
                        <div key={drv.driverId} style={{ background: '#f9fafb', padding: 8, borderRadius: 10, fontSize: 12 }}>
                          <b>{drv.name}</b> • {drv.vehicleNumber} • {drv.distanceKm} km
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f9fafb', padding: 10, borderRadius: 12 }}>
                  <div style={{ textAlign: 'left', fontSize: 12 }}>
                    <div style={{ fontWeight: 800 }}>{activeTrip.pickup_address}</div>
                    <div style={{ color: '#6b7280' }}>→ {activeTrip.drop_address}</div>
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>₹{activeTrip.estimated_fare}</div>
                </div>
                <button onClick={cancelActiveTrip} className="tn-btn-outline" style={{ borderColor: '#fca5a5', color: '#dc2626' }}>
                  {s.cancelRide}
                </button>
              </div>
            )}

            {['accepted', 'arrived'].includes(activeTrip.status) && (
              <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
                <div style={{ textAlign: 'center' }}>
                  <CheckCircle2 size={32} color="#16a34a" style={{ margin: '0 auto 4px' }} />
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{s.driverFound}</h2>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    {activeTrip.status === 'arrived' ? s.driverArrived : s.driverOnWay}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>
                    {s.assignedDriver}: {activeTrip.driver_name}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, background: '#f9fafb', borderRadius: 12 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>{activeTrip.driver_name}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>★ {activeTrip.driver_rating || '4.8'} • {activeTrip.vehicle_number}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <a href={`tel:${activeTrip.driver_phone}`} title={s.callDriver} style={{ width: 38, height: 38, borderRadius: '50%', background: '#facc15', color: '#111827', display: 'grid', placeItems: 'center' }}>
                      <Phone size={18} />
                    </a>
                    <a
                      href={`https://wa.me/91${String(activeTrip.driver_phone || '').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(`Hi, this is TN Ride customer. Ride OTP: ${activeTrip.ride_otp}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      title={s.whatsappDriver}
                      style={{ width: 38, height: 38, borderRadius: '50%', background: '#22c55e', color: '#fff', display: 'grid', placeItems: 'center' }}
                    >
                      <MessageCircle size={18} />
                    </a>
                    <a
                      href={`sms:+91${String(activeTrip.driver_phone || '').replace(/\D/g, '').slice(-10)}?body=${encodeURIComponent(`TN Ride OTP: ${activeTrip.ride_otp}`)}`}
                      title={s.smsDriver}
                      style={{ width: 38, height: 38, borderRadius: '50%', background: '#e5e7eb', color: '#111827', display: 'grid', placeItems: 'center', textDecoration: 'none', fontSize: 10, fontWeight: 800 }}
                    >
                      SMS
                    </a>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fef9c3', padding: '10px 14px', borderRadius: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#854d0e' }}>OTP</div>
                    <div style={{ fontSize: 11, color: '#713f12' }}>{s.shareOtp}</div>
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: 4 }}>{activeTrip.ride_otp}</div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={`tel:${activeTrip.driver_phone}`} className="tn-btn-gold" style={{ textDecoration: 'none', flex: 1 }}>
                    <Phone size={16} /> {s.callDriver}
                  </a>
                  <button onClick={() => navigator.share?.({ title: 'TN Ride', text: `Tracking my ride ${activeTrip.vehicle_number}` }).catch(() => {})} className="tn-btn-outline" style={{ flex: 1 }}>
                    <Share2 size={16} /> {s.shareRide}
                  </button>
                </div>
              </div>
            )}

            {activeTrip.status === 'started' && (
              <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{s.onTripTitle}</h2>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{activeTrip.pickup_address} → {activeTrip.drop_address}</div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fef9c3', padding: '10px 14px', borderRadius: 12 }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>{activeTrip.driver_name}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{activeTrip.vehicle_number}</div>
                    <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>
                      {activeTrip.pickup_address} → {activeTrip.drop_address}
                    </div>
                  </div>
                  <span style={{ background: '#16a34a', color: '#fff', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                    ON TRIP • Started
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', textAlign: 'center', background: '#f9fafb', padding: 10, borderRadius: 12 }}>
                  <div><div style={{ fontWeight: 800 }}>{activeTrip.estimated_km} km</div><div style={{ fontSize: 11, color: '#6b7280' }}>Distance</div></div>
                  <div><div style={{ fontWeight: 800 }}>₹{activeTrip.estimated_fare}</div><div style={{ fontSize: 11, color: '#6b7280' }}>Estimated Fare</div></div>
                  <div><div style={{ fontWeight: 800 }}>{activeTrip.payment_method?.toUpperCase()}</div><div style={{ fontSize: 11, color: '#6b7280' }}>Payment</div></div>
                </div>

                <button onClick={triggerSos} style={{ width: '100%', padding: 12, borderRadius: 999, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <ShieldAlert size={18} /> {s.emergencySos}
                </button>
              </div>
            )}
          </div>
        ) : navTab === 'home' ? (
          bookingStep === 'review' && estimate ? (
            /* VEHICLE FARE REVIEW (Pages 7 & 9) */
            <div style={{ display: 'grid', gap: 12 }}>
              <button onClick={() => setBookingStep('home')} style={{ border: 'none', background: 'transparent', textAlign: 'left', fontWeight: 700, cursor: 'pointer', color: '#4b5563' }}>
                ← Back
              </button>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>
                Book {VEHICLES.find((v) => v.id === vehicleType)?.label}
              </h2>

              <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 700 }}>● {pickup.address}</div>
                <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 700 }}>● {drop.address}</div>
              </div>

              <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <VehicleIllustration type={vehicleType} size={86} />
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ background: '#fef3c7', padding: '3px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                      {VEHICLES.find((v) => v.id === vehicleType)?.label}
                    </span>
                    <div style={{ fontSize: 30, fontWeight: 900 }}>₹{estimate.estimatedFare}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>Estimated Fare</div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-around', borderTop: '1px solid #f3f4f6', paddingTop: 10, fontSize: 12 }}>
                  <div><b>{estimate.distanceKm} km</b><div style={{ color: '#6b7280' }}>Distance</div></div>
                  <div><b>{estimate.durationMin} mins</b><div style={{ color: '#6b7280' }}>Est. Time</div></div>
                  <div><b>{VEHICLES.find((v) => v.id === vehicleType)?.capacity}</b><div style={{ color: '#6b7280' }}>Capacity</div></div>
                </div>
              </div>

              <button onClick={bookNow} className="tn-btn-gold">
                Book {VEHICLES.find((v) => v.id === vehicleType)?.label} Now <ArrowRight size={18} />
              </button>
              <div style={{ textAlign: 'center', fontSize: 11, color: '#6b7280' }}>Free cancellation within 2 mins</div>
            </div>
          ) : (
            /* HOME SCREEN (Page 6) */
            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 24, fontWeight: 900 }}>{s.hi} {user?.name || name} 👋</h1>
                <div style={{ fontSize: 13, color: '#6b7280' }}>{s.whereTo}</div>
              </div>

              <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#22c55e' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, color: '#6b7280', fontWeight: 700 }}>{s.pickup}</div>
                    <select
                      className="tn-input"
                      style={{ padding: '6px 8px', marginTop: 2 }}
                      value={pickup.address}
                      onChange={(e) => {
                        const lm = landmarks.find((l) => l.nameEn === e.target.value || l.nameTa === e.target.value);
                        if (lm) setPickup({ lat: lm.lat, lng: lm.lng, address: lang === 'ta' ? lm.nameTa : lm.nameEn });
                      }}
                    >
                      <option value={pickup.address}>{pickup.address}</option>
                      {landmarks.map((l) => (
                        <option key={l.id} value={lang === 'ta' ? l.nameTa : l.nameEn}>
                          {lang === 'ta' ? l.nameTa : l.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Crosshair size={18} color="#2563eb" />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MapPin size={14} color="#ef4444" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, color: '#6b7280', fontWeight: 700 }}>{s.drop}</div>
                    <select
                      className="tn-input"
                      style={{ padding: '6px 8px', marginTop: 2 }}
                      value={drop.address}
                      onChange={(e) => {
                        const lm = landmarks.find((l) => l.nameEn === e.target.value || l.nameTa === e.target.value);
                        if (lm) setDrop({ lat: lm.lat, lng: lm.lng, address: lang === 'ta' ? lm.nameTa : lm.nameEn });
                      }}
                    >
                      <option value={drop.address}>{drop.address}</option>
                      {landmarks.map((l) => (
                        <option key={l.id} value={lang === 'ta' ? l.nameTa : l.nameEn}>
                          {lang === 'ta' ? l.nameTa : l.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button onClick={swapLocations} style={{ border: 'none', background: '#f3f4f6', borderRadius: 8, padding: 6, cursor: 'pointer' }}>
                    <ArrowUpDown size={15} />
                  </button>
                </div>
              </div>

              <BookingMap pickup={pickup} drop={drop} height={150} />

              <div>
                <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>{s.chooseVehicle}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {VEHICLES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setVehicleType(v.id)}
                      className={`tn-veh-card ${vehicleType === v.id ? 'active' : ''}`}
                    >
                      {vehicleType === v.id && (
                        <span style={{ position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: '50%', background: '#facc15', fontSize: 10, fontWeight: 900, display: 'grid', placeItems: 'center' }}>✓</span>
                      )}
                      <VehicleIllustration type={v.id} size={52} />
                      <div style={{ fontWeight: 800, fontSize: 12, marginTop: 4 }}>{v.label}</div>
                      <div style={{ fontSize: 10, color: '#6b7280' }}>{v.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button onClick={checkEstimateAndReview} className="tn-btn-gold">
                {s.bookNow} <ArrowRight size={18} />
              </button>

              <div>
                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>{s.popularCities}</div>
                <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                  {landmarks.slice(0, 5).map((lm) => (
                    <button
                      key={lm.id}
                      onClick={() => setDrop({ lat: lm.lat, lng: lm.lng, address: lang === 'ta' ? lm.nameTa : lm.nameEn })}
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'center', minWidth: 68 }}
                    >
                      <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#fef3c7', border: '2px solid #f59e0b', margin: '0 auto 4px', display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 14 }}>
                        {lm.nameEn.slice(0, 2).toUpperCase()}
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 600, color: '#374151' }}>{lm.nameEn.split(' ')[0]}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )
        ) : navTab === 'trips' || navTab === 'history' ? (
          /* MY TRIPS (Page 13) */
          <div style={{ display: 'grid', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>{s.myTrips}</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="tn-card" style={{ flex: 1 }}><div style={{ fontSize: 11, color: '#6b7280' }}>Total Trips</div><div style={{ fontSize: 20, fontWeight: 900 }}>{completedCount}</div></div>
              <div className="tn-card" style={{ flex: 1 }}><div style={{ fontSize: 11, color: '#6b7280' }}>Total Spent</div><div style={{ fontSize: 20, fontWeight: 900 }}>₹{totalSpent}</div></div>
              <div className="tn-card" style={{ flex: 1, background: '#fef9c3' }}><div style={{ fontSize: 11, color: '#854d0e' }}>Rating</div><div style={{ fontSize: 20, fontWeight: 900 }}>4.8 ★</div></div>
            </div>
            {history.length === 0 ? (
              <div className="tn-card" style={{ textAlign: 'center', color: '#6b7280' }}>No trips yet. Book your first ride!</div>
            ) : (
              history.map((t) => (
                <div key={t.id} className="tn-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{t.pickup_address} → {t.drop_address}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{t.vehicle_type?.toUpperCase()} • {t.estimated_km} km</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 900, fontSize: 15 }}>₹{t.final_fare || t.estimated_fare}</div>
                    <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700 }}>{t.status}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : navTab === 'support' ? (
          <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>24x7 TN Ride Support</h2>
            <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>Kaveripattinam & Krishnagiri District Operations</p>
            <a href="tel:112" className="tn-btn-gold" style={{ textDecoration: 'none' }}><Phone size={16} /> Emergency Helpline (112)</a>
          </div>
        ) : (
          /* PROFILE */
          <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
            <h2 style={{ margin: 0 }}>{user?.name || name}</h2>
            <div style={{ fontSize: 13, color: '#6b7280' }}>+91 {user?.phone || phone}</div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Emergency Contact
              <input className="tn-input" style={{ marginTop: 4 }} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} />
            </label>
            <button onClick={() => apiRequest('/auth/emergency-contact', { method: 'PATCH', token, body: { emergencyContact } }).then(() => setNotice('Saved!'))} className="tn-btn-gold">
              Save Contact
            </button>
            <button onClick={handleLogout} className="tn-btn-outline" style={{ color: '#dc2626', borderColor: '#fecaca' }}>
              <LogOut size={16} /> Logout
            </button>
          </div>
        )}
      </main>

      {/* Bottom Navigation (Page 6) */}
      <nav className="tn-bottom-nav">
        {[
          { id: 'home', label: s.navHome, icon: Home },
          { id: 'trips', label: s.navTrips, icon: Car },
          { id: 'history', label: s.navHistory, icon: History },
          { id: 'support', label: s.navSupport, icon: Headphones },
          { id: 'profile', label: s.navProfile, icon: User },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setNavTab(item.id)}
              className={`tn-nav-item ${navTab === item.id ? 'active' : ''}`}
            >
              <Icon size={18} />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
