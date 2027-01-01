import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiRequest, SOCKET_URL, apkDownloadUrl, setupSocialUrl, adsWatchUrl, whatsappLinkUrl, emailSetupUrl } from './api';
import { STRINGS } from './i18n';
import { SocialLinks } from './components/SocialLinks';
import { BusinessAds } from './components/BusinessAds';
import { TN_DISTRICTS } from './data/tnDistricts';

function formatTripDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function playAlertBeep(ctx) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    [880, 1174].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.18);
      gain.gain.setValueAtTime(0.35, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.18 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.17);
    });
  } catch {
    // Ignore audio errors when blocked by browser policy
  }
}

function LiveMap({ trip }) {
  if (!trip) return null;
  const src = `https://maps.google.com/maps?saddr=${trip.pickup_lat},${trip.pickup_lng}&daddr=${trip.drop_lat},${trip.drop_lng}&hl=en&z=13&output=embed`;
  return (
    <iframe
      title="Google Map Route"
      src={src}
      style={{ height: 240, width: '100%', borderRadius: 16, border: '1px solid #e5e7eb' }}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('dobby_drv_lang') || 'en');
  const [phone, setPhone] = useState('9111111111');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [socialConfig, setSocialConfig] = useState({
    googleClientId: null,
    facebookAppId: null,
    googleEnabled: false,
    facebookEnabled: false,
    demoSocialLogin: true,
    facebookPageUrl: null,
    instagramUrl: null,
    youtubeUrl: null,
    facebookPageReady: false,
    instagramReady: false,
    youtubeReady: false,
  });
  const [socialPrompt, setSocialPrompt] = useState(null);
  const [businessAds, setBusinessAds] = useState([]);
  const [token, setToken] = useState(() => localStorage.getItem('dobby_drv_token') || '');
  const [tab, setTab] = useState('home'); // home | requests | trips | earnings | history | settings | tour | profile
  const [tripHistory, setTripHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [tourQuery, setTourQuery] = useState('');
  const [profileEditing, setProfileEditing] = useState(false);
  const [driverMode, setDriverMode] = useState('available');

  const [user, setUser] = useState(null);
  const [driver, setDriver] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [openTrips, setOpenTrips] = useState([]);
  const [incoming, setIncoming] = useState(null);
  const [countdown, setCountdown] = useState(30);
  const [activeTrip, setActiveTrip] = useState(null);
  const [earningsData, setEarningsData] = useState(null);
  const [rideOtp, setRideOtp] = useState('');
  const [driverLocation, setDriverLocation] = useState({ lat: 12.4231, lng: 78.2169 });
  const [distanceKm, setDistanceKm] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('500');
  const [demandData, setDemandData] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [loginMode, setLoginMode] = useState('otp'); // otp | password | forgot
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [needsCredentials, setNeedsCredentials] = useState(false);
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('dobby_drv_theme') || 'normal');
  const activeTripRef = useRef(null);

  useEffect(() => {
    activeTripRef.current = activeTrip;
  }, [activeTrip]);

  useEffect(() => {
    document.body.classList.toggle('tn-dark', themeMode === 'dark');
  }, [themeMode]);

  function toggleThemeMode() {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'normal' : 'dark';
      localStorage.setItem('dobby_drv_theme', next);
      return next;
    });
  }
  const audioCtxRef = useRef(null);
  const alertLoopRef = useRef(null);

  const unlockAlertAudio = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      if (audioCtxRef.current.state === 'suspended') audioCtxRef.current.resume();
    } catch {
      // Ignore audio unlock errors
    }
  }, []);

  const stopAlertLoop = useCallback(() => {
    if (alertLoopRef.current) {
      clearInterval(alertLoopRef.current);
      alertLoopRef.current = null;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  }, []);

  const startAlertLoop = useCallback(() => {
    stopAlertLoop();
    const trigger = () => {
      playAlertBeep(audioCtxRef.current);
      if (navigator.vibrate) navigator.vibrate([500, 300, 500]);
    };
    trigger();
    alertLoopRef.current = setInterval(trigger, 1400);
  }, [stopAlertLoop]);
  const [customerRating, setCustomerRating] = useState(5);
  const s = STRINGS[lang] || STRINGS.en;
  const expiringDocs = documents.filter((d) => {
    if (!d.expires_at) return d.status !== 'approved';
    const days = (new Date(d.expires_at) - Date.now()) / 86400000;
    return days <= 30;
  });

  // Driver profile form state
  const [vehicleType, setVehicleType] = useState('auto');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [seatingCapacity, setSeatingCapacity] = useState(3);
  const [licenseNumber, setLicenseNumber] = useState('');
  const [govIdNumber, setGovIdNumber] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [docType, setDocType] = useState('dl');

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [meRes, profile, active, open, earn, demand, hist] = await Promise.all([
        apiRequest('/auth/me', { token }),
        apiRequest('/driver/profile', { token }),
        apiRequest('/trips/active', { token }),
        apiRequest('/driver/trips/open', { token }),
        apiRequest('/driver/earnings', { token }).catch(() => null),
        apiRequest('/driver/demand', { token }).catch(() => null),
        apiRequest('/trips/history', { token }).catch(() => ({ trips: [] })),
      ]);
      setTripHistory(hist.trips || []);
      setDemandData(demand);
      setUser(meRes.user);
      setNeedsCredentials(Boolean(meRes.needsCredentials || meRes.user?.needsCredentials));
      setDriver(profile.driver);
      setDocuments(profile.documents || []);
      if (profile.driver) {
        setVehicleType(profile.driver.vehicle_type || 'auto');
        setVehicleNumber(profile.driver.vehicle_number || '');
        setVehicleModel(profile.driver.vehicle_model || '');
        setSeatingCapacity(profile.driver.seating_capacity || 3);
        setLicenseNumber(profile.driver.license_number || '');
        setGovIdNumber(profile.driver.gov_id_number || '');
        setBankAccount(profile.driver.bank_account || '');
        setIfscCode(profile.driver.ifsc_code || '');
        setUpiId(profile.driver.upi_id || '');
      }
      setActiveTrip(active.trip);
      setOpenTrips(open.trips || []);
      setEarningsData(earn);
      if (!incoming && open.trips?.[0] && !active.trip) {
        setIncoming(open.trips[0]);
        setCountdown(15);
      }
      if (active.trip?.id) {
        const [track, msgs] = await Promise.all([
          apiRequest(`/trips/${active.trip.id}/track`, { token }),
          apiRequest(`/trips/${active.trip.id}/messages`, { token }).catch(() => ({ messages: [] })),
        ]);
        if (track.driverLocation) setDriverLocation(track.driverLocation);
        setDistanceKm(track.distanceKm);
        setChatMessages(msgs.messages || []);
      } else {
        setChatMessages([]);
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
    socket.on('trip:chat_message', (msg) => {
      if (msg) {
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    socket.on('trip:new_request', (payload) => {
      if (activeTripRef.current) return;
      setIncoming({
        id: payload.tripId,
        pickup_address: payload.pickupAddress,
        drop_address: payload.dropAddress,
        pickup_lat: payload.pickupLat,
        pickup_lng: payload.pickupLng,
        estimated_fare: payload.estimatedFare,
        estimated_km: payload.estimatedKm,
        payment_method: payload.paymentMethod,
        trip_type: payload.tripType || 'local',
        pickup_note: payload.pickupNote,
        rider_name: payload.riderName,
        rider_phone: payload.riderPhone,
        passenger_count: payload.passengerCount,
        goods_details: payload.goodsDetails,
        scheduled_at: payload.scheduledAt,
      });
      setCountdown(Number(payload.expiresInSec || 15));
      setNote('New booking alert received!');
      setTab('requests');
    });
    socket.on('trip:request_closed', (payload) => {
      setIncoming((curr) => (curr && curr.id === payload?.tripId ? null : curr));
      stopAlertLoop();
    });
    socket.on('trip:driver_location', (loc) => {
      setDriverLocation({ lat: Number(loc.lat), lng: Number(loc.lng) });
    });
    const timer = setInterval(refresh, 4000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, refresh]);

  // Push browser/WebView history state so Back navigates to previous screen instead of closing app
  const backHandlerRef = useRef(null);
  backHandlerRef.current = () => {
    if (!token && loginMode !== 'password') { setLoginMode('password'); return true; }
    if (profileEditing) { setProfileEditing(false); return true; }
    if (tab !== 'home') { setTab('home'); return true; }
    return false;
  };

  useEffect(() => {
    const screenKey = !token && loginMode !== 'password'
      ? `login:${loginMode}`
      : profileEditing
        ? 'profileEdit'
        : tab !== 'home'
          ? `tab:${tab}`
          : 'root';
    if (screenKey !== 'root' && window.history.state?.tnDrvScreen !== screenKey) {
      window.history.pushState({ tnDrvScreen: screenKey }, '');
    }
  }, [token, loginMode, profileEditing, tab]);

  useEffect(() => {
    const onPopState = () => {
      backHandlerRef.current?.();
    };
    window.addEventListener('popstate', onPopState);
    const capApp = window.Capacitor?.Plugins?.App;
    let capListener = null;
    if (capApp?.addListener) {
      capListener = capApp.addListener('backButton', ({ canGoBack }) => {
        const handled = backHandlerRef.current?.();
        if (!handled && canGoBack) window.history.back();
        else if (!handled && capApp.exitApp) capApp.exitApp();
      });
    }
    return () => {
      window.removeEventListener('popstate', onPopState);
      capListener?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!incoming || activeTrip) {
      stopAlertLoop();
      return undefined;
    }
    startAlertLoop();
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          stopAlertLoop();
          setIncoming(null);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => {
      clearInterval(t);
      stopAlertLoop();
    };
  }, [incoming, activeTrip, startAlertLoop, stopAlertLoop]);

  useEffect(() => {
    if (!token || !window.Capacitor?.isNativePlatform?.()) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive !== 'granted' || cancelled) return;
        await PushNotifications.createChannel?.({
          id: 'ride_requests',
          name: 'New Ride Requests',
          description: 'High priority ride alerts',
          importance: 5,
          sound: 'ride_alert',
          vibration: true,
        });
        await PushNotifications.register();
        PushNotifications.addListener('registration', async (tok) => {
          if (tok?.value) {
            await apiRequest('/auth/fcm-token', {
              method: 'PATCH',
              token,
              body: { fcmToken: tok.value },
            }).catch(() => {});
          }
        });
        PushNotifications.addListener('pushNotificationActionPerformed', () => {
          refresh();
          setTab('requests');
        });
      } catch {
        // Ignore when running on web without native push
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, refresh]);

  async function sendOtp() {
    setError('');
    try {
      const res = await apiRequest('/auth/send-otp', { method: 'POST', body: { phone, email: email.trim() || undefined } });
      const channels = [res.liveSms ? 'SMS' : null, res.liveWhatsApp ? 'WhatsApp' : null, res.liveEmail ? 'Email' : null].filter(Boolean);
      const baseMsg = channels.length
        ? `OTP sent to +91 ${phone} by ${channels.join(' and ')}`
        : res.message || `OTP sent to +91 ${phone}`;
      setNote(res.demoOtp ? `${baseMsg} • Demo OTP: ${res.demoOtp}` : baseMsg);
      if (res.demoOtp && !channels.length) {
        setOtp(String(res.demoOtp).slice(0, 4));
      }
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
        body: { phone, role: 'driver', language: lang, otp },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
      setNeedsCredentials(Boolean(res.needsCredentials || res.user?.needsCredentials));
    } catch (err) {
      setError(err.message);
    }
  }

  async function passwordLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/auth/password-login', {
        method: 'POST',
        body: { username: loginUsername.trim(), password: loginPassword, role: 'driver' },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
      setNeedsCredentials(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function registerDriver(e) {
    e.preventDefault();
    setError('');
    setNote('');
    try {
      const res = await apiRequest('/auth/driver-register', {
        method: 'POST',
        body: {
          name: name.trim(),
          phone,
          email: email.trim() || undefined,
          otp,
          vehicleType,
          vehicleNumber: vehicleNumber.trim(),
          licenseNumber: licenseNumber.trim(),
          vehicleModel: vehicleModel.trim() || undefined,
          username: setupUsername.trim() || undefined,
          password: setupPassword || undefined,
          language: lang,
        },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
      setUser(res.user);
      setDriver(res.driver);
      setSetupPassword('');
      setNeedsCredentials(false);
      setNote('Registration submitted! Waiting for Admin approval.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveDriverCredentials(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/auth/set-credentials', {
        method: 'POST',
        token,
        body: { username: setupUsername.trim(), password: setupPassword },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
      setUser(res.user);
      setSetupPassword('');
      setNeedsCredentials(false);
      setNote('Username and password saved.');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    apiRequest('/auth/social-config').then(setSocialConfig).catch(() => {});
    apiRequest('/public/ads').then((res) => setBusinessAds(res.ads || [])).catch(() => {});
  }, []);

  async function completeSocialAuth(payload) {
    setError('');
    try {
      const res = await apiRequest('/auth/social', {
        method: 'POST',
        body: { ...payload, role: 'driver', language: lang },
      });
      localStorage.setItem('dobby_drv_token', res.token);
      setToken(res.token);
      setSocialPrompt(null);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleGoogleLogin() {
    setError('');
    if (socialConfig.googleEnabled && socialConfig.googleClientId) {
      const startGsi = () => {
        window.google.accounts.id.initialize({
          client_id: socialConfig.googleClientId,
          callback: (resp) => completeSocialAuth({ provider: 'google', idToken: resp.credential }),
        });
        window.google.accounts.id.prompt();
      };
      if (window.google?.accounts?.id) return startGsi();
      const sEl = document.createElement('script');
      sEl.src = 'https://accounts.google.com/gsi/client';
      sEl.async = true;
      sEl.onload = startGsi;
      sEl.onerror = () => setError('Could not load Google Sign-In');
      document.head.appendChild(sEl);
      return;
    }
    if (socialConfig.demoSocialLogin) {
      setSocialPrompt({ provider: 'google', name: 'Senthil Driver', email: 'driver@gmail.com' });
      return;
    }
    setError('Google login is not configured');
  }

  function handleFacebookLogin() {
    setError('');
    if (socialConfig.facebookEnabled && socialConfig.facebookAppId) {
      const startFb = () => {
        window.FB.init({ appId: socialConfig.facebookAppId, cookie: true, xfbml: false, version: 'v19.0' });
        window.FB.login(
          (resp) => {
            if (resp.authResponse?.accessToken) {
              completeSocialAuth({ provider: 'facebook', accessToken: resp.authResponse.accessToken });
            } else {
              setError('Facebook login was cancelled');
            }
          },
          { scope: 'public_profile,email' }
        );
      };
      if (window.FB) return startFb();
      const sEl = document.createElement('script');
      sEl.src = 'https://connect.facebook.net/en_US/sdk.js';
      sEl.async = true;
      sEl.onload = startFb;
      sEl.onerror = () => setError('Could not load Facebook Login');
      document.head.appendChild(sEl);
      return;
    }
    if (socialConfig.demoSocialLogin) {
      setSocialPrompt({ provider: 'facebook', name: 'Senthil Driver', email: 'driver@fb.com' });
      return;
    }
    setError('Facebook login is not configured');
  }

  function logout() {
    localStorage.removeItem('dobby_drv_token');
    setToken('');
    setDriver(null);
    setActiveTrip(null);
  }

  async function toggleOnline() {
    setError('');
    unlockAlertAudio();
    try {
      const res = await apiRequest('/driver/status', {
        method: 'PATCH',
        token,
        body: { isOnline: !driver?.is_online, lat: driverLocation.lat, lng: driverLocation.lng },
      });
      const nextOnline = res.driver?.is_online ?? res.isOnline;
      setDriver((prev) => ({ ...(prev || {}), ...(res.driver || {}), is_online: nextOnline }));
      setNote(nextOnline ? 'You are now ONLINE and visible to customers' : 'You are now OFFLINE');
    } catch (err) {
      setError(err.message);
    }
  }

  async function acceptTrip(id) {
    setError('');
    stopAlertLoop();
    try {
      const res = await apiRequest(`/driver/trips/${id}/accept`, { method: 'POST', token });
      setActiveTrip(res.trip);
      setIncoming(null);
      setTab('trips');
      setNote('Booking accepted. Navigate to pickup and ask customer for 6-digit OTP.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function rejectTrip(id) {
    setError('');
    stopAlertLoop();
    try {
      await apiRequest(`/driver/trips/${id}/reject`, { method: 'POST', token });
      setIncoming(null);
      setOpenTrips((prev) => prev.filter((t) => t.id !== id));
      setNote('Ride request rejected.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function markArrived() {
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${activeTrip.id}/arrived`, { method: 'POST', token });
      setActiveTrip(res.trip);
      setNote('Customer notified that you have arrived.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function verifyOtpAndStart() {
    setError('');
    try {
      const res = await apiRequest(`/driver/trips/${activeTrip.id}/verify-otp`, {
        method: 'POST',
        token,
        body: { otp: rideOtp.trim() },
      });
      setActiveTrip(res.trip);
      setRideOtp('');
      setNote('OTP verified! Trip started.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function completeTrip(paymentMethod = activeTrip?.payment_method || 'cash') {
    setError('');
    try {
      await apiRequest(`/driver/trips/${activeTrip.id}/complete`, {
        method: 'POST',
        token,
        body: { finalFare: Number(activeTrip.estimated_fare), paymentMethod },
      });
      setActiveTrip(null);
      setNote(`Trip completed! ₹${activeTrip.estimated_fare} collected via ${paymentMethod.toUpperCase()}.`);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/driver/profile', {
        method: 'POST',
        token,
        body: {
          vehicleType,
          vehicleNumber,
          vehicleModel,
          seatingCapacity: Number(seatingCapacity),
          licenseNumber,
          govIdNumber,
          bankAccount,
          ifscCode,
          upiId,
        },
      });
      setDriver(res.driver);
      setNote('Driver profile & vehicle details saved.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function uploadDocument(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const form = new FormData();
      form.append('docType', docType);
      form.append('file', file);
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'}/driver/documents`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setNote(`Uploaded ${docType.toUpperCase()} document.`);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function requestWithdrawal(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/driver/withdraw', {
        method: 'POST',
        token,
        body: { amount: Number(withdrawAmount), upiId },
      });
      setNote(`Withdrawal request of ₹${withdrawAmount} submitted.`);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!token) {
    return (
      <div className="shell">
        <div className="main-scroll" style={{ paddingTop: 24, paddingBottom: 24 }}>
          <div className="auth-box">
            <div style={{ textAlign: 'center', marginBottom: 4 }}>
              <img src="tn-ride-logo.png" alt="TN RIDE" style={{ width: 168, height: 'auto', objectFit: 'contain', background: '#fff', marginBottom: 6 }} />
              <div style={{ fontWeight: 900, fontSize: 20, color: '#171717' }}>
                {s.title}
              </div>
              <p style={{ color: '#6b7280', fontSize: 13 }}>{s.partner}</p>
            </div>
            {error && <div className="card" style={{ background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {note && <div className="card" style={{ background: '#ecfdf5', color: '#065f46' }}>{note}</div>}
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 6, background: '#f3f4f6', padding: 4, borderRadius: 12 }}>
                <button
                  type="button"
                  onClick={() => { setLoginMode('password'); setError(''); }}
                  style={{ flex: 1, border: 'none', borderRadius: 10, padding: '8px 6px', fontWeight: 800, fontSize: 12, cursor: 'pointer', background: loginMode === 'password' ? '#FFD000' : 'transparent' }}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('otp'); setError(''); }}
                  style={{ flex: 1, border: 'none', borderRadius: 10, padding: '8px 6px', fontWeight: 800, fontSize: 12, cursor: 'pointer', background: loginMode === 'otp' ? '#FFD000' : 'transparent' }}
                >
                  Mobile OTP
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('register'); setError(''); }}
                  style={{ flex: 1, border: 'none', borderRadius: 10, padding: '8px 6px', fontWeight: 800, fontSize: 12, cursor: 'pointer', background: loginMode === 'register' ? '#FFD000' : 'transparent' }}
                >
                  Register Driver
                </button>
              </div>

              {loginMode === 'register' ? (
                <form onSubmit={registerDriver} style={{ display: 'grid', gap: 8 }}>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Driver Full Name" required />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" style={{ flex: 1 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit Mobile" required />
                    <button type="button" className="btn outline" style={{ width: 'auto', padding: '8px 12px', fontSize: 12 }} onClick={sendOtp}>Get OTP</button>
                  </div>
                  <input className="input" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit OTP" inputMode="numeric" maxLength={4} required />
                  <select className="input" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                    <option value="auto">Auto</option>
                    <option value="mini">Mini Car</option>
                    <option value="sedan">Sedan</option>
                    <option value="suv">SUV</option>
                    <option value="van">Van</option>
                    <option value="tempo">Tempo / Bus</option>
                  </select>
                  <input className="input" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="Vehicle Number (e.g. TN-24-AB-1042)" required />
                  <input className="input" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driving Licence Number" required />
                  <input className="input" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} placeholder="Vehicle Model (optional)" />
                  <input className="input" value={setupUsername} onChange={(e) => setSetupUsername(e.target.value)} placeholder="Username (optional)" />
                  <input className="input" type="password" value={setupPassword} onChange={(e) => setSetupPassword(e.target.value)} placeholder="Password (min 8 chars, optional)" minLength={8} />
                  <button type="submit" className="btn gold">Register & Submit for Admin Approval</button>
                </form>
              ) : loginMode === 'password' ? (
                <form onSubmit={passwordLogin} style={{ display: 'grid', gap: 10 }}>
                  <input className="input" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} placeholder="Mobile number or username" required />
                  <input className="input" type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Password" required />
                  <button type="submit" className="btn gold">{s.signIn}</button>
                  <button type="button" onClick={() => { setLoginMode('forgot'); setError(''); }} style={{ border: 'none', background: 'transparent', color: '#b45309', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>
                    Forgot password?
                  </button>
                </form>
              ) : loginMode === 'forgot' ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
                  <button type="button" className="btn outline" onClick={sendOtp}>Send Reset OTP</button>
                  <input className="input" value={forgotOtp} onChange={(e) => setForgotOtp(e.target.value)} placeholder="4-digit OTP" />
                  <input className="input" type="password" value={forgotNewPassword} onChange={(e) => setForgotNewPassword(e.target.value)} placeholder="New password (min 8 chars)" />
                  <button
                    type="button"
                    className="btn gold"
                    onClick={async () => {
                      setError('');
                      try {
                        await apiRequest('/auth/reset-password', { method: 'POST', body: { phone, otp: forgotOtp, newPassword: forgotNewPassword, role: 'driver' } });
                        setLoginMode('password');
                        setNote('Password updated. Sign in with your username and password.');
                      } catch (err) {
                        setError(err.message);
                      }
                    }}
                  >
                    Reset Password
                  </button>
                  <button type="button" onClick={() => setLoginMode('password')} style={{ border: 'none', background: 'transparent', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
                    Back to Username Login
                  </button>
                </div>
              ) : (
                <form onSubmit={login} style={{ display: 'grid', gap: 10 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    {s.mobile}
                    <input className="input" style={{ marginTop: 4 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9111111111" />
                  </label>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Email for free OTP (optional)
                    <input className="input" style={{ marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="driver@email.com" />
                  </label>
                  <button type="button" className="btn outline" onClick={sendOtp}>{s.getOtp}</button>
                  <a href={whatsappLinkUrl()} target="_blank" rel="noreferrer" style={{ color: '#166534', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
                    Link free WhatsApp OTP
                  </a>
                  <a href={emailSetupUrl()} target="_blank" rel="noreferrer" style={{ color: '#1d4ed8', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
                    Send free email OTP
                  </a>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    {s.otp}
                    <input className="input" style={{ marginTop: 4 }} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit OTP" inputMode="numeric" maxLength={4} />
                  </label>
                  <button type="submit" className="btn gold">{s.signIn}</button>
                </form>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#9ca3af', fontSize: 12, fontWeight: 600 }}>
                <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
                <span>or continue with</span>
                <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={handleGoogleLogin} className="btn outline" style={{ flex: 1, borderRadius: 12 }}>
                  Google
                </button>
                <button type="button" onClick={handleFacebookLogin} className="btn" style={{ flex: 1, borderRadius: 12, background: '#1877F2', color: '#fff' }}>
                  Facebook
                </button>
              </div>

              <BusinessAds ads={businessAds} watchUrl={adsWatchUrl()} />
              <SocialLinks social={socialConfig} setupUrl={setupSocialUrl()} />

              {socialPrompt && (
                <div style={{ display: 'grid', gap: 8, padding: 10, borderRadius: 12, background: '#fffbeb', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: 12, fontWeight: 800 }}>
                    {socialPrompt.provider === 'google' ? 'Google' : 'Facebook'} Driver Sign-In
                  </div>
                  <input className="input" value={socialPrompt.name} onChange={(e) => setSocialPrompt((p) => ({ ...p, name: e.target.value }))} placeholder="Full name" />
                  <input className="input" type="email" value={socialPrompt.email} onChange={(e) => setSocialPrompt((p) => ({ ...p, email: e.target.value }))} placeholder="Email" />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn gold"
                      style={{ padding: '8px 12px', fontSize: 13 }}
                      onClick={() => completeSocialAuth({ provider: socialPrompt.provider, demoProfile: { name: socialPrompt.name, email: socialPrompt.email } })}
                    >
                      Continue
                    </button>
                    <button type="button" className="btn outline" style={{ padding: '8px 12px', fontSize: 13 }} onClick={() => setSocialPrompt(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {!window.Capacitor?.isNativePlatform?.() && (
                <a href={apkDownloadUrl('driver')} className="btn dark" style={{ textAlign: 'center', textDecoration: 'none' }}>
                  Download Driver APK
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (needsCredentials) {
    return (
      <div className="shell">
        <div className="main-scroll" style={{ paddingTop: 24, paddingBottom: 24 }}>
          <div className="auth-box">
            <form onSubmit={saveDriverCredentials} className="card" style={{ display: 'grid', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>Set driver username & password</h2>
              <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>Use these to sign in next time. Your approval status stays unchanged.</p>
              {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 8, borderRadius: 8, fontSize: 12 }}>{error}</div>}
              <input className="input" value={setupUsername} onChange={(e) => setSetupUsername(e.target.value)} placeholder="Username" required />
              <input className="input" type="password" value={setupPassword} onChange={(e) => setSetupPassword(e.target.value)} placeholder="Password (min 8 chars)" required minLength={8} />
              <button type="submit" className="btn gold">Save & Continue</button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (driver?.approval_status !== 'approved') {
    const statusLabel = String(driver?.approval_status || 'pending').toUpperCase();
    return (
      <div className="shell">
        <div className="main-scroll" style={{ paddingTop: 24, paddingBottom: 24 }}>
          <div className="auth-box" style={{ display: 'grid', gap: 12 }}>
            <div style={{ textAlign: 'center' }}>
              <img src="tn-ride-logo.png" alt="TN RIDE" style={{ width: 132, height: 'auto', objectFit: 'contain', background: '#fff', borderRadius: 8, padding: 4 }} />
            </div>
            {error && <div className="card" style={{ background: '#fee2e2', color: '#991b1b', fontSize: 13 }}>{error}</div>}
            {note && <div className="card" style={{ background: '#ecfdf5', color: '#065f46', fontSize: 13 }}>{note}</div>}
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 900 }}>Admin Approval Required</h2>
                <span style={{ background: statusLabel === 'REJECTED' || statusLabel === 'SUSPENDED' ? '#fee2e2' : '#fef3c7', color: statusLabel === 'REJECTED' || statusLabel === 'SUSPENDED' ? '#991b1b' : '#92400e', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                  {statusLabel}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#4b5563' }}>
                {driver
                  ? 'Your driver registration is under review by TN Ride Admin. Once approved, you can go online and accept rides.'
                  : 'Complete your driver vehicle and licence details below so Admin can approve your account.'}
              </p>
              {driver && (
                <div style={{ fontSize: 12, background: '#f9fafb', padding: 10, borderRadius: 10, display: 'grid', gap: 4 }}>
                  <div><b>Driver:</b> {user?.name || 'Driver'} ({user?.phone || ''})</div>
                  <div><b>Vehicle:</b> {String(driver.vehicle_type || '').toUpperCase()} • {driver.vehicle_number}</div>
                  <div><b>Licence:</b> {driver.license_number}</div>
                </div>
              )}
              <button type="button" className="btn gold" onClick={() => { setNote(''); refresh(); }}>
                Check Approval Status
              </button>
              <button type="button" className="btn outline" onClick={() => setProfileEditing((v) => !v)}>
                {profileEditing ? 'Hide Vehicle Form' : driver ? 'Update Vehicle / Licence' : 'Complete Vehicle Registration'}
              </button>
              <button type="button" className="btn dark" onClick={logout}>
                Sign Out
              </button>
            </div>

            {(profileEditing || !driver) && (
              <form onSubmit={saveProfile} className="card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>Driver Vehicle & Licence Details</div>
                <select className="input" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                  <option value="auto">Auto</option>
                  <option value="mini">Mini Car</option>
                  <option value="sedan">Sedan</option>
                  <option value="suv">SUV</option>
                  <option value="van">Van</option>
                  <option value="tempo">Tempo / Bus</option>
                </select>
                <input className="input" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="Vehicle Number (e.g. TN-24-AB-1042)" required />
                <input className="input" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} placeholder="Vehicle Model (e.g. Swift Dzire)" />
                <input className="input" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driving Licence Number" required />
                <button type="submit" className="btn gold">Save & Request Admin Approval</button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="main-scroll">
        {/* Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <img src="tn-ride-logo.png" alt="TN RIDE" style={{ width: 96, height: 'auto', objectFit: 'contain', background: '#fff', borderRadius: 8, padding: 2 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={toggleThemeMode}
              style={{ border: '1px solid #d1d5db', borderRadius: 999, padding: '5px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer', background: themeMode === 'dark' ? '#1e293b' : '#fff', color: themeMode === 'dark' ? '#facc15' : '#111827' }}
            >
              {themeMode === 'dark' ? '☀ Normal' : '🌙 Dark'}
            </button>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 900, fontSize: 22 }}>
                {tab === 'settings' ? 'Settings' : tab === 'profile' ? 'Profile' : tab === 'history' ? 'My History' : tab === 'tour' ? 'One Day Tour' : (user?.name || 'Driver')}
              </div>
              <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 700 }}>
                {tab === 'settings' ? 'v3.0' : tab === 'history' ? 'Track your past trips' : `${driver?.vehicle_number || 'Setup vehicle'}`}
              </div>
            </div>
          </div>
        </div>

        {driver?.approval_status !== 'approved' && (
          <div className="card" style={{ background: '#fef3c7', borderColor: '#f59e0b', fontSize: 12, fontWeight: 700 }}>
            Admin Approval Status: <span style={{ textTransform: 'uppercase' }}>{driver?.approval_status || 'pending'}</span>. Only admin-approved drivers can accept bookings.
          </div>
        )}

        {error && <div className="card" style={{ background: '#fee2e2', color: '#991b1b', fontSize: 13 }}>{error}</div>}
        {note && <div className="card" style={{ background: '#ecfdf5', color: '#065f46', fontSize: 13 }}>{note}</div>}

        {/* TAB 1: HOME DASHBOARD */}
        {tab === 'home' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <button
              type="button"
              className="btn"
              onClick={toggleOnline}
              style={{ background: driver?.is_online ? '#22c55e' : '#ef4444', color: '#fff' }}
            >
              {driver?.is_online ? s.online : s.offline}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="card" style={{ background: '#FFD000', color: '#171717' }}>
                <div style={{ fontSize: 11, fontWeight: 700 }}>{s.today}</div>
                <div style={{ fontSize: 24, fontWeight: 900 }}>₹{earningsData?.breakdown?.daily ?? 0}</div>
              </div>
              <div className="card" style={{ background: '#171717', color: '#FFD000' }}>
                <div style={{ fontSize: 11, color: '#d1d5db' }}>{s.wallet}</div>
                <div style={{ fontSize: 24, fontWeight: 900 }}>₹{earningsData?.walletBalance ?? driver?.wallet_balance ?? '0.00'}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 11, color: '#6b7280' }}>{s.completed}</div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{driver?.total_trips ?? 0}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 11, color: '#6b7280' }}>{s.rating}</div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{driver?.rating_avg ?? '5.00'} ★</div>
              </div>
            </div>

            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{s.pending} ({openTrips.length})</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>Distance today: {earningsData?.tripWise?.length || 0} trips</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                GPS: {driverLocation.lat.toFixed(4)}, {driverLocation.lng.toFixed(4)}
              </div>
              <button className="btn gold" onClick={() => setTab('requests')}>
                {s.viewRequests} ({openTrips.length})
              </button>
            </div>

            {demandData && (
              <div className="card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>Daily Bonus Target</div>
                  <span style={{ fontSize: 12, fontWeight: 900, color: '#b45309' }}>
                    {demandData.dailyTarget?.completedToday || 0} / {demandData.dailyTarget?.targetTrips || 5} rides → ₹{demandData.dailyTarget?.bonusAmount || 150}
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: '#fef3c7', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, ((demandData.dailyTarget?.completedToday || 0) / (demandData.dailyTarget?.targetTrips || 5)) * 100)}%`,
                      background: '#f59e0b',
                    }}
                  />
                </div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>High-Demand Pickup Zones</div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {(demandData.hotspots || []).map((hs) => (
                    <div key={hs.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 8px', borderRadius: 8, background: '#fffbeb' }}>
                      <b>{hs.name}</b>
                      <span style={{ fontWeight: 800, color: hs.level === 'HIGH' ? '#dc2626' : '#16a34a' }}>{hs.level} • {hs.bonus}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <BusinessAds ads={businessAds} watchUrl={adsWatchUrl()} />
          </div>
        )}

        {/* TAB 2: RIDE REQUESTS */}
        {tab === 'requests' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0 }}>{s.requestTitle}</h3>
            {incoming && !activeTrip ? (
              <div className="card" style={{ border: '2px solid #FFD000', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ background: '#171717', color: '#FFD000', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                    {incoming.trip_type?.toUpperCase() || 'LOCAL'} • {incoming.estimated_km || '2.0'} km
                  </span>
                  <span style={{ fontWeight: 900, fontSize: 13, color: countdown < 10 ? '#dc2626' : '#171717' }}>
                    Expires in {countdown}s
                  </span>
                </div>
                <div style={{ fontWeight: 900, fontSize: 22 }}>₹{incoming.estimated_fare} <span style={{ fontSize: 12, color: '#6b7280' }}>({incoming.payment_method?.toUpperCase()})</span></div>
                <div style={{ fontSize: 13 }}><b>Pickup:</b> {incoming.pickup_address}</div>
                <div style={{ fontSize: 13 }}><b>Drop:</b> {incoming.drop_address}</div>
                {incoming.rider_name && <div style={{ fontSize: 12, color: '#4b5563' }}>Customer: {incoming.rider_name} ({incoming.rider_phone}) • ★ 4.8</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn gold" style={{ flex: 2 }} onClick={() => acceptTrip(incoming.id)}>{s.accept}</button>
                  <button className="btn danger" style={{ flex: 1 }} onClick={() => rejectTrip(incoming.id)}>{s.reject}</button>
                </div>
              </div>
            ) : (
              <div className="card" style={{ color: '#6b7280', textAlign: 'center' }}>
                {activeTrip ? 'You already have an active trip.' : 'No incoming ride requests right now.'}
              </div>
            )}

            {openTrips.map((t) => (
              <div key={t.id} className="card" style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                  <span>₹{t.estimated_fare} • {t.estimated_km} km</span>
                  <span style={{ fontSize: 11, color: '#6b7280' }}>{t.trip_type?.toUpperCase()}</span>
                </div>
                <div style={{ fontSize: 12 }}>{t.pickup_address} → {t.drop_address}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn gold" style={{ flex: 2 }} onClick={() => acceptTrip(t.id)}>Accept</button>
                  <button className="btn outline" style={{ flex: 1 }} onClick={() => rejectTrip(t.id)}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: ACTIVE TRIP MANAGEMENT */}
        {tab === 'trips' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0 }}>{s.tripTitle}</h3>
            {!activeTrip ? (
              <div className="card" style={{ textAlign: 'center', color: '#6b7280' }}>
                {s.noTrip}
              </div>
            ) : (
              <div className="card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 900, fontSize: 16 }}>Status: {activeTrip.status.toUpperCase()}</span>
                  <span style={{ fontWeight: 900, fontSize: 18 }}>₹{activeTrip.estimated_fare}</span>
                </div>
                <LiveMap trip={activeTrip} driverLocation={driverLocation} />
                {distanceKm != null && <div style={{ fontSize: 12, color: '#6b7280' }}>Distance to target: {distanceKm} km</div>}
                <div style={{ fontSize: 13 }}><b>Pickup:</b> {activeTrip.pickup_address}</div>
                <div style={{ fontSize: 13 }}><b>Drop:</b> {activeTrip.drop_address}</div>
                {Array.isArray(activeTrip.stops) && activeTrip.stops.length > 0 && (
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    <b>Stops:</b> {activeTrip.stops.map((st) => st.address).filter(Boolean).join(' → ')}
                  </div>
                )}

                <div style={{ display: 'grid', gap: 8, padding: 10, borderRadius: 12, background: '#f9fafb' }}>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>Chat with Customer</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['On my way', 'Arrived at pickup', 'Please share OTP'].map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await apiRequest(`/trips/${activeTrip.id}/messages`, { method: 'POST', token, body: { text: quick } });
                            if (r.message) setChatMessages((prev) => (prev.some((m) => m.id === r.message.id) ? prev : [...prev, r.message]));
                          } catch {}
                        }}
                        style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 999, border: '1px solid #fde68a', background: '#fffbeb', cursor: 'pointer' }}
                      >
                        {quick}
                      </button>
                    ))}
                  </div>
                  {chatMessages.length > 0 && (
                    <div style={{ maxHeight: 120, overflowY: 'auto', display: 'grid', gap: 4 }}>
                      {chatMessages.map((m) => (
                        <div key={m.id} style={{ textAlign: m.sender_role === 'driver' ? 'right' : 'left', fontSize: 12 }}>
                          <span style={{ display: 'inline-block', padding: '4px 8px', borderRadius: 8, background: m.sender_role === 'driver' ? '#FFD000' : '#e5e7eb', fontWeight: 600 }}>
                            {m.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Message customer..." />
                    <button
                      type="button"
                      className="btn gold"
                      style={{ width: 'auto', padding: '8px 14px' }}
                      onClick={async () => {
                        if (!chatInput.trim()) return;
                        const text = chatInput.trim();
                        setChatInput('');
                        try {
                          const r = await apiRequest(`/trips/${activeTrip.id}/messages`, { method: 'POST', token, body: { text } });
                          if (r.message) setChatMessages((prev) => (prev.some((m) => m.id === r.message.id) ? prev : [...prev, r.message]));
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                    >
                      Send
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <a
                    className="btn outline"
                    style={{ textAlign: 'center', textDecoration: 'none', flex: 1 }}
                    href={`https://www.google.com/maps/dir/?api=1&destination=${activeTrip.pickup_lat},${activeTrip.pickup_lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Navigate Pickup
                  </a>
                  {activeTrip.rider_phone && (
                    <a className="btn dark" style={{ textAlign: 'center', textDecoration: 'none', flex: 1 }} href={`tel:${activeTrip.rider_phone}`}>
                      Call Customer
                    </a>
                  )}
                </div>

                {activeTrip.status === 'accepted' && (
                  <button className="btn dark" onClick={markArrived}>{s.arrived}</button>
                )}

                {['accepted', 'arrived'].includes(activeTrip.status) && (
                  <div style={{ display: 'grid', gap: 8, borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>Ask customer for 6-digit Trip OTP</div>
                    <input
                      className="input"
                      value={rideOtp}
                      onChange={(e) => setRideOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit Trip OTP"
                    />
                    <button className="btn gold" onClick={verifyOtpAndStart}>{s.verify}</button>
                  </div>
                )}

                {activeTrip.status === 'started' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <button className="btn gold" onClick={() => completeTrip('cash')}>{s.cash} (₹{activeTrip.estimated_fare})</button>
                    <button className="btn dark" onClick={() => completeTrip('upi')}>{s.upi} (₹{activeTrip.estimated_fare})</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EARNINGS & PAYOUTS */}
        {tab === 'earnings' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0 }}>Driver Earnings & Wallet</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <div className="card"><div style={{ fontSize: 10, color: '#6b7280' }}>Daily</div><div style={{ fontWeight: 900 }}>₹{earningsData?.breakdown?.daily ?? 0}</div></div>
              <div className="card"><div style={{ fontSize: 10, color: '#6b7280' }}>Weekly</div><div style={{ fontWeight: 900 }}>₹{earningsData?.breakdown?.weekly ?? 0}</div></div>
              <div className="card"><div style={{ fontSize: 10, color: '#6b7280' }}>Monthly</div><div style={{ fontWeight: 900 }}>₹{earningsData?.breakdown?.monthly ?? 0}</div></div>
            </div>

            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Wallet Balance</span><b>₹{earningsData?.walletBalance ?? '0.00'}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Platform Commission Due</span><b>₹{earningsData?.commissionBalanceDue ?? '0.00'}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                <span>Bonus Incentives</span><b>₹{earningsData?.breakdown?.incentives ?? 0}</b>
              </div>
            </div>

            <form onSubmit={requestWithdrawal} className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>Request Withdrawal to Bank / UPI</div>
              <input className="input" type="number" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="Amount (₹)" />
              <button type="submit" className="btn gold">Withdraw to {upiId || 'UPI'}</button>
            </form>

            {earningsData?.tripWise?.length > 0 && (
              <div className="card" style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>Trip-wise Earnings</div>
                {earningsData.tripWise.map((t) => (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, borderBottom: '1px solid #f3f4f6', paddingBottom: 4 }}>
                    <span>{t.pickupAddress} → {t.dropAddress}</span>
                    <b>₹{t.net}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {['all', 'completed', 'cancelled'].map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`btn ${historyFilter === id ? 'dark' : 'outline'}`}
                  style={{ width: 'auto', padding: '7px 14px' }}
                  onClick={() => setHistoryFilter(id)}
                >
                  {id[0].toUpperCase() + id.slice(1)}
                </button>
              ))}
            </div>
            <div className="card" style={{ background: '#171717', color: '#fff', display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12, color: '#d1d5db' }}>Total Trips</div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{tripHistory.filter((t) => t.status === 'completed').length}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, color: '#d1d5db' }}>Total Earnings</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#FFD000' }}>
                  ₹{tripHistory.filter((t) => t.status === 'completed').reduce((sum, t) => sum + Number(t.final_fare || t.estimated_fare || 0), 0).toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: 11, color: '#d1d5db' }}>for driver {user?.name || 'TN RIDE'}</div>
              </div>
            </div>
            {tripHistory.filter((t) => historyFilter === 'all' || t.status === historyFilter).length === 0 ? (
              <div className="card" style={{ color: '#6b7280' }}>No trips yet.</div>
            ) : (
              tripHistory
                .filter((t) => historyFilter === 'all' || t.status === historyFilter)
                .map((t) => (
                  <div key={t.id} className="card" style={{ display: 'grid', gap: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#6b7280' }}>{formatTripDate(t.created_at || t.completed_at)}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                        <div><b>{t.pickup_address}</b><div style={{ color: '#6b7280' }}>{vehicleModel || t.vehicle_type || 'Car'}</div></div>
                        <div><b>{t.drop_address}</b><div style={{ color: '#6b7280' }}>{vehicleNumber || t.vehicle_number || ''}</div></div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 900 }}>₹{t.final_fare || t.estimated_fare}</div>
                        <span style={{ background: t.status === 'cancelled' ? '#fee2e2' : '#dcfce7', color: t.status === 'cancelled' ? '#991b1b' : '#166534', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>{t.status}</span>
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>Trip ID: {String(t.id).slice(0, 8).toUpperCase()} • {t.estimated_km || '-'} km{t.status === 'cancelled' ? ' • Cancelled by driver' : ''}</div>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#9ca3af' }}>ACCOUNT</div>
            <div className="drv-settings-group">
              <button type="button" className="drv-settings-row" onClick={() => { setProfileEditing(true); setTab('profile'); }}>
                <div><b>Edit Profile</b><span>Manage your personal details</span></div>
              </button>
              <button type="button" className="drv-settings-row" onClick={() => { setProfileEditing(true); setTab('profile'); }}>
                <div><b>My Vehicles</b><span>{vehicleModel || vehicleType} • {vehicleNumber || 'Add vehicle number'}</span></div>
              </button>
              <button type="button" className="drv-settings-row" onClick={() => { setProfileEditing(true); setTab('profile'); }}>
                <div><b>Documents</b><span>Licence, RC, Insurance</span></div>
              </button>
            </div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#9ca3af' }}>WALLET AND OFFERS</div>
            <div className="drv-settings-group">
              <button type="button" className="drv-settings-row" onClick={() => setTab('home')}>
                <div><b>TN RIDE Wallet Balance</b><span>Available earnings</span></div>
                <b>₹{earningsData?.walletBalance ?? driver?.wallet_balance ?? '0.00'}</b>
              </button>
              <button type="button" className="drv-settings-row" onClick={() => setTab('history')}>
                <div><b>My Trips</b><span>Download trip invoices</span></div>
              </button>
            </div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#9ca3af' }}>DRIVER OPTIONS</div>
            <div className="drv-settings-group">
              <button type="button" className="drv-settings-row" onClick={() => setTab('tour')}>
                <div><b>Outstation Districts</b><span>Choose districts for 1 Day Tour trips</span></div>
              </button>
            </div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#9ca3af' }}>SAFETY AND PRIVACY</div>
            <div className="drv-settings-group">
              <a href="tel:112" className="drv-settings-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div><b>SOS Emergency Button</b><span>Call 112 for urgent help</span></div>
              </a>
            </div>
            <button type="button" className="btn danger" onClick={logout}>{s.logout}</button>
            <div style={{ textAlign: 'center', fontSize: 12, color: '#6b7280' }}>TN RIDE • Drive Safe, Travel Happy</div>
          </div>
        )}

        {tab === 'tour' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ background: '#111827', color: '#fff', borderRadius: 18, padding: 16 }}>
              <div style={{ fontWeight: 900, fontSize: 22 }}>All 38 Districts</div>
              <div style={{ color: '#facc15', fontWeight: 800, marginTop: 4 }}>ஒரு நாள் சுற்றுலா</div>
            </div>
            <input className="input" value={tourQuery} onChange={(e) => setTourQuery(e.target.value)} placeholder="Search district" />
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13 }}>
              <span>All Districts</span>
              <span>38 / 38 Districts Available</span>
            </div>
            <div className="drv-tour-grid">
              {TN_DISTRICTS.filter((d) => {
                const q = tourQuery.trim().toLowerCase();
                if (!q) return true;
                return d.name.toLowerCase().includes(q) || d.nameTa.includes(tourQuery.trim()) || d.tagline.toLowerCase().includes(q);
              }).map((district) => (
                <div key={district.id} className="drv-tour-card">
                  <img src={district.photo} alt={district.name} />
                  <div style={{ padding: 10, display: 'grid', gap: 6 }}>
                    <div style={{ fontWeight: 900 }}>{lang === 'ta' ? district.nameTa : district.name}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{district.tagline}</div>
                    <button type="button" className="btn gold" style={{ padding: '8px 10px', fontSize: 12 }} onClick={() => { setDriverMode('outstation'); setTab('home'); setNote(`1 Day Tour district: ${district.name}`); }}>
                      1 Day Tour
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: PROFILE & KYC DOCUMENTS */}
        {tab === 'profile' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' }}>
              <div style={{ width: 96, height: 96, borderRadius: '50%', border: '3px solid #facc15', overflow: 'hidden', display: 'grid', placeItems: 'center', background: '#fef08a', fontWeight: 900, fontSize: 32 }}>
                {(user?.name || 'D')[0].toUpperCase()}
              </div>
              <div style={{ fontWeight: 900, fontSize: 26 }}>{user?.name || 'Driver'}</div>
              <div style={{ fontSize: 13, color: '#6b7280' }}>+91 {user?.phone || phone}</div>
              <div style={{ fontSize: 13, fontWeight: 800 }}>★ {driver?.rating_avg || driver?.rating || '4.8'} · Driver Since 2023</div>
            </div>
            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800 }}>I am</div>
              <div className="drv-role-toggle">
                <button type="button" onClick={() => { window.location.href = window.location.origin; }}>Customer</button>
                <button type="button" className="active">Driver</button>
              </div>
            </div>
            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800 }}>Driver Status</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>Manage your availability</div>
              <div className="drv-status-grid">
                {[
                  { id: 'available', label: 'Available', active: Boolean(driver?.is_online) && !activeTrip && driverMode !== 'outstation' },
                  { id: 'ontrip', label: 'On Trip', active: Boolean(activeTrip) },
                  { id: 'outstation', label: 'Outstation', active: driverMode === 'outstation' && Boolean(driver?.is_online) && !activeTrip },
                  { id: 'offline', label: 'Offline', active: !driver?.is_online },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={item.active ? 'active' : ''}
                    onClick={() => {
                      if (item.id === 'available') {
                        setDriverMode('available');
                        if (!driver?.is_online) toggleOnline();
                      }
                      if (item.id === 'outstation') {
                        setDriverMode('outstation');
                        if (!driver?.is_online) toggleOnline();
                      }
                      if (item.id === 'offline' && driver?.is_online) {
                        setDriverMode('offline');
                        toggleOnline();
                      }
                      if (item.id === 'ontrip') setTab('trips');
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="card" style={{ display: 'grid', gridTemplateColumns: '88px 1fr auto', gap: 10, alignItems: 'center' }}>
              <img src={`vehicles/${['mini', 'sedan', 'suv'].includes(vehicleType) ? 'sedan' : vehicleType === 'auto' ? 'auto' : 'tempo'}.jpg`} alt="Vehicle" style={{ width: 88, height: 58, objectFit: 'cover', borderRadius: 10 }} />
              <div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>{vehicleType === 'auto' ? 'Auto' : ['tempo', 'van'].includes(vehicleType) ? 'Goods Vehicle' : 'Car'}</div>
                <div style={{ fontWeight: 900 }}>{vehicleModel || vehicleType}</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Vehicle Number {vehicleNumber || '---- ----'}</div>
                <div style={{ fontSize: 12, color: licenseNumber ? '#16a34a' : '#b45309', fontWeight: 800 }}>{licenseNumber ? 'Licence Verified' : 'Add licence'}</div>
              </div>
              <button type="button" onClick={() => setProfileEditing(true)} style={{ border: 'none', background: 'transparent', fontSize: 20, cursor: 'pointer' }}>›</button>
            </div>
            <div className="card" style={{ background: '#111827', color: '#fff', display: 'grid', gap: 4 }}>
              <div style={{ fontSize: 12, color: '#d1d5db' }}>Monthly Plan</div>
              <div style={{ fontWeight: 900, fontSize: 20 }}>₹99 Only / Month</div>
              <div style={{ fontSize: 12, color: '#facc15' }}>No Commission • Unlimited Trips</div>
            </div>
            <button type="button" className="btn gold" onClick={() => setProfileEditing((v) => !v)}>Edit Profile</button>
            {profileEditing && (
            <>
            <h3 style={{ margin: 0 }}>{s.profile}</h3>
            {expiringDocs.length > 0 && (
              <div className="card" style={{ background: '#fef3c7', fontSize: 12, fontWeight: 700 }}>
                {s.expiry}: {expiringDocs.map((d) => d.doc_type.toUpperCase()).join(', ')}
              </div>
            )}
            <form onSubmit={saveProfile} className="card" style={{ display: 'grid', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Vehicle Category
                <select className="input" style={{ marginTop: 4 }} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                  <option value="auto">Auto</option>
                  <option value="mini">Mini Car</option>
                  <option value="sedan">Sedan</option>
                  <option value="suv">SUV</option>
                  <option value="van">Van</option>
                  <option value="tempo">Tempo / Bus</option>
                </select>
              </label>
              <input className="input" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="Vehicle Number (e.g. TN-24-AB-1042)" />
              <input className="input" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} placeholder="Vehicle Model (e.g. Swift Dzire)" />
              <input className="input" type="number" value={seatingCapacity} onChange={(e) => setSeatingCapacity(e.target.value)} placeholder="Seating Capacity" />
              <input className="input" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driving Licence Number" />
              <input className="input" value={govIdNumber} onChange={(e) => setGovIdNumber(e.target.value)} placeholder="Government ID / Aadhaar" />
              <input className="input" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} placeholder="Bank Account Number" />
              <input className="input" value={ifscCode} onChange={(e) => setIfscCode(e.target.value)} placeholder="IFSC Code" />
              <input className="input" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="UPI ID" />
              <button type="submit" className="btn gold">Save Driver & Vehicle Details</button>
            </form>

            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>Upload KYC Documents</div>
              <select className="input" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="dl">Driving Licence</option>
                <option value="rc">Vehicle RC</option>
                <option value="insurance">Vehicle Insurance</option>
                <option value="fitness">Fitness / Permit</option>
                <option value="gov_id">Government ID</option>
                <option value="photo">Profile Photo</option>
              </select>
              <input type="file" onChange={uploadDocument} />
              {documents.map((d) => (
                <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, background: '#f9fafb', padding: '6px 10px', borderRadius: 8 }}>
                  <span>{d.doc_type.toUpperCase()}</span>
                  <span style={{ fontWeight: 700, color: d.status === 'approved' ? '#16a34a' : '#d97706' }}>{d.status.toUpperCase()}</span>
                </div>
              ))}
            </div>

            <SocialLinks social={socialConfig} setupUrl={setupSocialUrl()} />
            <a href="tel:112" className="btn outline" style={{ textAlign: 'center', textDecoration: 'none' }}>{s.support} • 112</a>
            <button onClick={logout} className="btn danger">{s.logout}</button>
            </>
            )}
          </div>
        )}
      </div>

      {/* Full-screen incoming ride alert overlay */}
      {incoming && !activeTrip && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2000,
            background: 'rgba(17, 24, 39, 0.94)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: 420, border: '3px solid #FFD000', display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ background: '#FFD000', color: '#171717', padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 900 }}>
                NEW RIDE REQUEST
              </span>
              <span style={{ fontWeight: 900, fontSize: 16, color: countdown < 6 ? '#dc2626' : '#171717' }}>
                {countdown}s
              </span>
            </div>
            <div style={{ fontWeight: 900, fontSize: 28 }}>
              ₹{incoming.estimated_fare}{' '}
              <span style={{ fontSize: 13, color: '#6b7280' }}>
                • {incoming.estimated_km || '2.0'} km ({incoming.payment_method?.toUpperCase()})
              </span>
            </div>
            <div style={{ fontSize: 14 }}><b>Pickup:</b> {incoming.pickup_address}</div>
            <div style={{ fontSize: 14 }}><b>Drop:</b> {incoming.drop_address}</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button className="btn gold" style={{ flex: 2, padding: '14px 16px', fontSize: 16 }} onClick={() => acceptTrip(incoming.id)}>
                {s.accept}
              </button>
              <button className="btn danger" style={{ flex: 1, padding: '14px 12px', fontSize: 15 }} onClick={() => rejectTrip(incoming.id)}>
                {s.reject}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation (5 Tabs) */}
      <nav className="bottom-nav">
        {[
          { id: 'history', label: 'History' },
          { id: 'settings', label: 'Settings' },
          { id: 'home', label: s.home },
          { id: 'tour', label: 'One Day Tour' },
          { id: 'profile', label: s.profile },
        ].map((item) => (
          <button key={item.id} onClick={() => setTab(item.id)} className={`nav-btn ${tab === item.id ? 'active' : ''} ${item.id === 'home' ? 'home-fab' : ''}`}>
            {item.id === 'home' ? <span className="nav-home">⌂</span> : null}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
