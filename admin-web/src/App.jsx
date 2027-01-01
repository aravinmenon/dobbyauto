import React, { useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import {
  LayoutDashboard,
  Users,
  MapPin,
  IndianRupee,
  AlertTriangle,
  MessageSquareWarning,
  LogOut,
  RefreshCw,
  CheckCircle,
  XCircle,
  ShieldAlert,
  Car,
  Tag,
  Globe,
  Wallet,
  FileBarChart,
  Bell,
  UserCheck,
  Settings,
  CreditCard,
} from 'lucide-react';
import { apiRequest, SOCKET_URL, setupSocialUrl, adsWatchUrl } from './api';
import LiveMap from './components/LiveMap';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('dobby_admin_token') || '');
  const [adminUser, setAdminUser] = useState(null);
  const [tab, setTab] = useState('dashboard');

  // Login form
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');

  // Data states
  const [summary, setSummary] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [fares, setFares] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [landmarks, setLandmarks] = useState([]);
  const [liveTrips, setLiveTrips] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [driverLocations, setDriverLocations] = useState({});
  const [toast, setToast] = useState('');

  // Extended Admin module states
  const [bookings, setBookings] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [cities, setCities] = useState([]);
  const [packages, setPackages] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [detailedReport, setDetailedReport] = useState(null);
  const [custSearch, setCustSearch] = useState('');
  const [payments, setPayments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [banners, setBanners] = useState([]);
  const [destinations, setDestinations] = useState([]);
  const [settings, setSettings] = useState(null);
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('dobby_admin_theme') || 'normal');
  const [appConfigForm, setAppConfigForm] = useState({
    themeMode: 'normal',
    androidTemplate: 'tn_ride_gold',
    requireScreenApproval: true,
    approvedScreens: ['home', 'booking', 'tracking', 'profile'],
  });

  useEffect(() => {
    document.body.classList.toggle('tn-dark', themeMode === 'dark');
  }, [themeMode]);

  function toggleThemeMode() {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'normal' : 'dark';
      localStorage.setItem('dobby_admin_theme', next);
      return next;
    });
  }
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [newBanner, setNewBanner] = useState({ title: '', subtitle: '', badge: '', theme: 'yellow' });
  const [newDest, setNewDest] = useState({ name: '', cityId: '' });

  // Forms
  const [manualBooking, setManualBooking] = useState({ customerPhone: '', customerName: '', vehicleType: 'auto', tripType: 'local', pickupAddress: 'Kaveripattinam Bus Stand', dropAddress: 'Krishnagiri Road Junction', estimatedFare: 60, paymentMethod: 'cash', driverId: '' });
  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', discountType: 'flat', discountValue: 50, minFare: 100 });
  const [newCity, setNewCity] = useState({ name: '', tagline: '', startingFare: 149 });
  const [newPkg, setNewPkg] = useState({ title: '', from: 'Salem', to: 'Yercaud', duration: '1 Day', vehicleType: 'sedan', price: 2499 });
  const [notifForm, setNotifForm] = useState({ title: '', message: '', targetRole: 'all' });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [sumRes, drvRes, fareRes, tripRes, sosRes, compRes, custRes, lmRes, bkgRes, cpnRes, cityRes, pkgRes, wdRes, logRes, repRes, payRes, vehRes, bnrRes, destRes, setRes] = await Promise.all([
        apiRequest('/admin/reports/summary', { token }).catch(() => ({ summary: null })),
        apiRequest('/admin/drivers', { token }).catch(() => ({ drivers: [] })),
        apiRequest('/admin/fares', { token }).catch(() => ({ fares: [] })),
        apiRequest('/admin/trips/live', { token }).catch(() => ({ trips: [] })),
        apiRequest('/admin/sos', { token }).catch(() => ({ alerts: [] })),
        apiRequest('/admin/complaints', { token }).catch(() => ({ complaints: [] })),
        apiRequest('/admin/customers', { token }).catch(() => ({ customers: [] })),
        apiRequest('/landmarks').catch(() => ({ landmarks: [] })),
        apiRequest('/admin/bookings', { token }).catch(() => ({ bookings: [] })),
        apiRequest('/admin/coupons', { token }).catch(() => ({ coupons: [] })),
        apiRequest('/admin/cities', { token }).catch(() => ({ cities: [] })),
        apiRequest('/admin/packages', { token }).catch(() => ({ packages: [] })),
        apiRequest('/admin/withdrawals', { token }).catch(() => ({ withdrawals: [] })),
        apiRequest('/admin/audit-logs', { token }).catch(() => ({ logs: [] })),
        apiRequest('/admin/reports/detailed', { token }).catch(() => null),
        apiRequest('/admin/payments', { token }).catch(() => ({ payments: [] })),
        apiRequest('/admin/vehicles', { token }).catch(() => ({ vehicles: [], categories: [] })),
        apiRequest('/admin/banners', { token }).catch(() => ({ banners: [] })),
        apiRequest('/admin/destinations', { token }).catch(() => ({ destinations: [] })),
        apiRequest('/admin/settings', { token }).catch(() => null),
      ]);
      setSummary(sumRes.summary);
      setDrivers(drvRes.drivers);
      setFares(fareRes.fares);
      setCustomers(custRes.customers || []);
      setLandmarks(lmRes.landmarks || []);
      setLiveTrips(tripRes.trips);
      setSosAlerts(sosRes.alerts);
      setComplaints(compRes.complaints);
      setBookings(bkgRes.bookings || []);
      setCoupons(cpnRes.coupons || []);
      setCities(cityRes.cities || []);
      setPackages(pkgRes.packages || []);
      setWithdrawals(wdRes.withdrawals || []);
      setAuditLogs(logRes.logs || []);
      setDetailedReport(repRes);
      setPayments(payRes.payments || []);
      setVehicles(vehRes.vehicles || []);
      setCategories(vehRes.categories || []);
      setBanners(bnrRes.banners || []);
      setDestinations(destRes.destinations || []);
      setSettings(setRes?.settings || null);
      if (setRes?.settings?.appConfig) setAppConfigForm(setRes.settings.appConfig);
    } catch (err) {
      if (err.message.toLowerCase().includes('token') || err.message.toLowerCase().includes('unauthorized')) {
        localStorage.removeItem('dobby_admin_token');
        setToken('');
      }
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    loadAll();
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('admin:driver_location', (loc) => {
      setDriverLocations((prev) => ({ ...prev, [loc.driverId]: { lat: loc.lat, lng: loc.lng } }));
    });
    socket.on('admin:sos_alert', (alert) => {
      showToast(`SOS Alert triggered at ${alert.lat.toFixed(4)}, ${alert.lng.toFixed(4)}!`);
      loadAll();
    });
    const timer = setInterval(loadAll, 8000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [token, loadAll]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginErr('');
    try {
      const res = await apiRequest('/auth/admin-login', {
        method: 'POST',
        body: { phone, password },
      });
      localStorage.setItem('dobby_admin_token', res.token);
      setToken(res.token);
      setAdminUser(res.user);
    } catch (err) {
      setLoginErr(err.message);
    }
  }

  function logout() {
    localStorage.removeItem('dobby_admin_token');
    setToken('');
    setAdminUser(null);
  }

  async function updateDriverStatus(driverId, status) {
    await apiRequest(`/admin/drivers/${driverId}/approve`, {
      method: 'PATCH',
      token,
      body: { status },
    });
    showToast(`Driver marked as ${status}`);
    loadAll();
  }

  async function settleCommission(driverId, balance) {
    const val = prompt(`Enter settlement amount (Balance due: ₹${balance}):`, balance);
    if (!val) return;
    const amount = Number(val);
    if (!amount || amount <= 0) return;
    await apiRequest(`/admin/drivers/${driverId}/settle`, {
      method: 'POST',
      token,
      body: { amount, note: 'Settled via Admin Panel' },
    });
    showToast(`Settled ₹${amount}`);
    loadAll();
  }

  async function saveFare(fare) {
    await apiRequest(`/admin/fares/${fare.id}`, {
      method: 'PUT',
      token,
      body: {
        baseFare: Number(fare.base_fare),
        baseKm: Number(fare.base_km),
        perKmRate: Number(fare.per_km_rate),
        nightMultiplier: Number(fare.night_multiplier),
        commissionPercent: Number(fare.commission_percent),
        isActive: Boolean(fare.is_active),
      },
    });
    showToast('Fare configuration updated!');
    loadAll();
  }

  async function resolveSos(id) {
    await apiRequest(`/admin/sos/${id}`, { method: 'PATCH', token });
    showToast('SOS Alert marked resolved');
    loadAll();
  }

  async function updateComplaint(id, status) {
    const adminNote = prompt('Optional admin note:') || undefined;
    await apiRequest(`/admin/complaints/${id}`, {
      method: 'PATCH',
      token,
      body: { status, adminNote },
    });
    showToast(`Complaint updated to ${status}`);
    loadAll();
  }

  if (!token) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0f172a' }}>
        <form onSubmit={handleLogin} className="card" style={{ width: 380, padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <img src="tn-ride-logo.png" alt="TN RIDE" style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'contain', background: '#fff', padding: 2, border: '1px solid #fde68a' }} />
            <span style={{ background: '#f59e0b', padding: '6px 10px', borderRadius: 8, fontWeight: 800 }}>
              TN RIDE
            </span>
            <span style={{ color: '#64748b', fontSize: 13 }}>Admin Panel</span>
          </div>
          <h2 style={{ margin: '8px 0 4px' }}>Secure admin login</h2>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 18 }}>
            Sign in with the admin mobile number and password.
          </p>
          {loginErr && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>
              {loginErr}
            </div>
          )}
          <div style={{ display: 'grid', gap: 12 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              Admin Phone
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" required />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center', padding: 11 }}>
              Sign In to Admin Panel
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setShowReset((v) => !v)}>
              Forgot password
            </button>
            {showReset && (
              <div style={{ display: 'grid', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={async () => {
                    try {
                      const res = await apiRequest('/auth/admin-forgot', { method: 'POST', body: { phone } });
                      setLoginErr('');
                      setLoginErr(res.message || 'OTP sent to your mobile');
                    } catch (err) {
                      setLoginErr(err.message);
                    }
                  }}
                >
                  Send reset OTP
                </button>
                <input placeholder="OTP" value={resetOtp} onChange={(e) => setResetOtp(e.target.value)} />
                <input placeholder="New password (min 8)" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    try {
                      await apiRequest('/auth/admin-reset', { method: 'POST', body: { phone, otp: resetOtp, newPassword } });
                      setPassword(newPassword);
                      setShowReset(false);
                      setLoginErr('Password updated. Sign in with the new password.');
                    } catch (err) {
                      setLoginErr(err.message);
                    }
                  }}
                >
                  Reset password
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'customers', label: `Customers (${customers.length})`, icon: UserCheck },
    { id: 'drivers', label: `Drivers (${drivers.length})`, icon: Users },
    { id: 'vehicles', label: 'Vehicles', icon: Car },
    { id: 'bookings', label: `Bookings (${bookings.length})`, icon: Car },
    { id: 'live', label: 'Live Tracking', icon: MapPin },
    { id: 'fares', label: 'Fare Management', icon: IndianRupee },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'payouts', label: `Driver Payouts (${withdrawals.length})`, icon: Wallet },
    { id: 'cities', label: 'Cities', icon: Globe },
    { id: 'packages', label: 'Travel Packages', icon: Globe },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'reports', label: 'Reports', icon: FileBarChart },
    { id: 'complaints', label: `Support (${complaints.length})`, icon: MessageSquareWarning },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeSosCount = sosAlerts.filter((s) => s.status === 'active').length;

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <aside style={{ width: 245, background: '#171717', color: '#fff', padding: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <img src="tn-ride-logo.png" alt="TN RIDE" style={{ width: 48, height: 48, objectFit: 'contain', background: '#fff', borderRadius: 10, padding: 2 }} />
          <span style={{ fontSize: 12, color: '#9ca3af' }}>Admin Portal</span>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: active ? '#f59e0b' : 'transparent',
                color: active ? '#0f172a' : '#cbd5e1',
                fontWeight: active ? 700 : 500,
                textAlign: 'left',
              }}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}

        <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid #1e293b', display: 'grid', gap: 8 }}>
          {adminUser && <div style={{ fontSize: 12, color: '#94a3b8' }}>Signed in as {adminUser.name}</div>}
          <button onClick={toggleThemeMode} className="btn btn-outline" style={{ background: '#1e293b', color: '#facc15', borderColor: '#334155' }}>
            {themeMode === 'dark' ? '☀ Normal Mode' : '🌙 Dark Mode'}
          </button>
          <button onClick={logout} className="btn btn-outline" style={{ background: '#1e293b', color: '#fff', borderColor: '#334155' }}>
            <LogOut size={15} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: 24, maxWidth: 1180 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>
            {navItems.find((n) => n.id === tab)?.label}
          </h1>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {activeSosCount > 0 && (
              <button onClick={() => setTab('live')} className="btn btn-danger">
                <ShieldAlert size={16} /> {activeSosCount} Active SOS
              </button>
            )}
            <button onClick={loadAll} className="btn btn-outline">
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        {toast && (
          <div style={{ background: '#0f172a', color: '#fff', padding: '10px 16px', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
            {toast}
          </div>
        )}

        {tab === 'dashboard' && summary && (
          <div style={{ display: 'grid', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Customers / Drivers</div>
                <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{summary.total_customers ?? customers.length} / {summary.total_drivers ?? drivers.length}</div>
                <div style={{ fontSize: 12, color: '#d97706' }}>Pending Approvals: {summary.pending_drivers ?? 0}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Completed / Active Trips</div>
                <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{summary.total_completed_trips} / {summary.active_trips ?? liveTrips.length}</div>
                <div style={{ fontSize: 12, color: '#dc2626' }}>Cancelled: {summary.cancelled_trips ?? 0}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Total Ride Revenue (GMV)</div>
                <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>₹{summary.total_gmv}</div>
                <div style={{ fontSize: 12, color: '#16a34a' }}>Commission: ₹{summary.total_commission}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Online Drivers / Payouts</div>
                <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
                  {summary.online_drivers} / {summary.approved_drivers}
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Pending Payouts: {summary.pending_payouts ?? 0}</div>
              </div>
            </div>

            {detailedReport?.dailySeries && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Weekly Bookings & Revenue (₹)</h3>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 150, paddingTop: 12 }}>
                  {detailedReport.dailySeries.map((pt) => {
                    const maxRev = Math.max(...detailedReport.dailySeries.map((x) => x.revenue), 100);
                    const h = Math.max(16, Math.round((pt.revenue / maxRev) * 110));
                    return (
                      <div key={pt.label} style={{ flex: 1, textAlign: 'center' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: '#475569' }}>₹{pt.revenue}</div>
                        <div style={{ height: h, background: '#FFD000', border: '1px solid #171717', borderRadius: '8px 8px 0 0', margin: '4px auto 0' }} />
                        <div style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{pt.label} ({pt.bookings})</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Tamil Nadu Live Dispatch Map</h3>
              <LiveMap trips={liveTrips} driverLocations={driverLocations} sosAlerts={sosAlerts} />
            </div>
          </div>
        )}

        {tab === 'customers' && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Customer Management ({customers.length})</h3>
              <input
                placeholder="Search by name or phone..."
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                style={{ width: 240 }}
              />
            </div>
            <table>
              <thead>
                <tr><th>Name</th><th>Phone</th><th>Saved Home</th><th>Saved Work</th><th>Status</th><th>Joined</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {customers
                  .filter((c) => !custSearch || `${c.name} ${c.phone}`.toLowerCase().includes(custSearch.toLowerCase()))
                  .map((c) => (
                    <tr key={c.id}>
                      <td><b>{c.name}</b></td>
                      <td>{c.phone}</td>
                      <td>{c.home_address || '—'}</td>
                      <td>{c.work_address || '—'}</td>
                      <td>{c.is_active === false ? 'Inactive' : c.is_verified ? 'Verified' : 'Active'}</td>
                      <td>{new Date(c.created_at).toLocaleDateString()}</td>
                      <td>
                        <button
                          className="btn btn-outline"
                          onClick={async () => {
                            await apiRequest(`/admin/customers/${c.id}`, {
                              method: 'PATCH',
                              token,
                              body: { isActive: c.is_active === false, isVerified: true },
                            });
                            showToast(c.is_active === false ? 'Customer activated' : 'Customer deactivated');
                            loadAll();
                          }}
                        >
                          {c.is_active === false ? 'Activate' : 'Deactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'bookings' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <form
              className="card"
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/admin/bookings', {
                  method: 'POST',
                  token,
                  body: {
                    ...manualBooking,
                    estimatedFare: Number(manualBooking.estimatedFare),
                    driverId: manualBooking.driverId || undefined,
                  },
                });
                showToast('Manual booking created!');
                loadAll();
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <h3 style={{ margin: 0 }}>Create Manual Booking</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                <input placeholder="Customer Phone" value={manualBooking.customerPhone} onChange={(e) => setManualBooking({ ...manualBooking, customerPhone: e.target.value })} required />
                <input placeholder="Customer Name" value={manualBooking.customerName} onChange={(e) => setManualBooking({ ...manualBooking, customerName: e.target.value })} />
                <select value={manualBooking.vehicleType} onChange={(e) => setManualBooking({ ...manualBooking, vehicleType: e.target.value })}>
                  <option value="auto">Auto</option><option value="mini">Mini Car</option><option value="sedan">Sedan</option><option value="suv">SUV</option><option value="van">Van</option><option value="tempo">Tempo</option>
                </select>
                <input placeholder="Pickup" value={manualBooking.pickupAddress} onChange={(e) => setManualBooking({ ...manualBooking, pickupAddress: e.target.value })} required />
                <input placeholder="Drop" value={manualBooking.dropAddress} onChange={(e) => setManualBooking({ ...manualBooking, dropAddress: e.target.value })} required />
                <input type="number" placeholder="Fare ₹" value={manualBooking.estimatedFare} onChange={(e) => setManualBooking({ ...manualBooking, estimatedFare: e.target.value })} required />
                <select value={manualBooking.driverId} onChange={(e) => setManualBooking({ ...manualBooking, driverId: e.target.value })}>
                  <option value="">Unassigned (Open)</option>
                  {drivers.filter((d) => d.approval_status === 'approved').map((d) => (
                    <option key={d.user_id} value={d.user_id}>{d.name} ({d.vehicle_number})</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Create Booking</button>
            </form>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>All Bookings ({bookings.length})</h3>
              <table>
                <thead>
                  <tr><th>Customer</th><th>Route</th><th>Vehicle / Type</th><th>Driver</th><th>Fare</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td><b>{b.customer_name}</b><br /><span style={{ fontSize: 11, color: '#64748b' }}>{b.customer_phone}</span></td>
                      <td>{b.pickup_address} → {b.drop_address}</td>
                      <td>{b.vehicle_type?.toUpperCase()} • {b.trip_type}</td>
                      <td>{b.driver_name || 'Unassigned'}</td>
                      <td>₹{b.final_fare || b.estimated_fare}</td>
                      <td><span className={`badge badge-${b.status}`}>{b.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          <button
                            className="btn btn-outline"
                            onClick={async () => {
                              const newFare = prompt('New fare (₹):', b.final_fare || b.estimated_fare);
                              if (!newFare) return;
                              const reason = prompt('Reason for fare modification:', 'Admin adjustment') || 'Admin adjustment';
                              await apiRequest(`/admin/bookings/${b.id}/fare`, { method: 'PATCH', token, body: { fare: Number(newFare), reason } });
                              showToast('Fare updated');
                              loadAll();
                            }}
                          >
                            Edit Fare
                          </button>
                          {b.status !== 'cancelled' && b.status !== 'completed' && (
                            <button
                              className="btn btn-danger"
                              onClick={async () => {
                                await apiRequest(`/admin/bookings/${b.id}/status`, { method: 'PATCH', token, body: { status: 'cancelled' } });
                                showToast('Booking cancelled');
                                loadAll();
                              }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'drivers' && (
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Auto & License</th>
                  <th>Status</th>
                  <th>Docs</th>
                  <th>Trips / Rating</th>
                  <th>Commission Due</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d.user_id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{d.name}</div>
                      <div style={{ color: '#64748b', fontSize: 12 }}>{d.phone} {d.upi_id ? `• ${d.upi_id}` : ''}</div>
                    </td>
                    <td>
                      <div>{d.vehicle_number}</div>
                      <div style={{ color: '#64748b', fontSize: 12 }}>{d.license_number}</div>
                    </td>
                    <td>
                      <span className={`badge badge-${d.approval_status}`}>{d.approval_status}</span>
                      <div style={{ fontSize: 11, color: d.is_online ? '#16a34a' : '#94a3b8', marginTop: 4 }}>
                        {d.is_online ? '● Online' : '○ Offline'}
                      </div>
                    </td>
                    <td>
                      {(d.documents || []).length === 0 ? (
                        <span style={{ color: '#94a3b8' }}>None</span>
                      ) : (
                        d.documents.map((doc) => (
                          <div key={doc.id} style={{ fontSize: 12 }}>
                            {doc.doc_type.toUpperCase()}: <b>{doc.status}</b>
                          </div>
                        ))
                      )}
                    </td>
                    <td>{d.total_trips} trips • ★ {d.rating_avg}</td>
                    <td style={{ fontWeight: 700 }}>₹{d.commission_balance}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {d.approval_status !== 'approved' && (
                          <button onClick={() => updateDriverStatus(d.user_id, 'approved')} className="btn btn-success">
                            <CheckCircle size={14} /> Approve
                          </button>
                        )}
                        {d.approval_status === 'pending' && (
                          <button onClick={() => updateDriverStatus(d.user_id, 'rejected')} className="btn btn-danger">
                            <XCircle size={14} /> Reject
                          </button>
                        )}
                        {Number(d.commission_balance) > 0 && (
                          <button onClick={() => settleCommission(d.user_id, d.commission_balance)} className="btn btn-primary">
                            Settle ₹
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'live' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Live Map</h3>
              <LiveMap trips={liveTrips} driverLocations={driverLocations} sosAlerts={sosAlerts} />
            </div>

            {sosAlerts.length > 0 && (
              <div className="card" style={{ borderColor: '#fca5a5' }}>
                <h3 style={{ marginTop: 0, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={18} /> SOS Alerts
                </h3>
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Emergency Contact</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sosAlerts.map((s) => (
                      <tr key={s.id}>
                        <td>{s.name} ({s.phone})</td>
                        <td>{s.emergency_contact || '—'}</td>
                        <td>{s.lat.toFixed(4)}, {s.lng.toFixed(4)}</td>
                        <td><span className={`badge badge-${s.status}`}>{s.status}</span></td>
                        <td>
                          {s.status === 'active' && (
                            <button onClick={() => resolveSos(s.id)} className="btn btn-success">Resolve</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Active Trips</h3>
              {liveTrips.length === 0 ? (
                <p style={{ color: '#64748b', margin: 0 }}>No active trips right now.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Pickup → Drop</th>
                      <th>Driver</th>
                      <th>Km / Fare</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveTrips.map((t) => (
                      <tr key={t.id}>
                        <td>{t.customer_name}<br /><span style={{ color: '#64748b', fontSize: 12 }}>{t.customer_phone}</span></td>
                        <td>{t.pickup_address} → {t.drop_address}</td>
                        <td>{t.driver_name || 'Searching...'}<br /><span style={{ color: '#64748b', fontSize: 12 }}>{t.vehicle_number || ''}</span></td>
                        <td>{t.estimated_km} km · ₹{t.estimated_fare}<br /><span style={{ color: '#64748b', fontSize: 12 }}>OTP hashed</span></td>
                        <td><span className={`badge badge-${t.status}`}>{t.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'fares' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Km based fare formula</h3>
              <p style={{ margin: 0, color: '#475569', fontSize: 13 }}>
                Price = base fare + extra km × per km rate. Extra km starts after the included base km. Night rides from 10pm to 5am use the night multiplier.
              </p>
            </div>
            <TripFareCalculator token={token} customers={customers} landmarks={landmarks} />
            {fares.map((f) => (
              <FareCard key={f.id} fare={f} onSave={saveFare} />
            ))}
          </div>
        )}

        {tab === 'payouts' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Driver Payouts & Withdrawal Requests</h3>
            <table>
              <thead><tr><th>Driver</th><th>Amount</th><th>UPI</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td><b>{w.driver_name}</b> ({w.driver_phone})</td>
                    <td><b>₹{w.amount}</b></td>
                    <td>{w.upi_id}</td>
                    <td><span className={`badge badge-${w.status}`}>{w.status}</span></td>
                    <td>
                      {w.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-success" onClick={async () => { await apiRequest(`/admin/withdrawals/${w.id}`, { method: 'PATCH', token, body: { status: 'paid' } }); showToast('Marked paid'); loadAll(); }}>Mark Paid</button>
                          <button className="btn btn-danger" onClick={async () => { await apiRequest(`/admin/withdrawals/${w.id}`, { method: 'PATCH', token, body: { status: 'rejected' } }); showToast('Rejected'); loadAll(); }}>Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'vehicles' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Vehicle categories & fleet</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {categories.map((c) => (
                <span key={c.id} style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 999, padding: '6px 10px', fontSize: 12, fontWeight: 700 }}>
                  {c.name} • {c.seats} seats
                </span>
              ))}
            </div>
            <table>
              <thead><tr><th>Number</th><th>Category</th><th>Model</th><th>Seats</th><th>Available</th></tr></thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td>{v.vehicle_number}</td>
                    <td>{v.category_id}</td>
                    <td>{v.model}</td>
                    <td>{v.seats}</td>
                    <td>{v.is_available ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'payments' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Payments, refunds & settlements</h3>
            <table>
              <thead><tr><th>Trip</th><th>Amount</th><th>Method</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontSize: 12 }}>{p.pickup_address || p.trip_id} → {p.drop_address || ''}</td>
                    <td>₹{p.amount}</td>
                    <td>{p.method}</td>
                    <td>{p.status}</td>
                    <td>
                      {p.status !== 'refunded' && (
                        <button className="btn btn-outline" onClick={async () => { await apiRequest(`/admin/payments/${p.id}`, { method: 'PATCH', token, body: { status: 'refunded' } }); showToast('Marked refunded'); loadAll(); }}>
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(tab === 'cities' || tab === 'content') && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Popular Tamil Nadu Cities ({cities.length})</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <input placeholder="City Name" value={newCity.name} onChange={(e) => setNewCity({ ...newCity, name: e.target.value })} />
                <input placeholder="Tagline" value={newCity.tagline} onChange={(e) => setNewCity({ ...newCity, tagline: e.target.value })} />
                <input type="number" placeholder="Starting ₹" value={newCity.startingFare} onChange={(e) => setNewCity({ ...newCity, startingFare: e.target.value })} />
                <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/cities', { method: 'POST', token, body: { ...newCity, startingFare: Number(newCity.startingFare) } }); setNewCity({ name: '', tagline: '', startingFare: 149 }); showToast('City added'); loadAll(); }}>Add City</button>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {cities.map((c) => (
                  <div key={c.id} style={{ padding: '6px 12px', borderRadius: 999, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 12, fontWeight: 700 }}>
                    {c.name} (₹{c.startingFare}+) <button onClick={async () => { await apiRequest(`/admin/cities/${c.id}`, { method: 'DELETE', token }); loadAll(); }} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#dc2626' }}>×</button>
                  </div>
                ))}
              </div>
            </div>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Destinations ({destinations.length})</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <input placeholder="Destination" value={newDest.name} onChange={(e) => setNewDest({ ...newDest, name: e.target.value })} />
                <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/destinations', { method: 'POST', token, body: newDest }); setNewDest({ name: '', cityId: '' }); showToast('Destination added'); loadAll(); }}>Add Destination</button>
              </div>
              {destinations.map((d) => (
                <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{d.name}</span>
                  <button className="btn btn-danger" onClick={async () => { await apiRequest(`/admin/destinations/${d.id}`, { method: 'DELETE', token }); loadAll(); }}>Delete</button>
                </div>
              ))}
            </div>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Banners ({banners.length})</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="Title" value={newBanner.title} onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })} />
                <input placeholder="Subtitle" value={newBanner.subtitle} onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })} />
                <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/banners', { method: 'POST', token, body: newBanner }); setNewBanner({ title: '', subtitle: '', badge: '', theme: 'yellow' }); showToast('Banner added'); loadAll(); }}>Add Banner</button>
              </div>
              {banners.map((b) => (
                <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{b.title}</span>
                  <button className="btn btn-danger" onClick={async () => { await apiRequest(`/admin/banners/${b.id}`, { method: 'DELETE', token }); loadAll(); }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'packages' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Travel Packages ({packages.length})</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="Package Title" value={newPkg.title} onChange={(e) => setNewPkg({ ...newPkg, title: e.target.value })} />
                <input placeholder="From" value={newPkg.from} onChange={(e) => setNewPkg({ ...newPkg, from: e.target.value })} />
                <input placeholder="To" value={newPkg.to} onChange={(e) => setNewPkg({ ...newPkg, to: e.target.value })} />
                <input type="number" placeholder="Price ₹" value={newPkg.price} onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })} />
                <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/packages', { method: 'POST', token, body: { ...newPkg, price: Number(newPkg.price) } }); showToast('Package added'); loadAll(); }}>Add Package</button>
              </div>
              {packages.map((p) => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 8 }}>
                  <span><b>{p.title}</b> ({p.from} → {p.to}) • ₹{p.price}</span>
                  <button className="btn btn-danger" onClick={async () => { await apiRequest(`/admin/packages/${p.id}`, { method: 'DELETE', token }); loadAll(); }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'coupons' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Promo Coupons ({coupons.length})</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input placeholder="Code (e.g. SALEM100)" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} />
                <input placeholder="Title" value={newCoupon.title} onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })} />
                <select value={newCoupon.discountType} onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}>
                  <option value="flat">Flat ₹</option><option value="percent">Percent %</option>
                </select>
                <input type="number" placeholder="Value" value={newCoupon.discountValue} onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })} />
                <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/coupons', { method: 'POST', token, body: { ...newCoupon, discountValue: Number(newCoupon.discountValue), minFare: Number(newCoupon.minFare) } }); setNewCoupon({ code: '', title: '', discountType: 'flat', discountValue: 50, minFare: 100 }); showToast('Coupon created'); loadAll(); }}>Add Coupon</button>
              </div>
              {coupons.map((c) => (
                <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: '#f8fafc', borderRadius: 8 }}>
                  <span><b>{c.code}</b> — {c.title} ({c.discountType === 'flat' ? `₹${c.discountValue}` : `${c.discountValue}%`} off)</span>
                  <button className="btn btn-danger" onClick={async () => { await apiRequest(`/admin/coupons/${c.id}`, { method: 'DELETE', token }); loadAll(); }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Broadcast Push Notification</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input placeholder="Title" value={notifForm.title} onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })} />
              <input placeholder="Message" value={notifForm.message} onChange={(e) => setNotifForm({ ...notifForm, message: e.target.value })} style={{ flex: 1 }} />
              <select value={notifForm.targetRole} onChange={(e) => setNotifForm({ ...notifForm, targetRole: e.target.value })}>
                <option value="all">All Users</option><option value="customer">Customers</option><option value="driver">Drivers</option>
              </select>
              <button className="btn btn-primary" onClick={async () => { await apiRequest('/admin/notifications/broadcast', { method: 'POST', token, body: notifForm }); setNotifForm({ title: '', message: '', targetRole: 'all' }); showToast('Notification broadcast sent!'); loadAll(); }}>Send Push</button>
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0 }}>Export Reports (Excel / CSV & PDF)</h3>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>Download full booking, revenue, and commission reports.</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'}/admin/reports/detailed?format=csv`, {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    const csv = await res.text();
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'tn-ride-report.csv';
                    a.click();
                  }}
                >
                  Export CSV / Excel
                </button>
                <button className="btn btn-outline" onClick={() => window.print()}>Print / Save PDF</button>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Admin Activity & Audit Logs ({auditLogs.length})</h3>
              {auditLogs.length === 0 ? (
                <p style={{ color: '#64748b', margin: 0 }}>No admin audit actions recorded yet.</p>
              ) : (
                <table>
                  <thead><tr><th>Action</th><th>Details</th><th>Timestamp</th></tr></thead>
                  <tbody>
                    {auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td><b>{l.action}</b></td>
                        <td>{l.details}</td>
                        <td>{new Date(l.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'complaints' && (
          <div className="card">
            {complaints.length === 0 ? (
              <p style={{ color: '#64748b', margin: 0 }}>No complaints filed yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.map((c) => (
                    <tr key={c.id}>
                      <td>{c.user_name} ({c.user_phone})</td>
                      <td>{c.category}</td>
                      <td>{c.description}<br /><span style={{ color: '#64748b', fontSize: 12 }}>{c.admin_note}</span></td>
                      <td><span className={`badge badge-${c.status}`}>{c.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => updateComplaint(c.id, 'in_progress')} className="btn btn-outline">In Progress</button>
                          <button onClick={() => updateComplaint(c.id, 'resolved')} className="btn btn-success">Resolve</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'grid', gap: 12 }}>
              <h3 style={{ margin: 0 }}>Android App Template & Screen Approval</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Android App Template
                  <select
                    value={appConfigForm.androidTemplate}
                    onChange={(e) => setAppConfigForm((p) => ({ ...p, androidTemplate: e.target.value }))}
                  >
                    <option value="tn_ride_gold">TN Ride Gold</option>
                    <option value="tn_ride_dark">TN Ride Dark</option>
                    <option value="classic_cab">Classic Cab</option>
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 700 }}>
                  Default Theme Mode
                  <select
                    value={appConfigForm.themeMode}
                    onChange={(e) => setAppConfigForm((p) => ({ ...p, themeMode: e.target.value }))}
                  >
                    <option value="normal">Normal (Light)</option>
                    <option value="dark">Dark Mode</option>
                  </select>
                </label>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={Boolean(appConfigForm.requireScreenApproval)}
                  onChange={(e) => setAppConfigForm((p) => ({ ...p, requireScreenApproval: e.target.checked }))}
                />
                Require Admin Screen Approval to Show Tabs in App
              </label>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Approved Screens to Show:</div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  {['home', 'booking', 'tracking', 'history', 'profile'].map((scr) => {
                    const checked = (appConfigForm.approvedScreens || []).includes(scr);
                    return (
                      <label key={scr} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, textTransform: 'capitalize' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const curr = appConfigForm.approvedScreens || [];
                            const next = e.target.checked
                              ? Array.from(new Set([...curr, scr]))
                              : curr.filter((x) => x !== scr);
                            setAppConfigForm((p) => ({ ...p, approvedScreens: next }));
                          }}
                        />
                        {scr}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    const r = await apiRequest('/admin/settings/app-config', {
                      method: 'PATCH',
                      token,
                      body: appConfigForm,
                    });
                    if (r.appConfig) setAppConfigForm(r.appConfig);
                    showToast('Android app template & screen approval saved');
                  }}
                >
                  Save App Template & Approval Settings
                </button>
              </div>
            </div>

            <div className="card" style={{ display: 'grid', gap: 8 }}>
            <h3 style={{ marginTop: 0 }}>Platform settings</h3>
            <div>Platform: {settings?.platform || 'TN RIDE'}</div>
            <div>Currency: {settings?.currency || 'INR'}</div>
            <div>Languages: {(settings?.languages || ['en', 'ta']).join(', ')}</div>
            <div>Maps: {settings?.maps || 'osm'} (Google key stays in environment variables)</div>
            <div>Support: {settings?.supportPhone || '112'}</div>
            <div>Session: JWT, 7 days. Role: admin.</div>
            <div style={{ marginTop: 8, fontWeight: 800 }}>Facebook, Instagram, YouTube</div>
            <div>Facebook page: {settings?.social?.facebookPageUrl || 'Not created yet'}</div>
            <div>Instagram: {settings?.social?.instagramUrl || 'Not created yet'}</div>
            <div>YouTube: {settings?.social?.youtubeUrl || 'Not created yet'}</div>
            <div>Facebook login: {settings?.social?.facebookLoginEnabled ? 'App ID saved' : 'Create Meta app and add FACEBOOK_APP_ID'}</div>
            <div>WhatsApp Cloud: {settings?.social?.whatsappCloudReady ? 'Token saved' : 'Create token in Meta API Setup'}</div>
            <a href={setupSocialUrl()} target="_blank" rel="noreferrer">How to create Facebook, Instagram, and YouTube</a>
            <a href={adsWatchUrl()} target="_blank" rel="noreferrer">Watch free TN Ride business ads</a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function previewKmFare(form, km, night = false) {
  const extraKm = Math.max(0, Number(km) - Number(form.base_km));
  let fare = Number(form.base_fare) + extraKm * Number(form.per_km_rate);
  if (night) fare *= Number(form.night_multiplier || 1);
  return {
    extraKm: Number(extraKm.toFixed(2)),
    estimatedFare: Math.round(fare),
  };
}

function TripFareCalculator({ token, customers, landmarks }) {
  const [customerId, setCustomerId] = useState('');
  const [pickupId, setPickupId] = useState('bus_stand');
  const [dropId, setDropId] = useState('pennagaram_road');
  const [vehicleType, setVehicleType] = useState('auto');
  const [tripType, setTripType] = useState('local');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const pickup = landmarks.find((lm) => lm.id === pickupId) || landmarks[0];
  const drop = landmarks.find((lm) => lm.id === dropId) || landmarks[1] || landmarks[0];

  useEffect(() => {
    if (!token || !pickup || !drop) return undefined;
    const handle = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest('/admin/estimate', {
          method: 'POST',
          token,
          body: {
            pickupLat: pickup.lat,
            pickupLng: pickup.lng,
            dropLat: drop.lat,
            dropLng: drop.lng,
            vehicleType,
            tripType,
            customerId: customerId || undefined,
          },
        });
        setResult(res);
      } catch (err) {
        setResult(null);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [token, pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, vehicleType, tripType, customerId]);

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Customer trip km and price</h3>
      <p style={{ marginTop: 0, color: '#64748b', fontSize: 13 }}>
        Select the customer, starting point, and dropping point. Km and price are calculated online from those locations.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Customer
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Any customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Starting point
          <select value={pickup?.id || ''} onChange={(e) => setPickupId(e.target.value)}>
            {landmarks.map((lm) => (
              <option key={lm.id} value={lm.id}>{lm.nameEn}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Dropping point
          <select value={drop?.id || ''} onChange={(e) => setDropId(e.target.value)}>
            {landmarks.map((lm) => (
              <option key={`drop-${lm.id}`} value={lm.id}>{lm.nameEn}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Vehicle
          <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
            <option value="auto">Auto</option>
            <option value="mini">Car</option>
            <option value="suv">Goods vehicle</option>
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Trip type
          <select value={tripType} onChange={(e) => setTripType(e.target.value)}>
            <option value="local">Local</option>
            <option value="outstation">Outstation</option>
          </select>
        </label>
      </div>
      {loading && <div style={{ marginTop: 12, color: '#64748b', fontSize: 13 }}>Calculating km and price...</div>}
      {error && <div style={{ marginTop: 12, color: '#991b1b', fontSize: 13 }}>{error}</div>}
      {result && (
        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: 12 }}>
            <div style={{ fontSize: 12, color: '#64748b' }}>Customer</div>
            <div style={{ fontWeight: 800 }}>{result.customer?.name || 'Selected trip'}</div>
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: 12 }}>
            <div style={{ fontSize: 12, color: '#64748b' }}>Distance</div>
            <div style={{ fontWeight: 800, fontSize: 20 }}>{result.distanceKm} km</div>
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: 12 }}>
            <div style={{ fontSize: 12, color: '#64748b' }}>Price</div>
            <div style={{ fontWeight: 800, fontSize: 20 }}>₹{result.estimatedFare}</div>
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 10, padding: 12, gridColumn: '1 / -1' }}>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {pickup?.nameEn} → {drop?.nameEn}
            </div>
            <div style={{ fontSize: 13, marginTop: 4 }}>
              Base ₹{result.baseFare} for {result.baseKm} km
              {result.extraKm > 0 ? ` + ${result.extraKm} km × ₹${result.perKmRate}` : ''}
              {result.isNight ? ` × ${result.nightMultiplier} night` : ''}
              {' · '}{result.durationMin} min
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FareCard({ fare, onSave }) {
  const [form, setForm] = useState(fare);
  const [previewKm, setPreviewKm] = useState('5');
  const dayPreview = previewKmFare(form, previewKm, false);
  const nightPreview = previewKmFare(form, previewKm, true);
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>{form.city} — {form.vehicle_type.toUpperCase()} ({form.trip_type})</h3>
        <button onClick={() => onSave(form)} className="btn btn-primary">Save Settings</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Base Fare (₹)
          <input type="number" value={form.base_fare} onChange={(e) => setForm({ ...form, base_fare: e.target.value })} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Base Km
          <input type="number" step="0.1" value={form.base_km} onChange={(e) => setForm({ ...form, base_km: e.target.value })} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Per Km Rate (₹)
          <input type="number" value={form.per_km_rate} onChange={(e) => setForm({ ...form, per_km_rate: e.target.value })} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Night Multiplier (10pm-5am)
          <input type="number" step="0.05" value={form.night_multiplier} onChange={(e) => setForm({ ...form, night_multiplier: e.target.value })} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Commission (%)
          <input type="number" step="0.5" value={form.commission_percent} onChange={(e) => setForm({ ...form, commission_percent: e.target.value })} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
          Preview km
          <input type="number" step="0.1" value={previewKm} onChange={(e) => setPreviewKm(e.target.value)} />
        </label>
      </div>
      <div style={{ marginTop: 12, fontSize: 13, color: '#334155' }}>
        Day price for {previewKm} km: ₹{dayPreview.estimatedFare}
        {dayPreview.extraKm > 0 ? ` (${dayPreview.extraKm} extra km × ₹${form.per_km_rate})` : ' (within base km)'}
        {' · '}Night price: ₹{nightPreview.estimatedFare}
      </div>
    </div>
  );
}
