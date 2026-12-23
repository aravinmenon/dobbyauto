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
} from 'lucide-react';
import { apiRequest, SOCKET_URL } from './api';
import LiveMap from './components/LiveMap';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('dobby_admin_token') || '');
  const [adminUser, setAdminUser] = useState(null);
  const [tab, setTab] = useState('dashboard');

  // Login form
  const [phone, setPhone] = useState('9000000001');
  const [password, setPassword] = useState('admin1234');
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

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [sumRes, drvRes, fareRes, tripRes, sosRes, compRes, custRes, lmRes] = await Promise.all([
        apiRequest('/admin/reports/summary', { token }),
        apiRequest('/admin/drivers', { token }),
        apiRequest('/admin/fares', { token }),
        apiRequest('/admin/trips/live', { token }),
        apiRequest('/admin/sos', { token }),
        apiRequest('/admin/complaints', { token }),
        apiRequest('/admin/customers', { token }),
        apiRequest('/landmarks'),
      ]);
      setSummary(sumRes.summary);
      setDrivers(drvRes.drivers);
      setFares(fareRes.fares);
      setCustomers(custRes.customers || []);
      setLandmarks(lmRes.landmarks || []);
      setLiveTrips(tripRes.trips);
      setSosAlerts(sosRes.alerts);
      setComplaints(compRes.complaints);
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
            <span style={{ background: '#f59e0b', padding: '6px 10px', borderRadius: 8, fontWeight: 800 }}>
              dobbyauto
            </span>
            <span style={{ color: '#64748b', fontSize: 13 }}>Admin Panel</span>
          </div>
          <h2 style={{ margin: '8px 0 4px' }}>Kaveripattinam Ops Login</h2>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 18 }}>
            Demo credentials: <code>9000000001</code> / <code>admin1234</code>
          </p>
          {loginErr && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: 10, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>
              {loginErr}
            </div>
          )}
          <div style={{ display: 'grid', gap: 12 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              Admin Phone
              <input value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center', padding: 11 }}>
              Sign In to Admin Panel
            </button>
          </div>
        </form>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'drivers', label: `Drivers (${drivers.length})`, icon: Users },
    { id: 'live', label: `Live Trips & SOS (${liveTrips.length})`, icon: MapPin },
    { id: 'fares', label: 'Fares & Commission', icon: IndianRupee },
    { id: 'complaints', label: `Complaints (${complaints.length})`, icon: MessageSquareWarning },
  ];

  const activeSosCount = sosAlerts.filter((s) => s.status === 'active').length;

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <aside style={{ width: 240, background: '#0f172a', color: '#fff', padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span style={{ background: '#f59e0b', color: '#0f172a', padding: '5px 10px', borderRadius: 8, fontWeight: 800 }}>
            dobbyauto
          </span>
          <span style={{ fontSize: 12, color: '#94a3b8' }}>Kaveripattinam</span>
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Today's Completed Rides</div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{summary.today_completed_trips}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Total: {summary.total_completed_trips}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Total Ride GMV</div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>₹{summary.total_gmv}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Platform Commission</div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: '#16a34a' }}>₹{summary.total_commission}</div>
              </div>
              <div className="card">
                <div style={{ color: '#64748b', fontSize: 12 }}>Drivers Online / Approved</div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>
                  {summary.online_drivers} / {summary.approved_drivers}
                </div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Kaveripattinam Live Dispatch Map</h3>
              <LiveMap trips={liveTrips} driverLocations={driverLocations} sosAlerts={sosAlerts} />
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
