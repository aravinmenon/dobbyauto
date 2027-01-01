import React, { useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  CheckCircle2,
  Crosshair,
  FileText,
  Headphones,
  History,
  Home,
  Mail,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Settings,
  Share2,
  ShieldAlert,
  Star,
  Tag,
  Car,
  User,
} from 'lucide-react';
import { apiRequest, SOCKET_URL, apkDownloadUrl, setupSocialUrl, adsWatchUrl, whatsappLinkUrl, emailSetupUrl } from './api';
import { STRINGS } from './i18n';
import BookingMap from './components/BookingMap';
import LocationSearch from './components/LocationSearch';
import { TnRideLogo, VehicleIllustration } from './components/TnRideLogo';
import { SocialLinks, shareRideToSocial, shareRideOnFacebook, copyRideForInstagram } from './components/SocialLinks';
import { BusinessAds } from './components/BusinessAds';
import { TN_DISTRICTS } from './data/tnDistricts';

const VEHICLES = [
  { id: 'auto', label: 'Auto', sub: '₹40+', capacity: '3 Seater' },
  { id: 'mini', label: 'Mini Car', sub: '₹199+', capacity: '4 Seater' },
  { id: 'sedan', label: 'Sedan', sub: '₹249+', capacity: '4 Seater' },
  { id: 'suv', label: 'SUV', sub: '₹499+', capacity: '6 Seater' },
  { id: 'van', label: 'Van', sub: '₹699+', capacity: '8 Seater' },
  { id: 'tempo', label: 'Tempo', sub: '₹899+', capacity: '12 Seater' },
];

const HOME_VEHICLES = [
  { id: 'auto', label: 'Auto', photo: 'auto' },
  { id: 'sedan', label: 'Car', photo: 'sedan' },
  { id: 'tempo', label: 'Goods Vehicle', photo: 'tempo' },
];

const POPULAR_CITY_IDS = ['chennai', 'coimbatore', 'madurai', 'tiruchirappalli', 'salem'];

function formatTripDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const BOOKING_TYPES = [
  { id: 'local', label: 'Local Ride' },
  { id: 'outstation', label: 'Outstation' },
  { id: 'oneway', label: 'One-Way' },
  { id: 'roundtrip', label: 'Round Trip' },
  { id: 'rental', label: 'Hourly Rental' },
  { id: 'airport', label: 'Airport' },
  { id: 'scheduled', label: 'Scheduled' },
];

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('dobby_lang') || 'en');
  const [token, setToken] = useState(() => localStorage.getItem('dobby_cust_token') || '');
  const [authStep, setAuthStep] = useState(() => (localStorage.getItem('dobby_cust_token') ? 'done' : 'phone')); // phone | otp | profile
  const [navTab, setNavTab] = useState('home'); // home | trips | history | settings | tour | support | profile
  const [bookingStep, setBookingStep] = useState('home'); // home | review

  const [phone, setPhone] = useState(() => localStorage.getItem('dobby_last_phone') || '');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [otpBanner, setOtpBanner] = useState('');
  const [driverNotifyNote, setDriverNotifyNote] = useState('');
  const otpRefs = [useRef(), useRef(), useRef(), useRef()];
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [landmarks, setLandmarks] = useState([]);
  const [vehicleType, setVehicleType] = useState('auto');
  const [pickup, setPickup] = useState({ lat: 12.4231, lng: 78.2169, address: 'Kaveripattinam Bus Stand' });
  const [drop, setDrop] = useState({ lat: 12.4292, lng: 78.2175, address: 'Krishnagiri Road Junction' });
  const [stops, setStops] = useState([]);
  const [noDriverFound, setNoDriverFound] = useState(false);
  const [loginMode, setLoginMode] = useState('otp'); // password | otp | forgot
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [profileNewPhone, setProfileNewPhone] = useState('');
  const [profilePhoneOtp, setProfilePhoneOtp] = useState('');
  const [profileOtpNote, setProfileOtpNote] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [razorpayData, setRazorpayData] = useState(null);
  const [razorpayStatus, setRazorpayStatus] = useState('pending');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [activePlaceField, setActivePlaceField] = useState('pickup');
  const [mapPickMode, setMapPickMode] = useState(false);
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
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [tripType, setTripType] = useState('local');
  const [rideWhen, setRideWhen] = useState('now');
  const [scheduledAt, setScheduledAt] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [bookFor, setBookFor] = useState('myself');
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [passengerCount, setPassengerCount] = useState(1);
  const [goodsDetails, setGoodsDetails] = useState('');
  const [vehicleFares, setVehicleFares] = useState({});
  const [vehicleEstimates, setVehicleEstimates] = useState({});
  const [fareLoading, setFareLoading] = useState(false);

  const [showSplash, setShowSplash] = useState(true);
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
  const [homeData, setHomeData] = useState({ cities: [], travelPackages: [], banners: [], coupons: [], ads: [] });
  const [showAllVehicles, setShowAllVehicles] = useState(false);
  const [showMoreRideOptions, setShowMoreRideOptions] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [tourQuery, setTourQuery] = useState('');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('dobby_dark') === '1');
  const [notifyOn, setNotifyOn] = useState(() => localStorage.getItem('dobby_notify') !== '0');
  const [locationOn, setLocationOn] = useState(() => localStorage.getItem('dobby_location') !== '0');
  const [liveShareOn, setLiveShareOn] = useState(() => localStorage.getItem('dobby_liveshare') !== '0');
  const [profileEditing, setProfileEditing] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [invoiceModal, setInvoiceModal] = useState(null);
  const [favourites, setFavourites] = useState([]);
  const [favoriteDrivers, setFavoriteDrivers] = useState([]);
  const [preferredDriverId, setPreferredDriverId] = useState('');
  const [supportCategory, setSupportCategory] = useState('booking');
  const [supportText, setSupportText] = useState('');
  const [rentalHours, setRentalHours] = useState(4);
  const [favLabel, setFavLabel] = useState('Home');

  const s = STRINGS[lang];

  const switchLang = async (next) => {
    setLang(next);
    localStorage.setItem('dobby_lang', next);
    if (token) {
      await apiRequest('/auth/language', { method: 'PATCH', token, body: { language: next } }).catch(() => { });
    }
  };

  const refreshAll = useCallback(async () => {
    if (!token) return;
    try {
      const [meRes, activeRes, histRes, notifRes, favRes, favDrvRes] = await Promise.all([
        apiRequest('/auth/me', { token }),
        apiRequest('/trips/active', { token }),
        apiRequest('/trips/history', { token }),
        apiRequest('/auth/notifications', { token }).catch(() => ({ notifications: [] })),
        apiRequest('/auth/favourites', { token }).catch(() => ({ favourites: [] })),
        apiRequest('/auth/favorite-drivers', { token }).catch(() => ({ drivers: [] })),
      ]);
      setFavourites(favRes.favourites || []);
      setFavoriteDrivers(favDrvRes.drivers || []);
      setNotifications(notifRes.notifications || []);
      setUser(meRes.user);
      if (meRes.user.name && meRes.user.name !== 'User' && meRes.user.name !== 'Rider') {
        setName(meRes.user.name);
      }
      if (meRes.user.email) setEmail(meRes.user.email);
      if (meRes.user.emergency_contact) setEmergencyContact(meRes.user.emergency_contact);
      setActiveTrip(activeRes.trip);
      activeTripRef.current = activeRes.trip;
      setHistory(histRes.trips || []);
      if (!activeRes.trip) {
        setDriverLocation(null);
        setLiveTrack(null);
      }
    } catch (err) {
      if (err.message.toLowerCase().includes('token') || err.message.toLowerCase().includes('not found')) {
        localStorage.removeItem('dobby_cust_token');
        setToken('');
        setAuthStep('phone');
      }
    }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(() => setShowSplash(false), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    localStorage.setItem('dobby_dark', darkMode ? '1' : '0');
    document.body.classList.toggle('tn-dark', darkMode);
    localStorage.setItem('dobby_notify', notifyOn ? '1' : '0');
    localStorage.setItem('dobby_location', locationOn ? '1' : '0');
    localStorage.setItem('dobby_liveshare', liveShareOn ? '1' : '0');
  }, [darkMode, notifyOn, locationOn, liveShareOn]);

  useEffect(() => {
    apiRequest('/landmarks')
      .then((res) => setLandmarks(res.landmarks || []))
      .catch(() => { });
    apiRequest('/public/home-data')
      .then((res) => {
        setHomeData(res);
        if (localStorage.getItem('dobby_dark') === null && res?.appConfig?.themeMode) {
          setDarkMode(res.appConfig.themeMode === 'dark');
        }
      })
      .catch(() => { });
    apiRequest('/auth/social-config')
      .then((res) => setSocialConfig(res))
      .catch(() => { });
  }, []);

  // Push browser/WebView history state so Back navigates to previous screen instead of closing app
  const backHandlerRef = useRef(null);
  backHandlerRef.current = () => {
    if (invoiceModal) { setInvoiceModal(null); return true; }
    if (socialPrompt) { setSocialPrompt(null); return true; }
    if (authStep === 'otp') { setAuthStep('phone'); return true; }
    if (authStep === 'credentials' || authStep === 'profile') { setAuthStep('done'); return true; }
    if (bookingStep === 'review') { setBookingStep('home'); return true; }
    if (navTab !== 'home') { setNavTab('home'); return true; }
    return false;
  };

  useEffect(() => {
    const screenKey = invoiceModal
      ? 'invoice'
      : socialPrompt
        ? 'social'
        : authStep !== 'done' && authStep !== 'phone'
          ? `auth:${authStep}`
          : bookingStep === 'review'
            ? 'review'
            : navTab !== 'home'
              ? `tab:${navTab}`
              : 'root';
    if (screenKey !== 'root' && window.history.state?.tnScreen !== screenKey) {
      window.history.pushState({ tnScreen: screenKey }, '');
    }
  }, [invoiceModal, socialPrompt, authStep, bookingStep, navTab]);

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
    if (!token || !pickup.lat || !drop.lat) return undefined;
    const handle = setTimeout(async () => {
      setFareLoading(true);
      const nextFares = {};
      const nextEstimates = {};
      await Promise.all(
        VEHICLES.map(async (vehicle) => {
          try {
            const res = await apiRequest('/trips/estimate', {
              method: 'POST',
              token,
              body: {
                pickupLat: pickup.lat,
                pickupLng: pickup.lng,
                dropLat: drop.lat,
                dropLng: drop.lng,
                stops: stops.filter((st) => st.lat && st.lng),
                vehicleType: vehicle.id,
                tripType,
                rentalHours,
              },
            });
            nextFares[vehicle.id] = res.estimatedFare;
            nextEstimates[vehicle.id] = res;
          } catch {
            nextFares[vehicle.id] = null;
            nextEstimates[vehicle.id] = null;
          }
        })
      );
      setVehicleFares(nextFares);
      setVehicleEstimates(nextEstimates);
      setFareLoading(false);
    }, 400);
    return () => clearTimeout(handle);
  }, [token, pickup.lat, pickup.lng, drop.lat, drop.lng, stops, tripType, rentalHours]);

  useEffect(() => {
    if (!token) return;
    refreshAll();
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('trip:status_changed', (payload) => {
      setNoDriverFound(false);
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
    socket.on('trip:no_driver', (payload) => {
      if (!activeTripRef.current || activeTripRef.current.id === payload?.tripId) {
        setNoDriverFound(true);
        setDriverNotifyNote(payload?.message || 'No drivers found nearby. Tap Retry to search again.');
      }
    });
    socket.on('trip:payment_updated', (payload) => {
      if (payload?.paymentStatus) {
        setRazorpayStatus(payload.paymentStatus);
      }
    });
    const timer = setInterval(refreshAll, 5000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, refreshAll]);

  useEffect(() => {
    activeTripRef.current = activeTrip;
    if (!token || !activeTrip?.id) {
      setChatMessages([]);
      return undefined;
    }
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.emit('trip:join', activeTrip.id);
    socket.on('trip:chat_message', (msg) => {
      if (msg?.trip_id === activeTrip.id) {
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    apiRequest(`/trips/${activeTrip.id}/messages`, { token })
      .then((res) => setChatMessages(res.messages || []))
      .catch(() => { });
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

  useEffect(() => {
    if (!token || !completedTrip?.id || paymentMethod === 'cash') {
      setRazorpayData(null);
      return undefined;
    }
    setRazorpayStatus(completedTrip.payment_status || 'pending');
    apiRequest('/payments/razorpay/order', {
      method: 'POST',
      token,
      body: { tripId: completedTrip.id },
    })
      .then((res) => {
        if (res.alreadyPaid) setRazorpayStatus('paid');
        else setRazorpayData(res);
      })
      .catch(() => {});
    return undefined;
  }, [token, completedTrip?.id, paymentMethod]);

  function handleOtpChange(idx, val) {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 3) otpRefs[idx + 1].current?.focus();
  }

  async function requestOtp() {
    setError('');
    setOtpBanner('');
    try {
      const res = await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: { phone, email: email.trim() || undefined },
      });
      const channels = [res.liveSms ? 'SMS' : null, res.liveWhatsApp ? 'WhatsApp' : null, res.liveEmail || res.emailSent ? 'Email' : null].filter(Boolean);
      const baseMsg = channels.length
        ? `OTP sent to +91 ${phone} by ${channels.join(' and ')}`
        : res.message || `OTP sent to +91 ${phone}`;
      setOtpBanner(res.demoOtp ? `${baseMsg} • Demo OTP: ${res.demoOtp}` : baseMsg);
      if (res.demoOtp && !channels.length) {
        setOtpDigits(String(res.demoOtp).slice(0, 4).split(''));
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
      const res = await apiRequest('/auth/common-login', {
        method: 'POST',
        body: { phone, language: lang, otp },
      });
      if (res.role === 'admin') {
        localStorage.setItem('dobby_admin_token', res.token);
        window.location.href = '/admin';
        return;
      }
      if (res.role === 'driver') {
        localStorage.setItem('dobby_drv_token', res.token);
        window.location.href = '/driver';
        return;
      }
      localStorage.setItem('dobby_cust_token', res.token);
      localStorage.setItem('dobby_last_phone', phone);
      setToken(res.token);
      setUser(res.user);
      setName(res.user.name && res.user.name !== 'User' ? res.user.name : '');
      setEmail(res.user.email || '');
      setEmergencyContact(res.user.emergency_contact || '');
      setAuthStep('done');
    } catch (err) {
      setError(err.message);
    }
  }

  async function passwordLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/auth/common-password-login', {
        method: 'POST',
        body: { username: loginUsername.trim(), password: loginPassword },
      });
      if (res.role === 'admin') {
        localStorage.setItem('dobby_admin_token', res.token);
        window.location.href = '/admin';
        return;
      }
      if (res.role === 'driver') {
        localStorage.setItem('dobby_drv_token', res.token);
        window.location.href = '/driver';
        return;
      }
      localStorage.setItem('dobby_cust_token', res.token);
      if (res.user?.phone) localStorage.setItem('dobby_last_phone', res.user.phone);
      setToken(res.token);
      setUser(res.user);
      setName(res.user.name && res.user.name !== 'User' ? res.user.name : '');
      setEmail(res.user.email || '');
      setEmergencyContact(res.user.emergency_contact || '');
      setAuthStep('done');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveCredentials(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/auth/set-credentials', {
        method: 'POST',
        token,
        body: { username: setupUsername.trim(), password: setupPassword },
      });
      localStorage.setItem('dobby_cust_token', res.token);
      setToken(res.token);
      setUser(res.user);
      setSetupPassword('');
      setAuthStep(res.needsProfile || res.user?.needsProfile ? 'profile' : 'done');
    } catch (err) {
      setError(err.message);
    }
  }

  async function completeSocialAuth(payload) {
    setError('');
    try {
      const res = await apiRequest('/auth/social', {
        method: 'POST',
        body: { ...payload, role: 'customer', language: lang },
      });
      localStorage.setItem('dobby_cust_token', res.token);
      if (res.user?.phone) localStorage.setItem('dobby_last_phone', res.user.phone);
      setToken(res.token);
      setUser(res.user);
      setName(res.user.name && res.user.name !== 'User' ? res.user.name : '');
      setEmail(res.user.email || '');
      setEmergencyContact(res.user.emergency_contact || '');
      setSocialPrompt(null);
      setAuthStep('done');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGoogleLogin() {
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
      setSocialPrompt({ provider: 'google', name: 'Aravin', email: 'aravin@gmail.com' });
      return;
    }
    setError('Google login is not configured');
  }

  async function handleFacebookLogin() {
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
      setSocialPrompt({ provider: 'facebook', name: 'Aravin', email: 'aravin@fb.com' });
      return;
    }
    setError('Facebook login is not configured');
  }

  function placeFromResult(place) {
    return {
      lat: Number(place.lat),
      lng: Number(place.lng),
      address: place.address || place.name,
    };
  }

  async function resolveTypedPlace(current) {
    const typed = String(current.address || '').trim();
    if (typed.length < 2) throw new Error('Enter a pickup and drop location');
    const params = new URLSearchParams({
      q: typed,
      lang,
      tripType,
      lat: String(pickup.lat || 12.4231),
      lng: String(pickup.lng || 78.2169),
    });
    const res = await apiRequest(`/places/search?${params.toString()}`);
    const match =
      (res.places || []).find((place) => (place.address || place.name) === typed || place.name === typed) ||
      res.places?.[0];
    if (!match) throw new Error('Choose a place from the suggestions');
    return { ...placeFromResult(match), outsideLocalArea: Boolean(match.outsideLocalArea), distanceKm: match.distanceKm };
  }

  function applyBookingPlace(kind, place) {
    const next = placeFromResult(place);
    if (kind === 'drop') setDrop(next);
    else setPickup(next);
    setEstimate(null);
    if (kind === 'drop' && place.outsideLocalArea && (tripType === 'local' || tripType === 'rental')) {
      setTripType('outstation');
      setNotice(s.switchedOutstation);
    }
  }

  async function applyMapPlace(lat, lng) {
    setError('');
    try {
      const res = await apiRequest(`/places/reverse?lat=${lat}&lng=${lng}&lang=${lang}`);
      const next = placeFromResult({ ...res.place, lat, lng });
      if (activePlaceField === 'drop') setDrop(next);
      else setPickup(next);
      setEstimate(null);
      setMapPickMode(false);
    } catch (err) {
      setError(err.message);
    }
  }

  function useMyLocation() {
    setError('');
    if (!navigator.geolocation) {
      setError('Location is not available on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setActivePlaceField('pickup');
        applyMapPlace(pos.coords.latitude, pos.coords.longitude);
      },
      () => setError('Allow location access to use your current pickup')
    );
  }

  async function saveProfile() {
    setError('');
    try {
      if (String(name || '').trim().length < 2) throw new Error('Enter your full name');
      if (String(phone || '').replace(/\D/g, '').slice(-10).length !== 10) throw new Error('Enter your 10-digit mobile number');
      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        token,
        body: {
          name: name.trim(),
          email,
          phone,
          emergencyContact,
          home: user?.home_address
            ? { address: user.home_address, lat: user.home_lat, lng: user.home_lng }
            : undefined,
          work: user?.work_address
            ? { address: user.work_address, lat: user.work_lat, lng: user.work_lng }
            : undefined,
        },
      });
      setUser(res.user);
      if (res.token) {
        localStorage.setItem('dobby_cust_token', res.token);
        setToken(res.token);
      }
      if (res.user?.phone) {
        setPhone(res.user.phone);
        localStorage.setItem('dobby_last_phone', res.user.phone);
      }
      setAuthStep('done');
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePlace(kind) {
    setError('');
    try {
      const place = kind === 'home' ? pickup : drop;
      const resolved = await resolveTypedPlace(place);
      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        token,
        body: {
          name: user?.name || name,
          email: user?.email || email,
          emergencyContact: user?.emergency_contact || emergencyContact,
          home:
            kind === 'home'
              ? resolved
              : user?.home_address
                ? { address: user.home_address, lat: user.home_lat, lng: user.home_lng }
                : undefined,
          work:
            kind === 'work'
              ? resolved
              : user?.work_address
                ? { address: user.work_address, lat: user.work_lat, lng: user.work_lng }
                : undefined,
        },
      });
      setUser(res.user);
      setNotice(kind === 'home' ? 'Home saved' : 'Work saved');
    } catch (err) {
      setError(err.message);
    }
  }

  function applySavedPlace(kind, target) {
    const address = kind === 'home' ? user?.home_address : user?.work_address;
    const lat = kind === 'home' ? user?.home_lat : user?.work_lat;
    const lng = kind === 'home' ? user?.home_lng : user?.work_lng;
    if (!address || lat == null || lng == null) {
      setError(kind === 'home' ? 'Save Home first from Profile' : 'Save Work first from Profile');
      return;
    }
    const next = { lat: Number(lat), lng: Number(lng), address };
    if (target === 'drop') setDrop(next);
    else setPickup(next);
    setEstimate(null);
  }

  async function checkEstimateAndReview() {
    setError('');
    try {
      if (bookFor === 'someone') {
        if (String(riderName).trim().length < 2) throw new Error('Enter the rider name');
        if (String(riderPhone).replace(/\D/g, '').length < 10) throw new Error('Enter the rider mobile number');
      }
      if (rideWhen === 'later' && !scheduledAt) throw new Error('Choose a schedule time');
      const nextPickup = await resolveTypedPlace(pickup);
      const nextDrop = await resolveTypedPlace(drop);
      setPickup(nextPickup);
      setDrop(nextDrop);
      let bookingTripType = tripType;
      if (nextDrop.outsideLocalArea && (tripType === 'local' || tripType === 'rental')) {
        bookingTripType = 'outstation';
        setTripType('outstation');
        setNotice(s.switchedOutstation);
      }
      const res = await apiRequest('/trips/estimate', {
        method: 'POST',
        token,
        body: {
          pickupLat: nextPickup.lat,
          pickupLng: nextPickup.lng,
          dropLat: nextDrop.lat,
          dropLng: nextDrop.lng,
          stops: stops.filter((st) => st.lat && st.lng),
          vehicleType,
          tripType: bookingTripType,
          rentalHours: bookingTripType === 'rental' ? rentalHours : undefined,
        },
      });
      setEstimate(res);
      setAppliedCoupon(null);
      setBookingStep('review');
    } catch (err) {
      setError(err.message);
    }
  }

  async function applyCouponCode() {
    if (!couponCode.trim() || !estimate) return;
    setError('');
    try {
      const res = await apiRequest('/trips/validate-coupon', {
        method: 'POST',
        token,
        body: { code: couponCode.trim(), fare: estimate.estimatedFare },
      });
      setAppliedCoupon(res);
      setNotice(`Coupon ${res.code} applied! Saved ₹${res.discountAmount}`);
    } catch (err) {
      setAppliedCoupon(null);
      setError(err.message);
    }
  }

  async function openInvoice(tripId) {
    try {
      const res = await apiRequest(`/trips/${tripId}/invoice`, { token });
      setInvoiceModal(res.invoice);
    } catch (err) {
      setError(err.message);
    }
  }

  async function sendInvoice(channel) {
    if (!invoiceModal?.tripId) return;
    setError('');
    const localShare = invoiceModal.share || {};
    try {
      if (channel === 'whatsapp') {
        if (!localShare.whatsappLink) throw new Error('Add your mobile number in Profile to send the bill on WhatsApp');
        window.open(localShare.whatsappLink, '_blank', 'noopener');
      }
      if (channel === 'sms') {
        if (!localShare.smsLink) throw new Error('Add your mobile number in Profile to send the bill by SMS');
        window.location.href = localShare.smsLink;
      }
      if (channel === 'email' && localShare.mailtoLink) {
        window.location.href = localShare.mailtoLink;
        setNotice(s.invoiceEmailReady);
      }
      const res = await apiRequest(`/trips/${invoiceModal.tripId}/invoice/send`, {
        method: 'POST',
        token,
        body: { channels: [channel], email: email || user?.email || invoiceModal.customer?.email || '' },
      });
      const share = res.send?.share || localShare;
      if (channel === 'email') {
        if (res.send?.email?.ok && res.send.email.live) {
          setNotice(s.invoiceEmailed);
        } else if (share.mailtoLink || res.send?.email?.mailtoLink) {
          if (!localShare.mailtoLink) window.location.href = share.mailtoLink || res.send.email.mailtoLink;
          setNotice(s.invoiceEmailReady);
        } else {
          throw new Error(res.send?.email?.error || 'Add your email in Profile to send the bill');
        }
        return;
      }
      setNotice(res.delivered ? s.invoiceSent : s.invoiceShareReady);
    } catch (err) {
      setError(err.message);
    }
  }

  async function bookNow() {
    setError('');
    if (activeTrip) {
      setNavTab('trips');
      setError('You already have an active ride');
      return;
    }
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
          stops: stops.filter((st) => st.lat && st.lng),
          vehicleType,
          tripType,
          paymentMethod,
          couponCode: appliedCoupon?.code || '',
          pickupNote,
          riderName: bookFor === 'someone' ? riderName : user?.name || name,
          riderPhone: bookFor === 'someone' ? riderPhone : user?.phone || phone,
          passengerCount,
          goodsDetails: vehicleType === 'suv' ? goodsDetails : '',
          scheduledAt: rideWhen === 'later' && scheduledAt ? new Date(scheduledAt).toISOString() : '',
          rentalHours: tripType === 'rental' ? rentalHours : undefined,
          preferredDriverId: preferredDriverId || undefined,
        },
      });
      setPreferredDriverId('');
      setActiveTrip(res.trip);
      setNavTab('trips');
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

  async function resendRideOtp() {
    if (!activeTrip) return;
    setError('');
    try {
      const res = await apiRequest(`/trips/${activeTrip.id}/resend-otp`, { method: 'POST', token });
      setActiveTrip(res.trip);
      setNotice(res.message || 'New trip OTP sent');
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
        body: { stars: ratingStars, tipAmount, comment: tipAmount ? `Tip ₹${tipAmount}` : '' },
      }).catch(() => { });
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
    setOtpBanner('');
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

  // SPLASH SCREEN
  if (showSplash) {
    return (
      <div className="tn-shell" style={{ background: '#ffffff', color: '#111827', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
        <TnRideLogo hero />
        <div style={{ fontSize: 12, color: '#6b7280', letterSpacing: 1.5, textTransform: 'uppercase' }}>
          Tamil Nadu Travel Booking
        </div>
      </div>
    );
  }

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
          <div className="tn-auth-box">
            <div style={{ textAlign: 'center' }}>
              <h1 style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>{s.welcomeTitle}</h1>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#eab308' }}>{s.welcomeBrand}</div>
              <p style={{ color: '#6b7280', fontSize: 14, marginTop: 6 }}>{s.welcomeSub}</p>
            </div>

            <div style={{ display: 'flex', gap: 6, background: '#f3f4f6', padding: 4, borderRadius: 12 }}>
              <button
                type="button"
                onClick={() => { setLoginMode('password'); setError(''); }}
                style={{ flex: 1, border: 'none', borderRadius: 10, padding: '8px 10px', fontWeight: 800, fontSize: 13, cursor: 'pointer', background: loginMode === 'password' ? '#FFD000' : 'transparent' }}
              >
                Username & Password
              </button>
              <button
                type="button"
                onClick={() => { setLoginMode('otp'); setError(''); }}
                style={{ flex: 1, border: 'none', borderRadius: 10, padding: '8px 10px', fontWeight: 800, fontSize: 13, cursor: 'pointer', background: loginMode === 'otp' ? '#FFD000' : 'transparent' }}
              >
                Mobile OTP
              </button>
            </div>

            {loginMode === 'password' ? (
              <form onSubmit={passwordLogin} style={{ display: 'grid', gap: 10 }}>
                <input
                  className="tn-input"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Mobile number or username"
                  required
                />
                <input
                  className="tn-input"
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  required
                />
                <button type="submit" className="tn-btn-gold">
                  Login <ArrowRight size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('forgot'); setError(''); }}
                  style={{ border: 'none', background: 'transparent', color: '#b45309', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Forgot password?
                </button>
              </form>
            ) : loginMode === 'forgot' ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <input
                  className="tn-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                />
                <button
                  type="button"
                  className="tn-btn-outline"
                  onClick={async () => {
                    setError('');
                    try {
                      const res = await apiRequest('/auth/send-otp', { method: 'POST', body: { phone } });
                      setOtpBanner(res.demoOtp ? `Reset OTP: ${res.demoOtp}` : 'OTP sent');
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Send Reset OTP
                </button>
                {otpBanner && <div style={{ fontSize: 12, fontWeight: 700, color: '#065f46', background: '#ecfdf5', padding: 8, borderRadius: 10 }}>{otpBanner}</div>}
                <input className="tn-input" value={forgotOtp} onChange={(e) => setForgotOtp(e.target.value)} placeholder="4-digit OTP" />
                <input className="tn-input" type="password" value={forgotNewPassword} onChange={(e) => setForgotNewPassword(e.target.value)} placeholder="New password (min 8 chars)" />
                <button
                  type="button"
                  className="tn-btn-gold"
                  onClick={async () => {
                    setError('');
                    try {
                      await apiRequest('/auth/reset-password', {
                        method: 'POST',
                        body: { phone, otp: forgotOtp, newPassword: forgotNewPassword, role: 'customer' },
                      });
                      setLoginMode('password');
                      setNotice('Password updated. Sign in with your username and new password.');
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
              <>
                <div className="tn-card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px' }}>
                  <span style={{ fontWeight: 800, fontSize: 15 }}>🇮🇳 +91</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                    style={{ border: 'none', outline: 'none', fontSize: 16, fontWeight: 600, flex: 1, background: 'transparent' }}
                  />
                </div>

                <input
                  className="tn-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={s.emailForOtp}
                />

                <button onClick={requestOtp} className="tn-btn-gold">
                  {s.getOtp} <ArrowRight size={18} />
                </button>
              </>
            )}
            <a
              href={whatsappLinkUrl()}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#166534', fontSize: 13, fontWeight: 700, textAlign: 'center' }}
            >
              Link free WhatsApp OTP
            </a>
            <a
              href={emailSetupUrl()}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#1d4ed8', fontSize: 13, fontWeight: 700, textAlign: 'center' }}
            >
              Send free email OTP
            </a>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#9ca3af', fontSize: 12, fontWeight: 600 }}>
              <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
              <span>or continue with</span>
              <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="tn-btn-outline"
                style={{ flex: 1, borderRadius: 12, padding: '10px 12px' }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
                </svg>
                Google
              </button>
              <button
                type="button"
                onClick={handleFacebookLogin}
                style={{
                  flex: 1,
                  border: 'none',
                  borderRadius: 12,
                  padding: '10px 12px',
                  background: '#1877F2',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
                  <path d="M22 12.07C22 6.5 17.52 2 12 2S2 6.5 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.9h-2.34V22c4.78-.75 8.43-4.91 8.43-9.93z" />
                </svg>
                Facebook
              </button>
            </div>

            {socialPrompt && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  completeSocialAuth({
                    provider: socialPrompt.provider,
                    demoProfile: { name: socialPrompt.name, email: socialPrompt.email },
                  });
                }}
                style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 14, background: '#fffbeb', border: '1px solid #fde68a' }}
              >
                <div style={{ fontSize: 12, fontWeight: 800 }}>
                  {socialPrompt.provider === 'google' ? 'Google' : 'Facebook'} Account Sign-In
                </div>
                <input
                  className="tn-input"
                  value={socialPrompt.name}
                  onChange={(e) => setSocialPrompt((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full name"
                  required
                />
                <input
                  className="tn-input"
                  type="email"
                  value={socialPrompt.email}
                  onChange={(e) => setSocialPrompt((p) => ({ ...p, email: e.target.value }))}
                  placeholder="Email address"
                  required
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="tn-btn-gold" style={{ padding: '9px 14px', fontSize: 13 }}>
                    Continue
                  </button>
                  <button type="button" onClick={() => setSocialPrompt(null)} className="tn-btn-outline" style={{ padding: '9px 14px', fontSize: 13 }}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {!window.Capacitor?.isNativePlatform?.() && (
              <a
                href={apkDownloadUrl('customer')}
                className="tn-btn-outline"
                style={{ textAlign: 'center', textDecoration: 'none', fontWeight: 800 }}
              >
                {s.downloadApk}
              </a>
            )}
            <BusinessAds ads={homeData.ads} title={s.businessAds} watchUrl={adsWatchUrl()} watchLabel={s.watchSocialAds} lang={lang} />
            <SocialLinks social={socialConfig} setupUrl={setupSocialUrl()} title={s.followTnRide} howTo={s.howToSocial} />
          </div>
        ) : (
          <form onSubmit={verifyOtpAndLogin} className="tn-auth-box" style={{ textAlign: 'center' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900 }}>{s.verifyTitle}</h1>
              <p style={{ color: '#6b7280', fontSize: 13 }}>{s.verifySub} <b>+91 {phone}</b></p>
              {otpBanner && (
                <p style={{ marginTop: 10, background: '#ecfdf5', color: '#065f46', padding: 10, borderRadius: 12, fontSize: 13, fontWeight: 700 }}>
                  {otpBanner}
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

            <button type="button" onClick={requestOtp} style={{ border: 'none', background: 'transparent', color: '#111827', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
              {s.resendOtp}
            </button>
            <button type="button" onClick={() => setAuthStep('phone')} style={{ border: 'none', background: 'transparent', color: '#111827', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
              {s.changeNumber}
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', fontSize: 11, color: '#6b7280', paddingBottom: 8, display: 'grid', gap: 6 }}>
          <div>
            By continuing, you agree to our <b>Terms of Service</b> and <b>Privacy Policy</b>
          </div>
          {!window.Capacitor?.isNativePlatform?.() && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 14, fontWeight: 700 }}>
              <a href="/driver" style={{ color: '#111827', textDecoration: 'underline' }}>Driver Login</a>
              <a href="/admin" style={{ color: '#111827', textDecoration: 'underline' }}>Admin Login</a>
            </div>
          )}
        </div>
      </div>
    );
  }

  // FIRST-TIME CREDENTIALS SETUP
  if (authStep === 'credentials') {
    return (
      <div className="tn-shell" style={{ padding: 20, justifyContent: 'space-between' }}>
        <TnRideLogo />
        <form onSubmit={saveCredentials} className="tn-auth-box">
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>Set username and password</h1>
            <p style={{ color: '#6b7280', fontSize: 13 }}>Use these to sign in quickly next time.</p>
          </div>
          {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}
          <label style={{ fontSize: 12, fontWeight: 700 }}>
            Username
            <input
              className="tn-input"
              style={{ marginTop: 4 }}
              value={setupUsername}
              onChange={(e) => setSetupUsername(e.target.value)}
              placeholder="e.g. aravin_tn"
              required
            />
          </label>
          <label style={{ fontSize: 12, fontWeight: 700 }}>
            Password (min 8 characters)
            <input
              className="tn-input"
              style={{ marginTop: 4 }}
              type="password"
              value={setupPassword}
              onChange={(e) => setSetupPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
            />
          </label>
          <button type="submit" className="tn-btn-gold">
            Save & Continue <ArrowRight size={18} />
          </button>
        </form>
        <div />
      </div>
    );
  }

  // PROFILE SETUP STEP (Page 5)
  if (authStep === 'profile') {
    return (
      <div className="tn-shell" style={{ padding: 20, justifyContent: 'space-between' }}>
        <TnRideLogo />
        <div className="tn-auth-box">
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 900 }}>{s.setupTitle}</h1>
            <p style={{ color: '#6b7280', fontSize: 13 }}>{s.setupSub}</p>
          </div>
          {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}
          <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.fullName}
              <input className="tn-input" style={{ marginTop: 4 }} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Mobile number
              <input className="tn-input" style={{ marginTop: 4 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.emailOpt}
              <input className="tn-input" style={{ marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.emergencyOpt}
              <input className="tn-input" style={{ marginTop: 4 }} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="10-digit mobile" />
            </label>
          </div>
          <button onClick={saveProfile} className="tn-btn-gold">
            {s.continueBtn} <ArrowRight size={18} />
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
        {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}
        {notice && <div style={{ background: '#dcfce7', color: '#166534', padding: 10, borderRadius: 12, fontSize: 13 }}>{notice}</div>}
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
          {completedTrip.driver_id && (
            <button
              type="button"
              className="tn-btn-outline"
              style={{ marginTop: 10, fontSize: 12, padding: '8px 12px' }}
              onClick={async () => {
                await apiRequest('/auth/favorite-drivers', {
                  method: 'POST',
                  token,
                  body: { driverId: completedTrip.driver_id },
                }).catch(() => {});
                refreshAll();
              }}
            >
              {favoriteDrivers.some((d) => d.driverId === completedTrip.driver_id)
                ? '★ Saved as Favorite Driver'
                : '☆ Save Same Driver for Next Ride'}
            </button>
          )}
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
          {paymentMethod !== 'cash' && (
            <div style={{ textAlign: 'center', padding: 12, borderRadius: 12, background: '#fffbeb', border: '1px solid #fde68a', display: 'grid', gap: 8, justifyItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 12 }}>
                Razorpay Online / UPI Payment • Status:{' '}
                <span style={{ color: razorpayStatus === 'paid' ? '#16a34a' : razorpayStatus === 'failed' ? '#dc2626' : '#b45309' }}>
                  {String(razorpayStatus || 'pending').toUpperCase()}
                </span>
              </div>
              {razorpayData?.qr?.image_url && razorpayStatus !== 'paid' && (
                <img src={razorpayData.qr.image_url} alt="Razorpay UPI QR" width={150} height={150} style={{ borderRadius: 10, background: '#fff', padding: 4 }} />
              )}
              {razorpayStatus !== 'paid' && razorpayData?.order && (
                <button
                  type="button"
                  className="tn-btn-outline"
                  style={{ width: 'auto', padding: '7px 14px', fontSize: 12 }}
                  onClick={() => {
                    if (razorpayData.demoMode) {
                      setNotice('Razorpay live keys not set; configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET for live checkout.');
                      return;
                    }
                    const openCheckout = () => {
                      const rzp = new window.Razorpay({
                        key: razorpayData.keyId,
                        amount: razorpayData.amountPaise,
                        currency: 'INR',
                        name: 'TN Ride',
                        description: `Trip ${completedTrip.id?.slice(0, 8) || ''}`,
                        order_id: razorpayData.order.id,
                        prefill: razorpayData.prefill,
                        handler: async (resp) => {
                          try {
                            await apiRequest('/payments/razorpay/verify', {
                              method: 'POST',
                              token,
                              body: { tripId: completedTrip.id, ...resp },
                            });
                            setRazorpayStatus('paid');
                            setNotice('Payment verified via Razorpay!');
                          } catch (err) {
                            setError(err.message);
                          }
                        },
                      });
                      rzp.open();
                    };
                    if (window.Razorpay) return openCheckout();
                    const sEl = document.createElement('script');
                    sEl.src = 'https://checkout.razorpay.com/v1/checkout.js';
                    sEl.onload = openCheckout;
                    document.head.appendChild(sEl);
                  }}
                >
                  Pay ₹{razorpayData.amount} via Razorpay
                </button>
              )}
            </div>
          )}
        </div>

        <button type="button" onClick={() => openInvoice(completedTrip.id)} className="tn-btn-outline">
          <FileText size={16} /> {s.viewInvoice}
        </button>
        <button onClick={finishCompletedTrip} className="tn-btn-gold">
          Pay ₹{totalPayable} <ArrowRight size={18} />
        </button>
        {invoiceModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
            <div className="tn-card" style={{ width: '100%', maxWidth: 400, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #FFD000', paddingBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>TN RIDE INVOICE</div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>{invoiceModal.invoiceNumber}</div>
                </div>
                <button onClick={() => setInvoiceModal(null)} className="tn-btn-outline" style={{ padding: '4px 10px' }}>Close</button>
              </div>
              <div style={{ fontSize: 12, display: 'grid', gap: 4 }}>
                <div><b>From:</b> {invoiceModal.pickupAddress}</div>
                <div><b>To:</b> {invoiceModal.dropAddress}</div>
                <div><b>Total:</b> ₹{invoiceModal.total}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <button type="button" onClick={() => sendInvoice('email')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                  <Mail size={14} /> {s.sendEmailBill}
                </button>
                <button type="button" onClick={() => sendInvoice('whatsapp')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                  <MessageCircle size={14} /> {s.sendWhatsAppBill}
                </button>
                <button type="button" onClick={() => sendInvoice('sms')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                  <Phone size={14} /> {s.sendSmsBill}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`tn-shell${darkMode ? ' dark' : ''}`}>
      {/* Header */}
      <header className="tn-app-header">
        <TnRideLogo compact dark={darkMode} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            style={{ padding: '5px 10px', borderRadius: 999, border: '1px solid #e5e7eb', background: darkMode ? '#1e293b' : '#fff', color: darkMode ? '#facc15' : '#111827', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}
          >
            {darkMode ? '☀ Normal' : '🌙 Dark'}
          </button>
          {navTab === 'home' ? (
            <button type="button" className="tn-avatar-btn" onClick={() => setNavTab('profile')} title="Profile">
              {user?.avatar_url ? <img src={user.avatar_url} alt="" /> : (user?.name || name || 'R')[0].toUpperCase()}
            </button>
          ) : (
            <div className="tn-page-heading">
              <div className="tn-page-title">
                {navTab === 'settings' ? s.navSettings : navTab === 'profile' ? s.navProfile : navTab === 'history' ? (s.navHistoryTitle || 'My History') : navTab === 'tour' ? s.navTour : ''}
              </div>
              {navTab === 'settings' && <div className="tn-page-sub">v3.0</div>}
              {navTab === 'history' && <div className="tn-page-sub">{s.navHistorySub || 'Track your past trips'}</div>}
            </div>
          )}
        </div>
      </header>

      <main style={{ flex: 1, padding: '0 14px 18px', display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520, width: '100%', margin: '0 auto' }}>
        {error && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 12, fontSize: 13 }}>{error}</div>}
        {notice && <div style={{ background: '#dcfce7', color: '#166534', padding: 10, borderRadius: 12, fontSize: 13 }}>{notice}</div>}

        {/* ACTIVE TRIP FLOW (Pages 8, 10, 11) */}
        {navTab === 'trips' && !activeTrip ? (
          <div className="tn-card" style={{ textAlign: 'center', display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>No active ride</h2>
            <p style={{ margin: 0, color: '#6b7280', fontSize: 13 }}>Book a ride from Home to start live tracking.</p>
            <button className="tn-btn-gold" onClick={() => setNavTab('home')}>Book a ride</button>
          </div>
        ) : activeTrip && navTab === 'trips' ? (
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
                  <VehicleIllustration type={activeTrip.vehicle_type} size={58} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>
                    {noDriverFound ? 'No driver found nearby' : s.findingTitle}
                  </h2>
                  <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: 12 }}>
                    {noDriverFound ? 'All nearby drivers are busy right now.' : s.findingSub}
                  </p>
                  {driverNotifyNote && (
                    <p style={{ margin: '8px 0 0', color: noDriverFound ? '#b45309' : '#166534', fontSize: 12, fontWeight: 700 }}>{driverNotifyNote}</p>
                  )}
                  {noDriverFound && (
                    <button
                      type="button"
                      className="tn-btn-gold"
                      style={{ marginTop: 10 }}
                      onClick={async () => {
                        try {
                          setNoDriverFound(false);
                          setDriverNotifyNote(s.findingSub);
                          await apiRequest(`/trips/${activeTrip.id}/retry-dispatch`, { method: 'POST', token });
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                    >
                      Retry Search
                    </button>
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
                  <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: 4 }}>{activeTrip.ride_otp || '******'}</div>
                </div>
                <button onClick={resendRideOtp} className="tn-btn-outline">Resend OTP</button>

                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={`tel:${activeTrip.driver_phone}`} className="tn-btn-gold" style={{ textDecoration: 'none', flex: 1 }}>
                    <Phone size={16} /> {s.callDriver}
                  </a>
                  <button onClick={() => shareRideToSocial(activeTrip)} className="tn-btn-outline" style={{ flex: 1 }}>
                    <Share2 size={16} /> {s.shareRide}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="tn-btn-outline"
                    style={{ flex: 1, background: '#1877F2', color: '#fff', borderColor: '#1877F2' }}
                    onClick={() => shareRideOnFacebook(activeTrip)}
                  >
                    Facebook
                  </button>
                  <button
                    type="button"
                    className="tn-btn-outline"
                    style={{ flex: 1, background: '#E1306C', color: '#fff', borderColor: '#E1306C' }}
                    onClick={async () => {
                      await copyRideForInstagram(activeTrip);
                      setNotice(s.instagramCopied);
                    }}
                  >
                    Instagram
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

            {['accepted', 'arrived', 'started'].includes(activeTrip.status) && (
              <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>Chat with Driver</div>
                  <a
                    href={`/track/${activeTrip.id}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: 12, fontWeight: 800, color: '#b45309', textDecoration: 'underline' }}
                  >
                    Live Tracking Link
                  </a>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {["I'm at pickup", 'Please call me', 'Wait 2 mins'].map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={async () => {
                        try {
                          const r = await apiRequest(`/trips/${activeTrip.id}/messages`, { method: 'POST', token, body: { text: quick } });
                          if (r.message) setChatMessages((prev) => (prev.some((m) => m.id === r.message.id) ? prev : [...prev, r.message]));
                        } catch { }
                      }}
                      style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, border: '1px solid #fde68a', background: '#fffbeb', cursor: 'pointer' }}
                    >
                      {quick}
                    </button>
                  ))}
                </div>
                {chatMessages.length > 0 && (
                  <div style={{ maxHeight: 150, overflowY: 'auto', display: 'grid', gap: 6, padding: 8, background: '#f9fafb', borderRadius: 10 }}>
                    {chatMessages.map((m) => (
                      <div key={m.id} style={{ textAlign: m.sender_role === 'customer' ? 'right' : 'left', fontSize: 12 }}>
                        <span style={{ display: 'inline-block', padding: '5px 9px', borderRadius: 10, background: m.sender_role === 'customer' ? '#FFD000' : '#e5e7eb', fontWeight: 600 }}>
                          {m.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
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
                  style={{ display: 'flex', gap: 6 }}
                >
                  <input className="tn-input" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Message driver..." />
                  <button type="submit" className="tn-btn-gold" style={{ width: 'auto', padding: '8px 14px', fontSize: 13 }}>Send</button>
                </form>
              </div>
            )}
          </div>
        ) : navTab === 'home' ? (
          <>
            {activeTrip && (
              <button
                type="button"
                className="tn-card"
                onClick={() => setNavTab('trips')}
                style={{ textAlign: 'left', cursor: 'pointer', border: '1.5px solid #f59e0b', background: '#fffbeb' }}
              >
                <div style={{ fontWeight: 900 }}>Active ride • {String(activeTrip.status || '').toUpperCase()}</div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                  {activeTrip.pickup_address} → {activeTrip.drop_address}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, marginTop: 6 }}>Open live ride</div>
              </button>
            )}
            {bookingStep === 'review' && estimate ? (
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
                  {pickupNote && <div style={{ fontSize: 12, color: '#6b7280' }}>{pickupNote}</div>}
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    {tripType === 'outstation' ? s.outstationTrip : s.localTrip} • {passengerCount} {s.passengers}
                    {bookFor === 'someone' ? ` • ${riderName} ${riderPhone}` : ''}
                    {rideWhen === 'later' && scheduledAt ? ` • ${new Date(scheduledAt).toLocaleString()}` : ''}
                  </div>
                </div>

                <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <VehicleIllustration type={vehicleType} size={120} />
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
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    {s.fareBase} ₹{estimate.baseFare} for {estimate.baseKm} km
                    {estimate.extraKm > 0 ? ` + ${estimate.extraKm} km × ₹${estimate.perKmRate}` : ''}
                    {estimate.isNight ? ` × ${estimate.nightMultiplier} night` : ''}
                  </div>
                </div>

                <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Tag size={15} color="#eab308" /> Apply Promo Coupon
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="tn-input"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="Enter code (e.g. TNRIDE50)"
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <button type="button" onClick={applyCouponCode} className="tn-btn-outline" style={{ width: 'auto', flexShrink: 0, padding: '8px 16px' }}>
                      Apply
                    </button>
                  </div>
                  {homeData.coupons?.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {homeData.coupons.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCouponCode(c.code)}
                          style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, border: '1px dashed #f59e0b', background: '#fffbeb', cursor: 'pointer' }}
                        >
                          {c.code}
                        </button>
                      ))}
                    </div>
                  )}
                  {appliedCoupon && (
                    <div style={{ fontSize: 12, color: '#166534', fontWeight: 700, background: '#dcfce7', padding: '6px 10px', borderRadius: 8 }}>
                      ✓ {appliedCoupon.code} applied: -₹{appliedCoupon.discountAmount} (Payable: ₹{appliedCoupon.finalFare})
                    </div>
                  )}
                </div>

                {favoriteDrivers.filter((d) => d.vehicleType === vehicleType).length > 0 && (
                  <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>Book Same / Favorite Driver (Optional)</div>
                    <select
                      className="tn-input"
                      value={preferredDriverId}
                      onChange={(e) => setPreferredDriverId(e.target.value)}
                    >
                      <option value="">Any nearest {vehicleType.toUpperCase()} driver</option>
                      {favoriteDrivers
                        .filter((d) => d.vehicleType === vehicleType)
                        .map((d) => (
                          <option key={d.driverId} value={d.driverId}>
                            {d.name} ({d.vehicleNumber}) • {d.isOnline && !d.isBusy ? 'Online & Free' : d.isBusy ? 'On Trip' : 'Offline'}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>{s.paymentMethod}</div>
                  {[
                    { id: 'cash', label: s.cash },
                    { id: 'upi', label: s.upi },
                    { id: 'online', label: 'Online Payment (Card / Netbanking)' },
                  ].map((m) => (
                    <label key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, border: paymentMethod === m.id ? '1.5px solid #f59e0b' : '1px solid #e5e7eb', background: paymentMethod === m.id ? '#fffbeb' : '#fff', cursor: 'pointer' }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{m.label}</span>
                      <input type="radio" checked={paymentMethod === m.id} onChange={() => setPaymentMethod(m.id)} />
                    </label>
                  ))}
                </div>

                <button onClick={bookNow} className="tn-btn-gold">
                  Book {VEHICLES.find((v) => v.id === vehicleType)?.label} Now <ArrowRight size={18} />
                </button>
                <div style={{ textAlign: 'center', fontSize: 11, color: '#6b7280' }}>Free cancellation within 2 mins</div>
              </div>
            ) : (
              /* HOME SCREEN (Page 6) */
              <div className="tn-home-wrap">
                <div className="tn-grid">
                  <div>
                    <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900 }}>{s.hi} {user?.name || name} 👋</h1>
                    <div style={{ fontSize: 13, color: '#6b7280' }}>{s.whereTo}</div>
                  </div>

                  <div className="tn-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minWidth: 0 }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#22c55e', marginTop: 18, flexShrink: 0 }} />
                      <LocationSearch
                        label={s.pickup}
                        value={pickup.address}
                        placeholder={s.pickupHint}
                        lang={lang}
                        lat={pickup.lat}
                        lng={pickup.lng}
                        tripType={tripType}
                        active={activePlaceField === 'pickup'}
                        onFocusField={() => setActivePlaceField('pickup')}
                        onChangeText={(address) => {
                          setPickup((prev) => ({ ...prev, address }));
                          setEstimate(null);
                        }}
                        onSelect={(place) => applyBookingPlace('pickup', place)}
                      />
                      <button
                        type="button"
                        title={s.useMyLocation}
                        onClick={useMyLocation}
                        style={{ border: 'none', background: '#eff6ff', borderRadius: 8, padding: 8, cursor: 'pointer', marginTop: 16, flexShrink: 0 }}
                      >
                        <Crosshair size={18} color="#2563eb" />
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minWidth: 0 }}>
                      <MapPin size={14} color="#ef4444" style={{ marginTop: 18, flexShrink: 0 }} />
                      <LocationSearch
                        label={s.drop}
                        value={drop.address}
                        placeholder={s.dropHint}
                        lang={lang}
                        lat={pickup.lat}
                        lng={pickup.lng}
                        tripType={tripType}
                        active={activePlaceField === 'drop'}
                        onFocusField={() => setActivePlaceField('drop')}
                        onChangeText={(address) => {
                          setDrop((prev) => ({ ...prev, address }));
                          setEstimate(null);
                        }}
                        onSelect={(place) => applyBookingPlace('drop', place)}
                      />
                      <button onClick={swapLocations} style={{ border: 'none', background: '#f3f4f6', borderRadius: 8, padding: 8, cursor: 'pointer', marginTop: 16, flexShrink: 0 }}>
                        <ArrowUpDown size={15} />
                      </button>
                    </div>

                    {stops.map((st, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minWidth: 0 }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b', marginTop: 18, flexShrink: 0 }} />
                        <LocationSearch
                          label={`Stop ${idx + 1}`}
                          value={st.address}
                          placeholder="Add intermediate stop"
                          lang={lang}
                          lat={pickup.lat}
                          lng={pickup.lng}
                          tripType={tripType}
                          onChangeText={(address) => {
                            setStops((prev) => prev.map((item, i) => (i === idx ? { ...item, address } : item)));
                          }}
                          onSelect={(place) => {
                            const p = placeFromResult(place);
                            setStops((prev) => prev.map((item, i) => (i === idx ? p : item)));
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ border: 'none', background: '#fee2e2', color: '#991b1b', borderRadius: 8, padding: '8px 10px', cursor: 'pointer', marginTop: 16, fontWeight: 800, flexShrink: 0 }}
                        >
                          ×
                        </button>
                      </div>
                    ))}

                    {showMoreRideOptions && stops.length < 2 && (
                      <button
                        type="button"
                        onClick={() => setStops((prev) => [...prev, { lat: null, lng: null, address: '' }])}
                        style={{ border: '1px dashed #d1d5db', background: '#f9fafb', borderRadius: 10, padding: '6px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', color: '#374151' }}
                      >
                        + Add Stop (max 2)
                      </button>
                    )}

                  </div>

                  {showMoreRideOptions && (
                  <>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="tn-btn-outline" style={{ flex: 1 }} onClick={() => applySavedPlace('home', 'pickup')}>
                      {s.savedHome}
                    </button>
                    <button type="button" className="tn-btn-outline" style={{ flex: 1 }} onClick={() => applySavedPlace('work', 'drop')}>
                      {s.savedWork}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="tn-btn-outline"
                      onClick={() => {
                        setMapPickMode((prev) => !prev);
                      }}
                    >
                      {s.pickOnMap}
                    </button>
                    <a
                      className="tn-btn-outline"
                      style={{ textDecoration: 'none' }}
                      href={`https://www.google.com/maps/dir/?api=1&origin=${pickup.lat},${pickup.lng}&destination=${drop.lat},${drop.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {s.openGoogleMaps}
                    </a>
                  </div>
                  {mapPickMode && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 700 }}>{s.tapMapHint}</div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="tn-btn-outline"
                          onClick={() => setActivePlaceField('pickup')}
                          style={{
                            flex: 1,
                            borderColor: activePlaceField === 'pickup' ? '#f59e0b' : undefined,
                            background: activePlaceField === 'pickup' ? '#fffbeb' : undefined,
                          }}
                        >
                          {s.pickup}
                        </button>
                        <button
                          type="button"
                          className="tn-btn-outline"
                          onClick={() => setActivePlaceField('drop')}
                          style={{
                            flex: 1,
                            borderColor: activePlaceField === 'drop' ? '#ef4444' : undefined,
                            background: activePlaceField === 'drop' ? '#fef2f2' : undefined,
                          }}
                        >
                          {s.drop}
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
                    <label style={{ fontSize: 12, fontWeight: 700 }}>
                      {s.pickupNote}
                      <input className="tn-input" style={{ marginTop: 4 }} value={pickupNote} onChange={(e) => setPickupNote(e.target.value)} placeholder={s.pickupNoteHint} />
                    </label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="tn-btn-outline" style={{ flex: 1, borderColor: bookFor === 'myself' ? '#f59e0b' : undefined }} onClick={() => setBookFor('myself')}>
                        {s.myself}
                      </button>
                      <button type="button" className="tn-btn-outline" style={{ flex: 1, borderColor: bookFor === 'someone' ? '#f59e0b' : undefined }} onClick={() => setBookFor('someone')}>
                        {s.someoneElse}
                      </button>
                    </div>
                    {bookFor === 'someone' && (
                      <>
                        <input className="tn-input" value={riderName} onChange={(e) => setRiderName(e.target.value)} placeholder={s.riderName} />
                        <input className="tn-input" value={riderPhone} onChange={(e) => setRiderPhone(e.target.value)} placeholder={s.riderPhone} />
                      </>
                    )}
                    <label style={{ fontSize: 12, fontWeight: 700 }}>
                      {s.passengers}
                      <input className="tn-input" style={{ marginTop: 4 }} type="number" min="1" max="6" value={passengerCount} onChange={(e) => setPassengerCount(Number(e.target.value) || 1)} />
                    </label>
                    {vehicleType === 'suv' && (
                      <input className="tn-input" value={goodsDetails} onChange={(e) => setGoodsDetails(e.target.value)} placeholder={s.goodsHint} />
                    )}
                  </div>
                  </>
                  )}

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 16 }}>{s.chooseVehicle}</div>
                      <button type="button" onClick={() => setShowAllVehicles((v) => !v)} style={{ border: 'none', background: 'transparent', color: '#6b7280', fontWeight: 700, cursor: 'pointer' }}>
                        {s.viewAll} ›
                      </button>
                    </div>
                    <div className={showAllVehicles ? 'tn-hscroll' : 'tn-home-vehicles'}>
                      {(showAllVehicles ? VEHICLES : HOME_VEHICLES).map((v) => (
                        <button
                          key={v.id}
                          onClick={() => setVehicleType(v.id)}
                          className={`tn-veh-card ${vehicleType === v.id || (v.id === 'sedan' && ['mini', 'sedan', 'suv'].includes(vehicleType) && !showAllVehicles) || (v.id === 'tempo' && ['van', 'tempo'].includes(vehicleType) && !showAllVehicles) ? 'active' : ''}`}
                          style={showAllVehicles ? { minWidth: 108, flex: '0 0 auto' } : undefined}
                        >
                          {(vehicleType === v.id || (v.id === 'sedan' && ['mini', 'sedan'].includes(vehicleType) && !showAllVehicles)) && (
                            <span style={{ position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: '50%', background: '#facc15', fontSize: 10, fontWeight: 900, display: 'grid', placeItems: 'center', zIndex: 1 }}>✓</span>
                          )}
                          <VehicleIllustration type={v.photo || v.id} size={78} />
                          <div style={{ fontWeight: 800, fontSize: 12, marginTop: 4 }}>{v.label}</div>
                          <div style={{ fontSize: 11, fontWeight: 800, color: '#111827', marginTop: 2 }}>
                            {vehicleFares[v.id] ? `₹${vehicleFares[v.id]} onwards` : (VEHICLES.find((item) => item.id === v.id)?.sub || v.sub)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button onClick={checkEstimateAndReview} className="tn-btn-gold">
                    {s.bookNow} <ArrowRight size={18} />
                  </button>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 16 }}>{s.popularCities}</div>
                      <button type="button" onClick={() => setNavTab('tour')} style={{ border: 'none', background: 'transparent', color: '#6b7280', fontWeight: 700, cursor: 'pointer' }}>
                        {s.seeAll} ›
                      </button>
                    </div>
                    <div className="tn-city-row">
                      {POPULAR_CITY_IDS.map((id) => TN_DISTRICTS.find((city) => city.id === id)).filter(Boolean).map((city) => {
                        const label = city.id === 'tiruchirappalli' ? (lang === 'ta' ? 'திருச்சி' : 'Trichy') : (lang === 'ta' ? city.nameTa : city.name);
                        return (
                          <button
                            key={city.id}
                            className="tn-city-card"
                            onClick={() => setDrop({ lat: city.lat, lng: city.lng, address: label })}
                          >
                            <img className="tn-city-photo" src={city.photo} alt={label} />
                            <div style={{ fontSize: 12, fontWeight: 800 }}>{label}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button type="button" className="tn-btn-outline" onClick={() => setShowMoreRideOptions((v) => !v)}>
                    {s.moreRideOptions}
                  </button>
                  {showMoreRideOptions && (
                    <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {['now', 'later'].map((when) => (
                          <button
                            key={when}
                            type="button"
                            className="tn-btn-outline"
                            onClick={() => setRideWhen(when)}
                            style={{
                              flex: 1,
                              borderColor: rideWhen === when ? '#f59e0b' : undefined,
                              background: rideWhen === when ? '#fffbeb' : undefined,
                            }}
                          >
                            {when === 'now' ? s.rideNow : s.rideLater}
                          </button>
                        ))}
                      </div>
                      {rideWhen === 'later' && (
                        <input
                          className="tn-input"
                          type="datetime-local"
                          value={scheduledAt}
                          onChange={(e) => setScheduledAt(e.target.value)}
                        />
                      )}
                      <div className="tn-hscroll">
                        {BOOKING_TYPES.map((bt) => (
                          <button
                            key={bt.id}
                            type="button"
                            className="tn-btn-outline"
                            onClick={() => {
                              setTripType(bt.id);
                              if (bt.id === 'scheduled') setRideWhen('later');
                            }}
                            style={{
                              width: 'auto',
                              flexShrink: 0,
                              whiteSpace: 'nowrap',
                              padding: '6px 12px',
                              fontSize: 12,
                              borderColor: tripType === bt.id ? '#f59e0b' : undefined,
                              background: tripType === bt.id ? '#FFD000' : undefined,
                            }}
                          >
                            {bt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {showMoreRideOptions && (
                  <div className="tn-desktop-sticky">
                    <BookingMap
                      pickup={pickup}
                      drop={drop}
                      height={300}
                      onMapClick={mapPickMode ? applyMapPlace : undefined}
                    />

                    {homeData.banners?.length > 0 && (
                      <div className="tn-hscroll">
                        {homeData.banners.map((b) => (
                          <div
                            key={b.id}
                            style={{
                              minWidth: 220,
                              flexShrink: 0,
                              borderRadius: 14,
                              padding: '12px 14px',
                              background: b.theme === 'dark' ? '#171717' : '#FFD000',
                              color: b.theme === 'dark' ? '#FFFFFF' : '#171717',
                            }}
                          >
                            <div style={{ fontSize: 10, fontWeight: 800, opacity: 0.85 }}>{b.badge}</div>
                            <div style={{ fontWeight: 900, fontSize: 15, marginTop: 2 }}>{b.title}</div>
                            <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>{b.subtitle}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <BusinessAds ads={homeData.ads} title={s.businessAds} watchUrl={adsWatchUrl()} watchLabel={s.watchSocialAds} lang={lang} />

                    {homeData.travelPackages?.length > 0 && (
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>Tamil Nadu Travel Packages</div>
                        <div style={{ display: 'grid', gap: 8 }}>
                          {homeData.travelPackages.map((pkg) => (
                            <div key={pkg.id} className="tn-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px' }}>
                              <div>
                                <div style={{ fontWeight: 800, fontSize: 13 }}>{lang === 'ta' ? pkg.titleTa || pkg.title : pkg.title}</div>
                                <div style={{ fontSize: 11, color: '#6b7280' }}>{pkg.duration} • {pkg.vehicleType.toUpperCase()}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setTripType('outstation');
                                  setVehicleType(pkg.vehicleType);
                                  setPickup((p) => ({ ...p, address: pkg.from }));
                                  setDrop((p) => ({ ...p, address: pkg.to }));
                                  setNotice(`Selected package: ${pkg.title}`);
                                }}
                                style={{ background: '#FFD000', border: 'none', borderRadius: 999, padding: '6px 12px', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}
                              >
                                ₹{pkg.price}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        ) : navTab === 'history' || navTab === 'bookings' ? (
          /* MY TRIPS / BOOKINGS / HISTORY */
          <div style={{ display: 'grid', gap: 12 }}>
            {navTab === 'bookings' && (
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>Upcoming & Active Bookings</h2>
            )}
            {navTab === 'history' && (
              <div className="tn-history-filters">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'cancelled', label: 'Cancelled' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={historyFilter === item.id ? 'active' : ''}
                    onClick={() => setHistoryFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            <div className="tn-card" style={{ background: '#111827', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 11, color: '#d1d5db' }}>Total Trips</div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{completedCount}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: '#d1d5db' }}>Total Spent</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#facc15' }}>₹{totalSpent}</div>
              </div>
            </div>
            {(navTab === 'bookings'
              ? history.filter((t) => ['requested', 'accepted', 'arrived', 'started'].includes(t.status) || t.trip_type === 'scheduled')
              : history.filter((t) => {
                  if (historyFilter === 'completed') return t.status === 'completed';
                  if (historyFilter === 'cancelled') return t.status === 'cancelled';
                  return ['completed', 'cancelled'].includes(t.status);
                })
            ).length === 0 ? (
              <div className="tn-card" style={{ textAlign: 'center', color: '#6b7280' }}>
                {navTab === 'bookings' ? 'No upcoming bookings.' : 'No trip history yet.'}
              </div>
            ) : (
              (navTab === 'bookings'
                ? history.filter((t) => ['requested', 'accepted', 'arrived', 'started'].includes(t.status) || t.trip_type === 'scheduled')
                : history.filter((t) => {
                    if (historyFilter === 'completed') return t.status === 'completed';
                    if (historyFilter === 'cancelled') return t.status === 'cancelled';
                    return ['completed', 'cancelled'].includes(t.status);
                  })
              ).map((t) => (
                <div key={t.id} className="tn-card tn-history-card">
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#6b7280' }}>{formatTripDate(t.created_at || t.completed_at)}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <div className="tn-history-route">
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#facc15', marginTop: 4 }} />
                      <div>
                        <div style={{ fontWeight: 800 }}>{t.pickup_address}</div>
                        <div style={{ color: '#6b7280' }}>{t.vehicle_type?.toUpperCase()} {t.vehicle_number || ''}</div>
                      </div>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#111827', marginTop: 4 }} />
                      <div>
                        <div style={{ fontWeight: 800 }}>{t.drop_address}</div>
                        <div style={{ color: '#6b7280' }}>{t.driver_name || 'TN RIDE'} • {t.estimated_km} km</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 900, fontSize: 16 }}>₹{t.final_fare || t.estimated_fare}</div>
                      <span style={{ background: t.status === 'cancelled' ? '#fee2e2' : '#dcfce7', color: t.status === 'cancelled' ? '#991b1b' : '#166534', padding: '2px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700 }}>{t.status}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>Trip ID: {String(t.id).slice(0, 8).toUpperCase()} • {t.estimated_km} km</div>
                  <button type="button" onClick={() => openInvoice(t.id)} className="tn-btn-outline" style={{ padding: '6px 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <FileText size={13} /> View / Download Invoice
                  </button>
                </div>
              ))
            )}
          </div>
        ) : navTab === 'profile' ? (
          /* CUSTOMER PROFILE PAGE */
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' }}>
              <label style={{ position: 'relative', cursor: 'pointer' }}>
                <div style={{ width: 92, height: 92, borderRadius: '50%', background: '#fef08a', overflow: 'hidden', display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 28, border: '3px solid #facc15' }}>
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    (user?.name || name || 'U')[0].toUpperCase()
                  )}
                </div>
                <span style={{ position: 'absolute', right: 0, bottom: 0, width: 26, height: 26, borderRadius: '50%', background: '#facc15', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 900 }}>✎</span>
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = async () => {
                      try {
                        const r = await apiRequest('/auth/avatar', { method: 'PATCH', token, body: { avatarUrl: String(reader.result || '') } });
                        if (r.user) setUser(r.user);
                        setNotice('Profile photo updated');
                      } catch (err) {
                        setError(err.message);
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <div>
                <div style={{ fontWeight: 900, fontSize: 26 }}>{user?.name || name || 'Rider'}</div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>
                  +91 {user?.phone || phone}
                </div>
                <div style={{ marginTop: 6, display: 'inline-flex', background: '#111827', color: '#fff', borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 800 }}>
                  ★ 4.8 · Customer Since 2023
                </div>
              </div>
            </div>
            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800 }}>I am</div>
              <div className="tn-role-toggle">
                <button type="button" className="active">{s.iamCustomer}</button>
                <button type="button" onClick={() => { window.location.href = `${window.location.origin}/driver`; }}>{s.iamDriver}</button>
              </div>
            </div>

            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Customer Details</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Full Name</span><b>{user?.name || name}</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Phone</span><b>+91 {user?.phone || phone}</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Total Rides</span><b>{completedCount} Rides Completed</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Favourite Route</span><b>{user?.home_address && user?.work_address ? 'Home -> Office' : 'Not saved'}</b></div>
            </div>
            <button type="button" className="tn-btn-gold" onClick={() => setProfileEditing((v) => !v)}>
              {s.editProfile}
            </button>

            {profileEditing && (
            <>
            <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Personal Details</div>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Full Name
                <input className="tn-input" style={{ marginTop: 4 }} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Email
                <input className="tn-input" style={{ marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Emergency Contact
                <input className="tn-input" style={{ marginTop: 4 }} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="10-digit mobile" />
              </label>
              <button
                type="button"
                className="tn-btn-gold"
                onClick={async () => {
                  setError('');
                  try {
                    const res = await apiRequest('/auth/profile', {
                      method: 'PATCH',
                      token,
                      body: { name: name.trim(), email: email.trim(), emergencyContact: emergencyContact.trim() },
                    });
                    if (res.user) setUser(res.user);
                    setNotice('Profile saved');
                  } catch (err) {
                    setError(err.message);
                  }
                }}
              >
                Save Profile
              </button>
            </div>

            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Change Mobile Number (OTP Verified)</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="tn-input" value={profileNewPhone} onChange={(e) => setProfileNewPhone(e.target.value)} placeholder="New 10-digit mobile" style={{ flex: 1 }} />
                <button
                  type="button"
                  className="tn-btn-outline"
                  style={{ width: 'auto', flexShrink: 0 }}
                  onClick={async () => {
                    setError('');
                    try {
                      const r = await apiRequest('/auth/send-otp', { method: 'POST', body: { phone: profileNewPhone } });
                      setProfileOtpNote(r.demoOtp ? `OTP: ${r.demoOtp}` : 'OTP sent');
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Send OTP
                </button>
              </div>
              {profileOtpNote && <div style={{ fontSize: 12, fontWeight: 700, color: '#065f46' }}>{profileOtpNote}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="tn-input" value={profilePhoneOtp} onChange={(e) => setProfilePhoneOtp(e.target.value)} placeholder="Enter 4-digit OTP" style={{ flex: 1 }} />
                <button
                  type="button"
                  className="tn-btn-gold"
                  style={{ width: 'auto', flexShrink: 0 }}
                  onClick={async () => {
                    setError('');
                    try {
                      const r = await apiRequest('/auth/change-phone', { method: 'PATCH', token, body: { phone: profileNewPhone, otp: profilePhoneOtp } });
                      if (r.token) localStorage.setItem('dobby_cust_token', r.token);
                      if (r.user) setUser(r.user);
                      setProfileNewPhone('');
                      setProfilePhoneOtp('');
                      setProfileOtpNote('');
                      setNotice('Mobile number updated');
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Verify & Update
                </button>
              </div>
            </div>

            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Saved Places</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="tn-btn-outline" style={{ flex: 1 }} onClick={() => { applySavedPlace('home', 'pickup'); setNavTab('home'); }}>
                  Use Home
                </button>
                <button type="button" className="tn-btn-outline" style={{ flex: 1 }} onClick={() => { applySavedPlace('work', 'drop'); setNavTab('home'); }}>
                  Use Work
                </button>
              </div>
              {activeTrip && (
                <a href={`/track/${activeTrip.id}`} target="_blank" rel="noreferrer" className="tn-btn-outline" style={{ textDecoration: 'none' }}>
                  <Share2 size={16} /> Share My Active Trip
                </a>
              )}
            </div>

            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Recent Rides (Book Again)</div>
              {history.slice(0, 5).map((t) => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid #f3f4f6' }}>
                  <div style={{ fontSize: 12, minWidth: 0 }}>
                    <div style={{ fontWeight: 800 }}>{t.pickup_address} → {t.drop_address}</div>
                    <div style={{ color: '#6b7280' }}>{t.driver_name || 'Driver'} • ₹{t.final_fare || t.estimated_fare} • {t.status}</div>
                  </div>
                  <button
                    type="button"
                    className="tn-btn-outline"
                    style={{ width: 'auto', flexShrink: 0, padding: '6px 10px', fontSize: 11 }}
                    onClick={() => {
                      setPickup({ lat: Number(t.pickup_lat), lng: Number(t.pickup_lng), address: t.pickup_address });
                      setDrop({ lat: Number(t.drop_lat), lng: Number(t.drop_lng), address: t.drop_address });
                      if (t.vehicle_type) setVehicleType(t.vehicle_type);
                      setNavTab('home');
                    }}
                  >
                    Book again
                  </button>
                </div>
              ))}
              {history.length === 0 && <div style={{ fontSize: 12, color: '#6b7280' }}>No rides yet.</div>}
            </div>

            <div className="tn-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Language & Security</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="tn-btn-outline" style={{ flex: 1, background: lang === 'en' ? '#FFD000' : '#fff' }} onClick={() => switchLang('en')}>English</button>
                <button type="button" className="tn-btn-outline" style={{ flex: 1, background: lang === 'ta' ? '#FFD000' : '#fff' }} onClick={() => switchLang('ta')}>தமிழ்</button>
              </div>
              {user?.hasPassword ? (
                <>
                  <input className="tn-input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" />
                  <input className="tn-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 8 chars)" />
                  <button
                    type="button"
                    className="tn-btn-outline"
                    onClick={async () => {
                      setError('');
                      try {
                        await apiRequest('/auth/change-password', { method: 'PATCH', token, body: { currentPassword, newPassword } });
                        setCurrentPassword('');
                        setNewPassword('');
                        setNotice('Password changed');
                      } catch (err) {
                        setError(err.message);
                      }
                    }}
                  >
                    Change Password
                  </button>
                </>
              ) : (
                <button type="button" className="tn-btn-outline" onClick={() => setAuthStep('credentials')}>
                  Set Username & Password
                </button>
              )}
              <button onClick={handleLogout} className="tn-btn-outline" style={{ color: '#dc2626', borderColor: '#fecaca' }}>
                <LogOut size={16} /> Logout
              </button>
            </div>
            </>
            )}
          </div>
        ) : navTab === 'settings' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="tn-settings-label">ACCOUNT</div>
            <div className="tn-settings-group">
              <button type="button" className="tn-settings-row" onClick={() => { setProfileEditing(true); setNavTab('profile'); }}>
                <User size={18} />
                <div><b>Edit Profile</b><span>Manage your personal details</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => { window.location.href = `${window.location.origin}/driver`; }}>
                <Car size={18} />
                <div><b>My Vehicles</b><span>Add & manage your cars</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => { window.location.href = `${window.location.origin}/driver`; }}>
                <FileText size={18} />
                <div><b>Documents</b><span>Licence, RC, Insurance</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('home')}>
                <Tag size={18} />
                <div><b>Payment Methods</b><span>UPI, Cards & more</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('profile')}>
                <MapPin size={18} />
                <div><b>Saved Addresses</b><span>Home, Work & others</span></div>
              </button>
            </div>
            <div className="tn-settings-label">WALLET AND OFFERS</div>
            <div className="tn-settings-group">
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('history')}>
                <Tag size={18} />
                <div><b>My Trips and spend</b><span>{completedCount} completed rides</span></div>
                <b>₹{totalSpent}</b>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('history')}>
                <Star size={18} />
                <div><b>Refer and Earn</b><span>Invite friends & earn rewards</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('home')}>
                <Tag size={18} />
                <div><b>Coupons and Offers</b><span>{(homeData.coupons || []).length} available offers</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('history')}>
                <FileText size={18} />
                <div><b>My Trips</b><span>Download trip invoices</span></div>
              </button>
            </div>
            <div className="tn-settings-label">PREFERENCES</div>
            <div className="tn-settings-group">
              <button type="button" className="tn-settings-row" onClick={() => { setNotifyOn((v) => !v); setShowNotifications(true); }}>
                <Bell size={18} />
                <div><b>Notifications</b><span>Trip updates & offers</span></div>
                <span className={`tn-toggle${notifyOn ? ' on' : ''}`} />
              </button>
              <button type="button" className="tn-settings-row" onClick={() => switchLang(lang === 'ta' ? 'en' : 'ta')}>
                <Settings size={18} />
                <div><b>Language</b><span>{lang === 'ta' ? 'தமிழ்' : 'English'}</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setDarkMode((v) => !v)}>
                <Settings size={18} />
                <div><b>Dark Mode</b><span>Switch app appearance</span></div>
                <span className={`tn-toggle${darkMode ? ' on' : ''}`} />
              </button>
              <button type="button" className="tn-settings-row" onClick={() => { setLocationOn(true); useMyLocation(); }}>
                <MapPin size={18} />
                <div><b>Location Permission</b><span>Manage permissions</span></div>
                <span className={`tn-toggle${locationOn ? ' on' : ''}`} />
              </button>
            </div>
            <div className="tn-settings-label">DRIVER OPTIONS</div>
            <div className="tn-settings-group">
              <button type="button" className="tn-settings-row" onClick={() => { window.location.href = `${window.location.origin}/driver`; }}>
                <Car size={18} />
                <div><b>Auto Accept Trips</b><span>Automatically accept new trips</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('tour')}>
                <MapIcon size={18} />
                <div><b>Outstation Districts</b><span>Select 5 districts</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => { window.location.href = `${window.location.origin}/driver`; }}>
                <Star size={18} />
                <div><b>Favorite Driver for Customer</b><span>Your preferred drivers</span></div>
              </button>
            </div>
            <div className="tn-settings-label">SUPPORT</div>
            <div className="tn-settings-group">
              <button type="button" className="tn-settings-row" onClick={() => { setProfileEditing(true); setNavTab('profile'); }}>
                <Phone size={18} />
                <div><b>Emergency Contact</b><span>{emergencyContact || 'Add emergency contact'}</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('support')}>
                <Headphones size={18} />
                <div><b>Help, Support & FAQ</b><span>FAQs, contact and feedback</span></div>
              </button>
              <button
                type="button"
                className="tn-settings-row"
                onClick={async () => {
                  const url = window.location.origin;
                  try {
                    if (navigator.share) await navigator.share({ title: 'TN Ride', url });
                    else {
                      await navigator.clipboard.writeText(url);
                      setNotice('TN Ride link copied');
                    }
                  } catch {
                    setNotice(url);
                  }
                }}
              >
                <Share2 size={18} />
                <div><b>Share App</b><span>Invite friends to TN RIDE</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('history')}>
                <Star size={18} />
                <div><b>Rate TN RIDE</b><span>Rate us on Play Store</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('support')}>
                <FileText size={18} />
                <div><b>Privacy Policy</b><span>Read our privacy policy</span></div>
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('support')}>
                <FileText size={18} />
                <div><b>Terms and Conditions</b><span>Read our terms of use</span></div>
              </button>
              <div className="tn-settings-row">
                <Settings size={18} />
                <div><b>App Version</b><span>Version 3.0.0</span></div>
                <b>3.0.0</b>
              </div>
            </div>
            <div className="tn-settings-label">SAFETY AND PRIVACY</div>
            <div className="tn-settings-group">
              <a href="tel:112" className="tn-settings-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                <ShieldAlert size={18} color="#dc2626" />
                <div><b>SOS Emergency Button</b><span>Tap for instant help</span></div>
              </a>
              <button type="button" className="tn-settings-row" onClick={() => setLiveShareOn((v) => !v)}>
                <Share2 size={18} />
                <div><b>Live Trip Sharing to Family</b><span>Share live location with family</span></div>
                <span className={`tn-toggle${liveShareOn ? ' on' : ''}`} />
              </button>
              <button type="button" className="tn-settings-row" onClick={() => setNavTab('profile')}>
                <User size={18} />
                <div><b>Two Step Verification</b><span>Extra security for your account</span></div>
              </button>
            </div>
            <button type="button" className="tn-btn-outline" style={{ color: '#dc2626', borderColor: '#fecaca', background: '#fff1f2' }} onClick={handleLogout}>
              <LogOut size={16} /> Logout
            </button>
            <div style={{ textAlign: 'center', fontSize: 12, color: '#6b7280' }}>TN RIDE • Drive Safe, Travel Happy</div>
          </div>
        ) : navTab === 'tour' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ background: 'linear-gradient(180deg,#111827,#1f2937)', color: '#fff', borderRadius: 18, padding: 16 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <span style={{ background: '#facc15', color: '#111827', borderRadius: 999, padding: '4px 10px', fontSize: 11, fontWeight: 800 }}>38 Districts</span>
                <span style={{ background: '#374151', color: '#fff', borderRadius: 999, padding: '4px 10px', fontSize: 11, fontWeight: 800 }}>1 Day Tour</span>
              </div>
              <div style={{ fontWeight: 900, fontSize: 22 }}>{s.allDistricts}</div>
              <div style={{ color: '#facc15', fontWeight: 800, marginTop: 4 }}>ஒரு நாள் சுற்றுலா</div>
            </div>
            <input className="tn-input" value={tourQuery} onChange={(e) => setTourQuery(e.target.value)} placeholder={s.searchDistrict} />
            <div className="tn-card" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13 }}>
              <span>All Districts</span>
              <span>38 / 38 Districts Available</span>
            </div>
            <div className="tn-tour-grid">
              {TN_DISTRICTS.filter((d) => {
                const q = tourQuery.trim().toLowerCase();
                if (!q) return true;
                return d.name.toLowerCase().includes(q) || d.nameTa.includes(tourQuery.trim()) || d.tagline.toLowerCase().includes(q);
              }).map((district) => (
                <div key={district.id} className="tn-tour-card">
                  <div className="thumb">
                    {district.photo ? <img src={district.photo} alt={district.name} /> : district.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div style={{ padding: 10, display: 'grid', gap: 6 }}>
                    <div style={{ fontWeight: 900 }}>{lang === 'ta' ? district.nameTa : district.name}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{district.tagline}</div>
                    <button
                      type="button"
                      className="tn-btn-gold"
                      style={{ padding: '8px 10px', fontSize: 12 }}
                      onClick={() => {
                        setTripType('outstation');
                        setDrop({ lat: district.lat, lng: district.lng, address: district.name });
                        setNavTab('home');
                        setNotice(`1 Day Tour selected: ${district.name}`);
                      }}
                    >
                      {s.oneDayTour}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : navTab === 'support' ? (
          <div className="tn-card" style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>24x7 TN Ride Support</h2>
            <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>Kaveripattinam & Krishnagiri District Operations</p>
            <a href="tel:112" className="tn-btn-gold" style={{ textDecoration: 'none' }}><Phone size={16} /> Emergency Helpline (112)</a>
            <SocialLinks social={socialConfig} setupUrl={setupSocialUrl()} title={s.followTnRide} howTo={s.howToSocial} />
          </div>
        ) : (
          /* PROFILE */
          <div className="tn-card" style={{ display: 'grid', gap: 12 }}>
            <h2 style={{ margin: 0 }}>{user?.name || name}</h2>
            <div style={{ fontSize: 13, color: '#6b7280' }}>+91 {user?.phone || phone}</div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.fullName}
              <input className="tn-input" style={{ marginTop: 4 }} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Mobile number
              <input className="tn-input" style={{ marginTop: 4 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {s.emailOpt}
              <input className="tn-input" style={{ marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Emergency Contact
              <input className="tn-input" style={{ marginTop: 4 }} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} />
            </label>
            <div style={{ fontSize: 12, color: '#6b7280' }}>
              {s.savedHome}: {user?.home_address || 'Not saved'}
              <br />
              {s.savedWork}: {user?.work_address || 'Not saved'}
            </div>
            <button onClick={() => savePlace('home')} className="tn-btn-outline">{s.saveHome}</button>
            <button onClick={() => savePlace('work')} className="tn-btn-outline">{s.saveWork}</button>
            <button onClick={saveProfile} className="tn-btn-gold">
              Save Profile
            </button>
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>Favourites & saved addresses</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="tn-input" value={favLabel} onChange={(e) => setFavLabel(e.target.value)} placeholder="Label" />
                <button
                  type="button"
                  className="tn-btn-outline"
                  onClick={async () => {
                    try {
                      await apiRequest('/auth/favourites', {
                        method: 'POST',
                        token,
                        body: { label: favLabel, address: drop.address, lat: drop.lat, lng: drop.lng },
                      });
                      setNotice('Favourite saved');
                      refreshAll();
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Save drop
                </button>
              </div>
              {favourites.map((f) => (
                <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setDrop({ lat: Number(f.lat), lng: Number(f.lng), address: f.address });
                      setNavTab('home');
                    }}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <b>{f.label}</b>: {f.address}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/auth/favourites/${f.id}`, { method: 'DELETE', token });
                      refreshAll();
                    }}
                    style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer' }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="tn-card" style={{ display: 'grid', gap: 8, padding: 12 }}>
              <div style={{ fontWeight: 800 }}>Support</div>
              <select className="tn-input" value={supportCategory} onChange={(e) => setSupportCategory(e.target.value)}>
                <option value="booking">Booking issue</option>
                <option value="payment">Payment</option>
                <option value="driver">Driver</option>
                <option value="other">Other</option>
              </select>
              <textarea className="tn-input" rows={3} value={supportText} onChange={(e) => setSupportText(e.target.value)} placeholder="Describe the issue" />
              <button
                type="button"
                className="tn-btn-outline"
                onClick={async () => {
                  try {
                    await apiRequest('/trips/complaints', {
                      method: 'POST',
                      token,
                      body: { category: supportCategory, description: supportText },
                    });
                    setSupportText('');
                    setNotice('Support ticket submitted');
                  } catch (err) {
                    setError(err.message);
                  }
                }}
              >
                Submit ticket
              </button>
              <a href="tel:112" className="tn-btn-gold" style={{ textDecoration: 'none' }}><Phone size={16} /> Emergency 112</a>
            </div>
            <SocialLinks social={socialConfig} setupUrl={setupSocialUrl()} title={s.followTnRide} howTo={s.howToSocial} />
            <button onClick={handleLogout} className="tn-btn-outline" style={{ color: '#dc2626', borderColor: '#fecaca' }}>
              <LogOut size={16} /> Logout
            </button>
          </div>
        )}
      </main>

      {/* Notifications Drawer */}
      {showNotifications && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div className="tn-card" style={{ width: '100%', maxWidth: 380, maxHeight: '70vh', overflowY: 'auto', display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Notifications</h3>
              <button onClick={() => setShowNotifications(false)} className="tn-btn-outline" style={{ padding: '4px 10px' }}>Close</button>
            </div>
            {notifications.length === 0 ? (
              <div style={{ fontSize: 13, color: '#6b7280' }}>No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} style={{ padding: 10, borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a' }}>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>{n.title}</div>
                  <div style={{ fontSize: 12, color: '#374151', marginTop: 2 }}>{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div className="tn-card" style={{ width: '100%', maxWidth: 400, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #FFD000', paddingBottom: 8 }}>
              <div>
                <div style={{ fontWeight: 900, fontSize: 18 }}>TN RIDE INVOICE</div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>{invoiceModal.invoiceNumber}</div>
              </div>
              <button onClick={() => setInvoiceModal(null)} className="tn-btn-outline" style={{ padding: '4px 10px' }}>Close</button>
            </div>
            <div style={{ fontSize: 12, display: 'grid', gap: 4 }}>
              <div><b>From:</b> {invoiceModal.pickupAddress}</div>
              <div><b>To:</b> {invoiceModal.dropAddress}</div>
              <div><b>Vehicle:</b> {invoiceModal.vehicleType?.toUpperCase()} ({invoiceModal.tripType})</div>
              <div><b>Distance:</b> {invoiceModal.distanceKm} km</div>
              {invoiceModal.driver && <div><b>Driver:</b> {invoiceModal.driver.name} ({invoiceModal.driver.vehicleNumber})</div>}
            </div>
            <div style={{ borderTop: '1px dashed #d1d5db', paddingTop: 8, display: 'grid', gap: 4, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Trip Fare</span><span>₹{invoiceModal.subtotal}</span></div>
              {invoiceModal.discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                  <span>Coupon ({invoiceModal.couponCode})</span><span>-₹{invoiceModal.discount}</span>
                </div>
              )}
              {invoiceModal.tipAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Driver Tip</span><span>₹{invoiceModal.tipAmount}</span></div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: 16, background: '#fef9c3', padding: '6px 8px', borderRadius: 8 }}>
                <span>Total Paid ({invoiceModal.paymentMethod?.toUpperCase()})</span><span>₹{invoiceModal.total}</span>
              </div>
            </div>
            <button onClick={() => window.print()} className="tn-btn-gold">
              <Printer size={16} /> Print / Save PDF Invoice
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <button type="button" onClick={() => sendInvoice('email')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                <Mail size={14} /> {s.sendEmailBill}
              </button>
              <button type="button" onClick={() => sendInvoice('whatsapp')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                <MessageCircle size={14} /> {s.sendWhatsAppBill}
              </button>
              <button type="button" onClick={() => sendInvoice('sms')} className="tn-btn-outline" style={{ padding: '8px 6px', fontSize: 12 }}>
                <Phone size={14} /> {s.sendSmsBill}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="tn-bottom-nav">
        {[
          { id: 'history', screen: 'history', label: s.navHistory, icon: History },
          { id: 'settings', screen: 'booking', label: s.navSettings, icon: Settings },
          { id: 'home', screen: 'home', label: s.navHome, icon: Home },
          { id: 'tour', screen: 'tracking', label: s.navTour, icon: MapIcon },
          { id: 'profile', screen: 'profile', label: s.navProfile, icon: User },
        ]
          .filter((item) => {
            const cfg = homeData?.appConfig;
            if (!cfg?.requireScreenApproval || !Array.isArray(cfg.approvedScreens)) return true;
            return cfg.approvedScreens.includes(item.screen) || item.id === 'home';
          })
          .map((item) => {
          const Icon = item.icon;
          const isHome = item.id === 'home';
          return (
            <button
              key={item.id}
              onClick={() => setNavTab(item.id)}
              className={`tn-nav-item ${navTab === item.id ? 'active' : ''} ${isHome ? 'home-fab' : ''}`}
            >
              {isHome ? (
                <span className="tn-nav-home"><Icon size={22} /></span>
              ) : (
                <Icon size={18} />
              )}
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
