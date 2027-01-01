const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

function createInitialState() {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const custId = '22222222-2222-4222-8222-222222222222';
  const drv1Id = '33333333-3333-4333-8333-333333333331';
  const drv2Id = '33333333-3333-4333-8333-333333333332';
  const drv3Id = '33333333-3333-4333-8333-333333333333';
  const fareId = '44444444-4444-4444-8444-444444444441';

  const allowLocalTestLogin = process.env.NODE_ENV === 'development';
  const adminHash = bcrypt.hashSync(allowLocalTestLogin ? '1234' : 'admin1234', 10);
  const testHash = allowLocalTestLogin ? bcrypt.hashSync('1234', 10) : null;
  const testAdminId = '11111111-1111-4111-8111-111111111112';
  const testDriverId = '33333333-3333-4333-8333-333333333334';

  const initial = {
    users: [
      {
        id: adminId,
        name: 'Kaveripattinam Admin',
        phone: '9000000001',
        email: 'admin@dobbyauto.in',
        password_hash: adminHash,
        username: allowLocalTestLogin ? '9000000001' : null,
        role: 'admin',
        language: 'en',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
      {
        id: custId,
        name: 'Aravindhan',
        phone: '9876543210',
        email: 'aravindhan@example.com',
        password_hash: testHash,
        username: allowLocalTestLogin ? '9876543210' : null,
        role: 'customer',
        language: 'ta',
        emergency_contact: '9876500000',
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
      {
        id: drv1Id,
        name: 'Senthil Kumar',
        phone: '9111111111',
        email: null,
        password_hash: testHash,
        username: allowLocalTestLogin ? '9111111111' : null,
        role: 'driver',
        language: 'ta',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
      {
        id: drv2Id,
        name: 'Murugan S',
        phone: '9222222222',
        email: null,
        password_hash: null,
        role: 'driver',
        language: 'ta',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
      {
        id: drv3Id,
        name: 'Karthik R',
        phone: '9333333333',
        email: null,
        password_hash: null,
        role: 'driver',
        language: 'ta',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
    ],
    drivers: [
      {
        user_id: drv1Id,
        vehicle_type: 'auto',
        vehicle_model: 'Bajaj RE Compact',
        seating_capacity: 3,
        vehicle_number: 'TN-24-AB-1042',
        license_number: 'TN2420200012345',
        gov_id_number: 'XXXX-XXXX-4521',
        bank_account: '309100012345',
        ifsc_code: 'SBIN0001234',
        approval_status: 'approved',
        is_online: true,
        upi_id: 'senthil.auto@okaxis',
        commission_balance: '18.00',
        wallet_balance: '1420.00',
        rating_avg: '4.85',
        total_trips: 14,
        created_at: nowIso(),
      },
      {
        user_id: drv2Id,
        vehicle_type: 'auto',
        vehicle_model: 'Piaggio Ape City',
        seating_capacity: 3,
        vehicle_number: 'TN-24-CD-2088',
        license_number: 'TN2420190054321',
        gov_id_number: 'XXXX-XXXX-7890',
        bank_account: '309100054321',
        ifsc_code: 'IOBA0000456',
        approval_status: 'approved',
        is_online: true,
        upi_id: 'murugan.auto@ybl',
        commission_balance: '24.00',
        wallet_balance: '890.00',
        rating_avg: '4.70',
        total_trips: 9,
        created_at: nowIso(),
      },
      {
        user_id: drv3Id,
        vehicle_type: 'sedan',
        vehicle_model: 'Maruti Swift Dzire',
        seating_capacity: 4,
        vehicle_number: 'TN-24-EF-3311',
        license_number: 'TN2420220099887',
        gov_id_number: 'XXXX-XXXX-1122',
        bank_account: '309100099887',
        ifsc_code: 'HDFC0001122',
        approval_status: 'pending',
        is_online: false,
        upi_id: 'karthik.auto@okicici',
        commission_balance: '0.00',
        wallet_balance: '0.00',
        rating_avg: '5.00',
        total_trips: 0,
        created_at: nowIso(),
      },
    ],
    driver_documents: [
      {
        id: uuid(),
        driver_id: drv3Id,
        doc_type: 'dl',
        file_path: 'demo-dl.jpg',
        status: 'pending',
        rejection_reason: null,
        uploaded_at: nowIso(),
      },
      {
        id: uuid(),
        driver_id: drv3Id,
        doc_type: 'rc',
        file_path: 'demo-rc.jpg',
        status: 'pending',
        rejection_reason: null,
        uploaded_at: nowIso(),
      },
    ],
    fare_configs: [
      {
        id: fareId,
        city: 'Kaveripattinam',
        vehicle_type: 'auto',
        trip_type: 'local',
        base_fare: '40.00',
        base_km: '1.50',
        per_km_rate: '18.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        min_fare: '40.00',
        hourly_rate: '0.00',
        waiting_charge: '2.00',
        cancellation_fee: '20.00',
        is_active: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444442',
        city: 'Kaveripattinam',
        vehicle_type: 'mini',
        trip_type: 'local',
        base_fare: '199.00',
        base_km: '4.00',
        per_km_rate: '22.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        is_active: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444443',
        city: 'Kaveripattinam',
        vehicle_type: 'suv',
        trip_type: 'local',
        base_fare: '499.00',
        base_km: '5.00',
        per_km_rate: '35.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        is_active: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        city: 'Kaveripattinam',
        vehicle_type: 'sedan',
        trip_type: 'local',
        base_fare: '249.00',
        base_km: '4.00',
        per_km_rate: '24.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        is_active: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444445',
        city: 'Kaveripattinam',
        vehicle_type: 'tempo',
        trip_type: 'local',
        base_fare: '899.00',
        base_km: '8.00',
        per_km_rate: '42.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        is_active: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444446',
        city: 'Kaveripattinam',
        vehicle_type: 'van',
        trip_type: 'local',
        base_fare: '699.00',
        base_km: '6.00',
        per_km_rate: '38.00',
        per_min_rate: '0.00',
        night_multiplier: '1.25',
        commission_percent: '10.00',
        is_active: true,
      },
    ],
    trips: [
      {
        id: '55555555-5555-4555-8555-555555555551',
        customer_id: custId,
        driver_id: drv1Id,
        vehicle_type: 'auto',
        trip_type: 'local',
        pickup_lat: 12.4231,
        pickup_lng: 78.2169,
        pickup_address: 'Kaveripattinam Bus Stand',
        drop_lat: 12.4292,
        drop_lng: 78.2175,
        drop_address: 'Krishnagiri Road Junction',
        estimated_km: '2.40',
        estimated_fare: '56.00',
        final_fare: '56.00',
        commission_amount: '5.60',
        payment_method: 'cash',
        payment_status: 'paid',
        status: 'completed',
        invoice_number: 'INV-SAMPLE1',
        created_at: nowIso(),
        completed_at: nowIso(),
      },
      {
        id: '55555555-5555-4555-8555-555555555552',
        customer_id: custId,
        driver_id: null,
        vehicle_type: 'sedan',
        trip_type: 'scheduled',
        pickup_lat: 11.6643,
        pickup_lng: 78.146,
        pickup_address: 'Salem Junction',
        drop_lat: 11.7753,
        drop_lng: 78.2093,
        drop_address: 'Yercaud Lake',
        estimated_km: '32.00',
        estimated_fare: '980.00',
        final_fare: null,
        commission_amount: '0.00',
        payment_method: 'upi',
        payment_status: 'pending',
        status: 'cancelled',
        cancel_reason: 'Customer cancelled',
        created_at: nowIso(),
      },
    ],
    ratings: [],
    complaints: [],
    sos_alerts: [],
    commission_ledger: [],
    cities: [
      { id: 'city-salem', name: 'Salem', nameTa: 'சேலம்', tagline: 'Steel City & Yercaud Gateway', lat: 11.6643, lng: 78.1460, startingFare: 149, isPopular: true, color: '#f59e0b' },
      { id: 'city-chennai', name: 'Chennai', nameTa: 'சென்னை', tagline: 'Marina, Airport & IT Corridor', lat: 13.0827, lng: 80.2707, startingFare: 249, isPopular: true, color: '#0ea5e9' },
      { id: 'city-coimbatore', name: 'Coimbatore', nameTa: 'கோயம்புத்தூர்', tagline: 'Manchester of South India', lat: 11.0168, lng: 76.9558, startingFare: 199, isPopular: true, color: '#10b981' },
      { id: 'city-madurai', name: 'Madurai', nameTa: 'மதுரை', tagline: 'Temple City & Heritage Hub', lat: 9.9252, lng: 78.1198, startingFare: 179, isPopular: true, color: '#f97316' },
      { id: 'city-trichy', name: 'Trichy', nameTa: 'திருச்சி', tagline: 'Rockfort & Cauvery Delta', lat: 10.7905, lng: 78.7047, startingFare: 169, isPopular: true, color: '#8b5cf6' },
      { id: 'city-erode', name: 'Erode', nameTa: 'ஈரோடு', tagline: 'Turmeric & Textile Hub', lat: 11.3410, lng: 77.7172, startingFare: 149, isPopular: true, color: '#eab308' },
      { id: 'city-namakkal', name: 'Namakkal', nameTa: 'நாமக்கல்', tagline: 'Kolli Hills & Fort City', lat: 11.2189, lng: 78.1674, startingFare: 139, isPopular: true, color: '#14b8a6' },
      { id: 'city-ooty', name: 'Ooty', nameTa: 'ஊட்டி', tagline: 'Queen of Hill Stations', lat: 11.4102, lng: 76.6950, startingFare: 499, isPopular: true, color: '#22c55e' },
      { id: 'city-kodaikanal', name: 'Kodaikanal', nameTa: 'கொடைக்கானல்', tagline: 'Princess of Hill Stations', lat: 10.2381, lng: 77.4892, startingFare: 549, isPopular: true, color: '#06b6d4' },
      { id: 'city-kaveripattinam', name: 'Kaveripattinam', nameTa: 'காவேரிப்பட்டினம்', tagline: 'Local Hub & Krishnagiri Highway', lat: 12.4231, lng: 78.2169, startingFare: 40, isPopular: true, color: '#FFD000' },
    ],
    travel_packages: [
      { id: 'pkg-yercaud', title: 'Salem to Yercaud Hill Escape', titleTa: 'சேலம் - ஏற்காடு மலைப்பயணம்', from: 'Salem', to: 'Yercaud', duration: '1 Day (8 Hrs / 80 Km)', vehicleType: 'sedan', price: 2499, active: true },
      { id: 'pkg-ooty', title: 'Coimbatore to Ooty & Coonoor', titleTa: 'கோவை - ஊட்டி சுற்றுலா', from: 'Coimbatore', to: 'Ooty', duration: '2 Days / 1 Night', vehicleType: 'suv', price: 5499, active: true },
      { id: 'pkg-hogenakkal', title: 'Kaveripattinam to Hogenakkal Falls', titleTa: 'ஒகேனக்கல் அருவி பயணம்', from: 'Kaveripattinam', to: 'Hogenakkal', duration: '1 Day (10 Hrs)', vehicleType: 'mini', price: 2199, active: true },
      { id: 'pkg-temple', title: 'Madurai - Rameswaram Temple Tour', titleTa: 'மதுரை - ராமேஸ்வரம் ஆன்மீக பயணம்', from: 'Madurai', to: 'Rameswaram', duration: '1 Day (12 Hrs)', vehicleType: 'tempo', price: 6999, active: true },
    ],
    coupons: [
      { id: 'cpn-1', code: 'TNRIDE50', title: 'Flat ₹50 Off on Local Rides', discountType: 'flat', discountValue: 50, minFare: 100, maxDiscount: 50, active: true },
      { id: 'cpn-2', code: 'FIRST20', title: '20% Off (up to ₹100) on First Ride', discountType: 'percent', discountValue: 20, minFare: 80, maxDiscount: 100, active: true },
      { id: 'cpn-3', code: 'OUTSTATION150', title: '₹150 Off on Outstation & Packages', discountType: 'flat', discountValue: 150, minFare: 500, maxDiscount: 150, active: true },
    ],
    banners: [
      { id: 'bnr-1', title: 'TN RIDE Express', subtitle: 'Zero surge local autos & cabs across Tamil Nadu', badge: 'FLAT ₹50 OFF • CODE: TNRIDE50', theme: 'yellow', active: true },
      { id: 'bnr-2', title: 'Hill Station Specials', subtitle: 'Ooty, Kodaikanal & Yercaud outstation packages', badge: 'STARTING ₹2,199', theme: 'dark', active: true },
    ],
    destinations: [
      { id: 'dest-yercaud', cityId: 'city-salem', name: 'Yercaud', nameTa: 'ஏற்காடு', lat: 11.7753, lng: 78.2093 },
      { id: 'dest-ooty', cityId: 'city-ooty', name: 'Ooty Lake', nameTa: 'ஊட்டி ஏரி', lat: 11.4102, lng: 76.695 },
      { id: 'dest-marina', cityId: 'city-chennai', name: 'Marina Beach', nameTa: 'மெரினா கடற்கரை', lat: 13.05, lng: 80.2824 },
      { id: 'dest-meenakshi', cityId: 'city-madurai', name: 'Meenakshi Temple', nameTa: 'மீனாட்சி அம்மன்', lat: 9.9195, lng: 78.1193 },
    ],
    vehicle_categories: [
      { id: 'auto', name: 'Auto', seats: 3, description: 'Local autos for short city hops', is_active: true },
      { id: 'mini', name: 'Mini', seats: 4, description: 'Compact hatchbacks', is_active: true },
      { id: 'sedan', name: 'Sedan', seats: 4, description: 'Comfort sedans', is_active: true },
      { id: 'suv', name: 'SUV', seats: 6, description: 'Family and hill trips', is_active: true },
      { id: 'van', name: 'Van', seats: 8, description: 'Group travel', is_active: true },
      { id: 'tempo', name: 'Tempo Traveller', seats: 12, description: 'Large group tours', is_active: true },
    ],
    vehicles: [],
    favourites: [],
    payments: [],
    status_history: [],
    support_tickets: [],
    notifications: [
      { id: uuid(), user_id: custId, title: 'Welcome to TN RIDE!', message: 'Use code TNRIDE50 for ₹50 off your next ride.', read: false, created_at: nowIso() },
      { id: uuid(), user_id: drv1Id, title: 'Weekend Incentive Active', message: 'Complete 10 trips this weekend to earn ₹350 bonus.', read: false, created_at: nowIso() },
    ],
    withdrawal_requests: [
      { id: uuid(), driver_id: drv1Id, amount: 500, upi_id: 'senthil.auto@okaxis', status: 'paid', created_at: nowIso(), processed_at: nowIso() },
    ],
    audit_logs: [],
    rejected_trips: [],
    trip_messages: [],
  };

  if (allowLocalTestLogin) {
    initial.users.push(
      {
        id: testAdminId,
        name: 'TN Ride Test Admin',
        phone: '9876543212',
        email: 'admin.test@dobbyauto.in',
        password_hash: testHash,
        username: '9876543212',
        role: 'admin',
        language: 'en',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      },
      {
        id: testDriverId,
        name: 'TN Ride Test Driver',
        phone: '9876543211',
        email: null,
        password_hash: testHash,
        username: '9876543211',
        role: 'driver',
        language: 'ta',
        emergency_contact: null,
        fcm_token: null,
        is_active: true,
        profile_completed: true,
        home_address: null,
        home_lat: null,
        home_lng: null,
        work_address: null,
        work_lat: null,
        work_lng: null,
        created_at: nowIso(),
      }
    );
    initial.drivers.push({
      user_id: testDriverId,
      vehicle_type: 'auto',
      vehicle_model: 'Bajaj RE Compact',
      seating_capacity: 3,
      vehicle_number: 'TN-24-TS-4321',
      license_number: 'TN2420200098765',
      gov_id_number: 'XXXX-XXXX-4321',
      bank_account: '309100043210',
      ifsc_code: 'SBIN0001234',
      approval_status: 'approved',
      is_online: true,
      upi_id: 'test.driver@okaxis',
      commission_balance: '0.00',
      wallet_balance: '500.00',
      rating_avg: '5.00',
      total_trips: 0,
      created_at: nowIso(),
    });
  }

  return initial;
}

let state = createInitialState();

function resetDemoState() {
  state = createInitialState();
}

function getDemoState() {
  return state;
}

async function demoQuery(text, params = []) {
  const sql = text.replace(/\s+/g, ' ').trim();

  // USERS
  if (sql.startsWith('SELECT * FROM users WHERE phone = $1')) {
    return { rows: state.users.filter((u) => u.phone === params[0]) };
  }
  if (sql.startsWith('SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1')) {
    return { rows: state.users.filter((u) => u.phone === params[0] && u.id !== params[1]).slice(0, 1).map((u) => ({ id: u.id })) };
  }
  if (sql.startsWith('SELECT * FROM users WHERE auth_provider = $1 AND provider_user_id = $2')) {
    return { rows: state.users.filter((u) => (u.auth_provider || 'phone') === params[0] && u.provider_user_id === params[1]) };
  }
  if (sql.startsWith('SELECT * FROM users WHERE LOWER(email) = LOWER($1)')) {
    const email = String(params[0] || '').toLowerCase();
    return { rows: state.users.filter((u) => u.email && u.email.toLowerCase() === email) };
  }
  if (sql.startsWith('SELECT * FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2')) {
    const uname = String(params[0] || '').toLowerCase();
    return { rows: state.users.filter((u) => u.username && u.username.toLowerCase() === uname && u.id !== params[1]) };
  }
  if (sql.startsWith('SELECT * FROM users WHERE LOWER(username) = LOWER($1)')) {
    const uname = String(params[0] || '').toLowerCase();
    return { rows: state.users.filter((u) => u.username && u.username.toLowerCase() === uname) };
  }
  if (sql.startsWith('UPDATE users SET username = $1, password_hash = $2 WHERE id = $3')) {
    const u = state.users.find((x) => x.id === params[2]);
    if (u) {
      u.username = params[0];
      u.password_hash = params[1];
    }
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('UPDATE users SET phone = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (u) u.phone = params[0];
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('UPDATE users SET avatar_url = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (u) u.avatar_url = params[0];
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('INSERT INTO users (name, phone, email, role, language, auth_provider, provider_user_id, avatar_url, profile_completed)')) {
    const user = {
      id: uuid(),
      name: params[0],
      phone: params[1],
      email: params[2],
      password_hash: null,
      role: params[3],
      language: params[4],
      auth_provider: params[5] || 'phone',
      provider_user_id: params[6] || null,
      avatar_url: params[7] || null,
      emergency_contact: null,
      fcm_token: null,
      is_active: true,
      profile_completed: Boolean(params[8]),
      home_address: null,
      home_lat: null,
      home_lng: null,
      work_address: null,
      work_lat: null,
      work_lng: null,
      created_at: nowIso(),
    };
    state.users.push(user);
    return { rows: [user] };
  }
  if (sql.startsWith("UPDATE users SET auth_provider = $1, provider_user_id = $2, avatar_url = COALESCE($3, avatar_url), name = COALESCE(NULLIF(name, 'User'), $4)")) {
    const u = state.users.find((x) => x.id === params[4]);
    if (u) {
      u.auth_provider = params[0];
      u.provider_user_id = params[1];
      if (params[2]) u.avatar_url = params[2];
      if (!u.name || u.name === 'User') u.name = params[3];
    }
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('INSERT INTO users (name, phone, email, role, language)')) {
    const user = {
      id: uuid(),
      name: params[0],
      phone: params[1],
      email: params[2],
      password_hash: null,
      role: params[3],
      language: params[4],
      emergency_contact: null,
      fcm_token: null,
      is_active: true,
      profile_completed: Boolean(params[0] && params[0] !== 'User'),
      home_address: null,
      home_lat: null,
      home_lng: null,
      work_address: null,
      work_lat: null,
      work_lng: null,
      created_at: nowIso(),
    };
    state.users.push(user);
    return { rows: [user] };
  }
  if (sql.includes("SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'admin'")) {
    return { rows: [{ cnt: state.users.filter((u) => u.role === 'admin').length }] };
  }
  if (sql.startsWith('INSERT INTO users (name, phone, password_hash, role')) {
    const user = {
      id: uuid(),
      name: params[0],
      phone: params[1],
      email: null,
      password_hash: params[2],
      role: 'admin',
      language: 'en',
      emergency_contact: null,
      fcm_token: null,
      is_active: true,
      profile_completed: true,
      home_address: null,
      home_lat: null,
      home_lng: null,
      work_address: null,
      work_lat: null,
      work_lng: null,
      created_at: nowIso(),
    };
    state.users.push(user);
    return { rows: [user] };
  }
  if (sql.includes("FROM users WHERE phone = $1 AND role = 'admin'")) {
    return { rows: state.users.filter((u) => u.phone === params[0] && u.role === 'admin') };
  }
  if (sql.includes('FROM users WHERE id = $1')) {
    return { rows: state.users.filter((u) => u.id === params[0]) };
  }
  if (sql.startsWith('UPDATE users SET language = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (u) u.language = params[0];
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('UPDATE users SET fcm_token = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (u) u.fcm_token = params[0];
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('UPDATE users SET emergency_contact = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (u) u.emergency_contact = params[0];
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('UPDATE users SET name = $1, email = $2, emergency_contact = $3, phone = COALESCE($11, phone), profile_completed = TRUE')) {
    const u = state.users.find((x) => x.id === params[9]);
    if (u) {
      u.name = params[0];
      u.email = params[1];
      u.emergency_contact = params[2];
      if (params[10]) u.phone = params[10];
      u.profile_completed = true;
      u.home_address = params[3];
      u.home_lat = params[4];
      u.home_lng = params[5];
      u.work_address = params[6];
      u.work_lat = params[7];
      u.work_lng = params[8];
    }
    return { rows: u ? [u] : [] };
  }
  if (sql.startsWith('SELECT id, fcm_token FROM users WHERE id = ANY($1::uuid[])')) {
    const ids = params[0] || [];
    return { rows: state.users.filter((u) => ids.includes(u.id) && u.fcm_token) };
  }
  if (sql.startsWith('SELECT id, phone, fcm_token FROM users WHERE id = ANY($1::uuid[])')) {
    const ids = params[0] || [];
    return { rows: state.users.filter((u) => ids.includes(u.id)) };
  }
  if (sql.startsWith('SELECT fcm_token, language FROM users WHERE id = $1')) {
    return { rows: state.users.filter((u) => u.id === params[0]) };
  }
  if (sql.startsWith('SELECT fcm_token, language, phone, name FROM users WHERE id = $1')) {
    return { rows: state.users.filter((u) => u.id === params[0]) };
  }
  if (sql.includes("FROM users WHERE role = 'customer'")) {
    return {
      rows: state.users
        .filter((u) => u.role === 'customer')
        .map((u) => ({
          id: u.id,
          name: u.name,
          phone: u.phone,
          home_address: u.home_address,
          work_address: u.work_address,
          is_active: u.is_active !== false,
          is_verified: Boolean(u.is_verified),
          created_at: u.created_at,
        })),
    };
  }
  if (
    sql.startsWith('SELECT id, name, phone FROM users WHERE id = $1') ||
    sql.startsWith('SELECT id, name, phone, email FROM users WHERE id = $1')
  ) {
    return {
      rows: state.users
        .filter((u) => u.id === params[0])
        .map((u) => ({ id: u.id, name: u.name, phone: u.phone, email: u.email || null })),
    };
  }

  // FARE CONFIGS
  if (sql.includes('FROM fare_configs WHERE city = $1 AND vehicle_type = $2 AND trip_type = $3')) {
    return {
      rows: state.fare_configs.filter(
        (f) => f.city === params[0] && f.vehicle_type === params[1] && f.trip_type === params[2] && f.is_active
      ),
    };
  }
  if (sql.startsWith('SELECT * FROM fare_configs ORDER BY')) {
    return { rows: [...state.fare_configs] };
  }
  if (sql.startsWith('UPDATE fare_configs SET base_fare = $1')) {
    const f = state.fare_configs.find((x) => x.id === params[6]);
    if (!f) return { rows: [] };
    f.base_fare = Number(params[0]).toFixed(2);
    f.base_km = Number(params[1]).toFixed(2);
    f.per_km_rate = Number(params[2]).toFixed(2);
    f.night_multiplier = Number(params[3]).toFixed(2);
    f.commission_percent = Number(params[4]).toFixed(2);
    f.is_active = Boolean(params[5]);
    return { rows: [f] };
  }

  // DRIVERS
  if (sql.startsWith('INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, upi_id)')) {
    let drv = state.drivers.find((d) => d.user_id === params[0]);
    if (drv) {
      drv.vehicle_type = params[1];
      drv.vehicle_number = params[2];
      drv.license_number = params[3];
      drv.upi_id = params[4];
    } else {
      drv = {
        user_id: params[0],
        vehicle_type: params[1],
        vehicle_number: params[2],
        license_number: params[3],
        approval_status: 'pending',
        is_online: false,
        upi_id: params[4],
        commission_balance: '0.00',
        rating_avg: '5.00',
        total_trips: 0,
        created_at: nowIso(),
      };
      state.drivers.push(drv);
    }
    return { rows: [drv] };
  }
  if (sql.startsWith('SELECT * FROM drivers WHERE user_id = $1')) {
    return { rows: state.drivers.filter((d) => d.user_id === params[0]) };
  }
  if (sql.startsWith('SELECT commission_balance FROM drivers WHERE user_id = $1')) {
    return { rows: state.drivers.filter((d) => d.user_id === params[0]) };
  }
  if (sql.startsWith('UPDATE drivers SET is_online = $1 WHERE user_id = $2')) {
    const d = state.drivers.find((x) => x.user_id === params[1]);
    if (d) d.is_online = params[0];
    return { rows: d ? [d] : [] };
  }
  if (sql.includes('FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = $1')) {
    const u = state.users.find((x) => x.id === params[0]);
    const d = state.drivers.find((x) => x.user_id === params[0]);
    if (!u || !d) return { rows: [] };
    return {
      rows: [{
        name: u.name,
        phone: u.phone,
        vehicle_number: d.vehicle_number,
        upi_id: d.upi_id,
        rating_avg: d.rating_avg,
      }],
    };
  }
  if (sql.includes('FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN driver_documents')) {
    const rows = state.drivers.map((d) => {
      const u = state.users.find((x) => x.id === d.user_id) || {};
      const docs = state.driver_documents
        .filter((doc) => doc.driver_id === d.user_id)
        .map((doc) => ({
          id: doc.id,
          doc_type: doc.doc_type,
          status: doc.status,
          uploaded_at: doc.uploaded_at,
        }));
      return {
        ...d,
        name: u.name,
        phone: u.phone,
        user_created_at: u.created_at,
        documents: docs,
      };
    });
    return { rows };
  }
  if (sql.startsWith('UPDATE drivers SET approval_status = $1')) {
    const d = state.drivers.find((x) => x.user_id === params[1]);
    if (!d) return { rows: [] };
    d.approval_status = params[0];
    if (params[0] !== 'approved') d.is_online = false;
    return { rows: [d] };
  }
  if (sql.startsWith('UPDATE drivers SET commission_balance = GREATEST(0, commission_balance - $1)')) {
    const d = state.drivers.find((x) => x.user_id === params[1]);
    if (!d) return { rows: [] };
    d.commission_balance = Math.max(0, Number(d.commission_balance) - Number(params[0])).toFixed(2);
    return { rows: [d] };
  }
  if (sql.startsWith('UPDATE drivers SET total_trips = total_trips + 1')) {
    const d = state.drivers.find((x) => x.user_id === params[1]);
    if (d) {
      d.total_trips += 1;
      d.commission_balance = (Number(d.commission_balance) + Number(params[0])).toFixed(2);
    }
    return { rows: d ? [d] : [] };
  }
  if (sql.startsWith('UPDATE drivers SET rating_avg =')) {
    const d = state.drivers.find((x) => x.user_id === params[0]);
    if (d) {
      const driverRatings = state.ratings.filter((r) => r.to_user_id === params[0]);
      if (driverRatings.length > 0) {
        const avg = driverRatings.reduce((sum, r) => sum + r.stars, 0) / driverRatings.length;
        d.rating_avg = avg.toFixed(2);
      }
    }
    return { rows: d ? [d] : [] };
  }

  // DRIVER DOCUMENTS
  if (sql.startsWith('SELECT id, doc_type, status, rejection_reason, uploaded_at FROM driver_documents')) {
    return { rows: state.driver_documents.filter((doc) => doc.driver_id === params[0]) };
  }
  if (sql.startsWith('INSERT INTO driver_documents')) {
    const doc = {
      id: uuid(),
      driver_id: params[0],
      doc_type: params[1],
      file_path: params[2],
      status: 'pending',
      rejection_reason: null,
      uploaded_at: nowIso(),
    };
    state.driver_documents.push(doc);
    return { rows: [doc] };
  }
  if (sql.startsWith('SELECT file_path FROM driver_documents WHERE id = $1')) {
    return { rows: state.driver_documents.filter((doc) => doc.id === params[0] && doc.driver_id === params[1]) };
  }
  if (sql.startsWith("UPDATE driver_documents SET status = 'approved' WHERE driver_id = $1")) {
    state.driver_documents.filter((d) => d.driver_id === params[0]).forEach((d) => { d.status = 'approved'; });
    return { rows: [] };
  }

  // TRIPS
  if (sql.includes("WHERE driver_id = $1 AND status IN ('accepted', 'arrived', 'started')")) {
    return {
      rows: state.trips.filter(
        (t) => t.driver_id === params[0] && ['accepted', 'arrived', 'started'].includes(t.status)
      ),
    };
  }
  if (sql.includes("WHERE customer_id = $1 AND status IN ('requested', 'accepted', 'arrived', 'started')")) {
    return {
      rows: state.trips.filter(
        (t) => t.customer_id === params[0] && ['requested', 'accepted', 'arrived', 'started'].includes(t.status)
      ),
    };
  }
  if (sql.startsWith('INSERT INTO trips')) {
    const trip = {
      id: uuid(),
      customer_id: params[0],
      driver_id: null,
      vehicle_type: params[1],
      trip_type: params[2],
      pickup_lat: params[3],
      pickup_lng: params[4],
      pickup_address: params[5],
      drop_lat: params[6],
      drop_lng: params[7],
      drop_address: params[8],
      estimated_km: String(params[9]),
      estimated_fare: Number(params[10]).toFixed(2),
      final_fare: null,
      commission_amount: '0.00',
      ride_otp: null,
      ride_otp_hash: null,
      ride_otp_expires_at: null,
      ride_otp_attempts: 0,
      ride_otp_locked: false,
      ride_otp_used: false,
      ride_otp_resend_count: 0,
      ride_otp_last_sent_at: null,
      payment_method: params[11],
      payment_status: 'pending',
      pickup_note: params[12] || null,
      rider_name: params[13] || null,
      rider_phone: params[14] || null,
      passenger_count: params[15] || 1,
      goods_details: params[16] || null,
      scheduled_at: params[17] || null,
      status: 'requested',
      cancelled_by: null,
      cancel_reason: null,
      created_at: nowIso(),
      started_at: null,
      completed_at: null,
    };
    state.trips.unshift(trip);
    return { rows: [trip] };
  }
  if (sql.includes('WHERE t.driver_id = $1') && sql.includes("t.status IN ('requested', 'accepted', 'arrived', 'started')")) {
    const t = state.trips.find(
      (x) => x.driver_id === params[0] && ['requested', 'accepted', 'arrived', 'started'].includes(x.status)
    );
    if (!t) return { rows: [] };
    const du = state.users.find((u) => u.id === t.driver_id) || {};
    const d = state.drivers.find((drv) => drv.user_id === t.driver_id) || {};
    const cu = state.users.find((u) => u.id === t.customer_id) || {};
    return {
      rows: [{
        ...t,
        driver_name: du.name || null,
        driver_phone: du.phone || null,
        vehicle_number: d.vehicle_number || null,
        driver_upi_id: d.upi_id || null,
        driver_rating: d.rating_avg || null,
        customer_name: cu.name || null,
        customer_phone: cu.phone || null,
      }],
    };
  }
  if (sql.includes('WHERE t.customer_id = $1') && sql.includes("t.status IN ('requested', 'accepted', 'arrived', 'started')")) {
    const t = state.trips.find(
      (x) => x.customer_id === params[0] && ['requested', 'accepted', 'arrived', 'started'].includes(x.status)
    );
    if (!t) return { rows: [] };
    const du = state.users.find((u) => u.id === t.driver_id) || {};
    const d = state.drivers.find((drv) => drv.user_id === t.driver_id) || {};
    return {
      rows: [{
        ...t,
        driver_name: du.name || null,
        driver_phone: du.phone || null,
        vehicle_number: d.vehicle_number || null,
        driver_upi_id: d.upi_id || null,
        driver_rating: d.rating_avg || null,
      }],
    };
  }
  if (sql.includes('WHERE t.driver_id = $1 ORDER BY t.created_at DESC')) {
    const rows = state.trips
      .filter((t) => t.driver_id === params[0])
      .map((t) => {
        const du = state.users.find((u) => u.id === t.driver_id) || {};
        const d = state.drivers.find((drv) => drv.user_id === t.driver_id) || {};
        return { ...t, driver_name: du.name || null, vehicle_number: d.vehicle_number || null };
      });
    return { rows };
  }
  if (sql.includes('WHERE t.customer_id = $1 ORDER BY t.created_at DESC')) {
    const rows = state.trips
      .filter((t) => t.customer_id === params[0])
      .map((t) => {
        const du = state.users.find((u) => u.id === t.driver_id) || {};
        const d = state.drivers.find((drv) => drv.user_id === t.driver_id) || {};
        return { ...t, driver_name: du.name || null, vehicle_number: d.vehicle_number || null };
      });
    return { rows };
  }
  if (sql.startsWith('SELECT * FROM trips WHERE id = $1 AND customer_id = $2')) {
    return { rows: state.trips.filter((t) => t.id === params[0] && t.customer_id === params[1]) };
  }
  if (sql.startsWith('SELECT * FROM trips WHERE id = $1 AND driver_id = $2 AND status = \'started\'')) {
    return { rows: state.trips.filter((t) => t.id === params[0] && t.driver_id === params[1] && t.status === 'started') };
  }
  if (sql.startsWith('SELECT * FROM trips WHERE id = $1 AND driver_id = $2')) {
    return { rows: state.trips.filter((t) => t.id === params[0] && t.driver_id === params[1]) };
  }
  if (sql.startsWith('SELECT * FROM payments WHERE trip_id = $1')) {
    return { rows: (state.payments || []).filter((p) => p.trip_id === params[0]) };
  }
  if (sql.startsWith('SELECT * FROM payments WHERE razorpay_order_id = $1')) {
    return { rows: (state.payments || []).filter((p) => p.razorpay_order_id === params[0]) };
  }
  if (sql.startsWith('SELECT * FROM payments WHERE razorpay_qr_id = $1')) {
    return { rows: (state.payments || []).filter((p) => p.razorpay_qr_id === params[0]) };
  }
  if (sql.startsWith('SELECT * FROM payments WHERE webhook_event_id = $1')) {
    return { rows: (state.payments || []).filter((p) => p.webhook_event_id === params[0]) };
  }
  if (sql.startsWith('SELECT * FROM payments WHERE razorpay_payment_id = $1')) {
    return { rows: (state.payments || []).filter((p) => p.razorpay_payment_id === params[0]) };
  }
  if (sql.startsWith('UPDATE payments SET razorpay_order_id = $1, razorpay_qr_id = $2, qr_image_url = $3, amount = $4, status = $5, updated_at = NOW() WHERE trip_id = $6')) {
    const p = (state.payments || []).find((x) => x.trip_id === params[5]);
    if (!p) return { rows: [] };
    p.razorpay_order_id = params[0];
    p.razorpay_qr_id = params[1];
    p.qr_image_url = params[2];
    p.amount = params[3];
    p.status = params[4];
    p.updated_at = nowIso();
    return { rows: [p] };
  }
  if (sql.startsWith('UPDATE payments SET status = $1, razorpay_payment_id = COALESCE($2, razorpay_payment_id), razorpay_signature = COALESCE($3, razorpay_signature), webhook_event_id = COALESCE($4, webhook_event_id), failure_reason = $5, updated_at = NOW() WHERE trip_id = $6')) {
    const p = (state.payments || []).find((x) => x.trip_id === params[5]);
    if (!p) return { rows: [] };
    p.status = params[0];
    if (params[1]) p.razorpay_payment_id = params[1];
    if (params[2]) p.razorpay_signature = params[2];
    if (params[3]) p.webhook_event_id = params[3];
    p.failure_reason = params[4] || null;
    p.updated_at = nowIso();
    return { rows: [p] };
  }
  if (sql.startsWith('UPDATE trips SET payment_status = $1 WHERE id = $2')) {
    const t = state.trips.find((x) => x.id === params[1]);
    if (!t) return { rows: [] };
    t.payment_status = params[0];
    return { rows: [t] };
  }
  if (sql.startsWith('SELECT * FROM trips WHERE id = $1')) {
    return { rows: state.trips.filter((t) => t.id === params[0]) };
  }
  if (sql.includes("t.status = 'requested'") && sql.includes('t.driver_id IS NULL')) {
    const rows = state.trips
      .filter((t) => t.status === 'requested' && !t.driver_id)
      .map((t) => {
        const cu = state.users.find((u) => u.id === t.customer_id) || {};
        return { ...t, customer_name: cu.name || null, customer_phone: cu.phone || null };
      });
    return { rows };
  }
  if (sql.startsWith("UPDATE trips SET status = 'cancelled'")) {
    const t = state.trips.find((x) => x.id === params[2]);
    if (!t) return { rows: [] };
    t.status = 'cancelled';
    t.cancelled_by = params[0];
    t.cancel_reason = params[1];
    t.ride_otp_used = true;
    t.ride_otp = null;
    return { rows: [t] };
  }
  if (sql.startsWith('UPDATE trips SET') && sql.includes('ride_otp_hash = $2')) {
    const t = state.trips.find((x) => x.id === params[4]);
    if (!t) return { rows: [] };
    t.ride_otp = params[0];
    t.ride_otp_hash = params[1];
    t.ride_otp_expires_at = params[2];
    t.ride_otp_attempts = 0;
    t.ride_otp_locked = false;
    t.ride_otp_used = false;
    t.ride_otp_resend_count = params[3];
    t.ride_otp_last_sent_at = nowIso();
    return { rows: [t] };
  }
  if (sql.startsWith('UPDATE trips SET ride_otp_attempts = $1, ride_otp_locked = $2 WHERE id = $3')) {
    const t = state.trips.find((x) => x.id === params[2]);
    if (!t) return { rows: [] };
    t.ride_otp_attempts = params[0];
    t.ride_otp_locked = Boolean(params[1]);
    return { rows: [t] };
  }
  if (sql.startsWith('UPDATE trips SET ride_otp_used = TRUE, ride_otp = NULL WHERE id = $1')) {
    const t = state.trips.find((x) => x.id === params[0]);
    if (!t) return { rows: [] };
    t.ride_otp_used = true;
    t.ride_otp = null;
    return { rows: [t] };
  }
  if (sql.startsWith("UPDATE trips SET driver_id = $1, status = 'accepted'")) {
    const t = state.trips.find((x) => x.id === params[1] && x.status === 'requested' && !x.driver_id);
    if (!t) return { rows: [] };
    t.driver_id = params[0];
    t.status = 'accepted';
    return { rows: [t] };
  }
  if (sql.startsWith("UPDATE trips SET status = 'arrived'")) {
    const t = state.trips.find((x) => x.id === params[0] && x.driver_id === params[1] && x.status === 'accepted');
    if (!t) return { rows: [] };
    t.status = 'arrived';
    return { rows: [t] };
  }
  if (sql.startsWith("UPDATE trips SET status = 'started'")) {
    const t = state.trips.find((x) => x.id === params[0]);
    if (!t) return { rows: [] };
    t.status = 'started';
    t.started_at = nowIso();
    return { rows: [t] };
  }
  if (sql.startsWith("UPDATE trips SET status = 'completed'")) {
    const t = state.trips.find((x) => x.id === params[3]);
    if (!t) return { rows: [] };
    t.status = 'completed';
    t.final_fare = Number(params[0]).toFixed(2);
    t.commission_amount = Number(params[1]).toFixed(2);
    t.payment_method = params[2];
    t.payment_status = params[2] === 'cash' ? 'paid' : (t.payment_status === 'paid' ? 'paid' : 'pending');
    t.completed_at = nowIso();
    return { rows: [t] };
  }
  if (sql.includes("WHERE driver_id = $1 AND status = 'completed'")) {
    const completed = state.trips.filter((t) => t.driver_id === params[0] && t.status === 'completed');
    return {
      rows: [{
        completed_trips: completed.length,
        total_fare_collected: completed.reduce((s, t) => s + Number(t.final_fare || 0), 0).toFixed(2),
        total_commission: completed.reduce((s, t) => s + Number(t.commission_amount || 0), 0).toFixed(2),
      }],
    };
  }
  if (sql.includes("WHERE t.status IN ('requested', 'accepted', 'arrived', 'started')")) {
    const rows = state.trips
      .filter((t) => ['requested', 'accepted', 'arrived', 'started'].includes(t.status))
      .map((t) => {
        const cu = state.users.find((u) => u.id === t.customer_id) || {};
        const du = state.users.find((u) => u.id === t.driver_id) || {};
        const d = state.drivers.find((drv) => drv.user_id === t.driver_id) || {};
        return {
          ...t,
          customer_name: cu.name,
          customer_phone: cu.phone,
          driver_name: du.name || null,
          driver_phone: du.phone || null,
          vehicle_number: d.vehicle_number || null,
        };
      });
    return { rows };
  }

  // RATINGS
  if (sql.startsWith('INSERT INTO ratings')) {
    const existing = state.ratings.find((r) => r.trip_id === params[0]);
    if (existing) {
      const err = new Error('Duplicate rating');
      err.code = '23505';
      throw err;
    }
    const r = {
      id: uuid(),
      trip_id: params[0],
      from_user_id: params[1],
      to_user_id: params[2],
      stars: params[3],
      comment: params[4],
      created_at: nowIso(),
    };
    state.ratings.push(r);
    return { rows: [r] };
  }

  // SOS ALERTS
  if (sql.startsWith('INSERT INTO sos_alerts')) {
    const alert = {
      id: uuid(),
      trip_id: params[0],
      user_id: params[1],
      lat: params[2],
      lng: params[3],
      status: 'active',
      created_at: nowIso(),
    };
    state.sos_alerts.unshift(alert);
    return { rows: [alert] };
  }
  if (sql.includes('FROM sos_alerts s JOIN users u')) {
    const rows = state.sos_alerts.map((s) => {
      const u = state.users.find((x) => x.id === s.user_id) || {};
      return { ...s, name: u.name, phone: u.phone, emergency_contact: u.emergency_contact };
    });
    return { rows };
  }
  if (sql.startsWith("UPDATE sos_alerts SET status = 'resolved'")) {
    const s = state.sos_alerts.find((x) => x.id === params[0]);
    if (!s) return { rows: [] };
    s.status = 'resolved';
    return { rows: [s] };
  }

  // COMPLAINTS
  if (sql.startsWith('INSERT INTO complaints')) {
    const c = {
      id: uuid(),
      trip_id: params[0],
      raised_by_user_id: params[1],
      category: params[2],
      description: params[3],
      status: 'open',
      admin_note: null,
      created_at: nowIso(),
    };
    state.complaints.unshift(c);
    return { rows: [c] };
  }
  if (sql.includes('FROM complaints c JOIN users u')) {
    const rows = state.complaints.map((c) => {
      const u = state.users.find((x) => x.id === c.raised_by_user_id) || {};
      return { ...c, user_name: u.name, user_phone: u.phone };
    });
    return { rows };
  }
  if (sql.startsWith('UPDATE complaints SET status = $1')) {
    const c = state.complaints.find((x) => x.id === params[2]);
    if (!c) return { rows: [] };
    c.status = params[0];
    if (params[1] != null) c.admin_note = params[1];
    return { rows: [c] };
  }

  // COMMISSION LEDGER
  if (sql.startsWith('INSERT INTO commission_ledger')) {
    const entry = {
      id: uuid(),
      driver_id: params[0],
      trip_id: sql.includes('trip_fee') ? params[1] : null,
      amount: Number(sql.includes('trip_fee') ? params[2] : params[1]).toFixed(2),
      type: sql.includes('trip_fee') ? 'trip_fee' : 'settlement',
      note: sql.includes('trip_fee') ? params[3] : params[2],
      created_at: nowIso(),
    };
    state.commission_ledger.unshift(entry);
    return { rows: [entry] };
  }
  if (sql.startsWith('SELECT * FROM commission_ledger WHERE driver_id = $1')) {
    return { rows: state.commission_ledger.filter((l) => l.driver_id === params[0]).slice(0, 20) };
  }

  // ADMIN SUMMARY REPORT
  if (sql.includes('AS total_completed_trips')) {
    const completed = state.trips.filter((t) => t.status === 'completed');
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayCompleted = completed.filter((t) => (t.completed_at || '').startsWith(todayPrefix));
    return {
      rows: [{
        total_completed_trips: completed.length,
        today_completed_trips: todayCompleted.length,
        total_gmv: completed.reduce((s, t) => s + Number(t.final_fare || 0), 0).toFixed(2),
        total_commission: completed.reduce((s, t) => s + Number(t.commission_amount || 0), 0).toFixed(2),
        approved_drivers: state.drivers.filter((d) => d.approval_status === 'approved').length,
        online_drivers: state.drivers.filter((d) => d.is_online).length,
        active_sos: state.sos_alerts.filter((s) => s.status === 'active').length,
      }],
    };
  }

  if (sql.startsWith('UPDATE trips SET coupon_code = $1, discount_amount = $2, invoice_number = $3')) {
    const t = state.trips.find((x) => x.id === params[5]);
    if (!t) return { rows: [] };
    t.coupon_code = params[0];
    t.discount_amount = Number(params[1] || 0).toFixed(2);
    t.invoice_number = params[2];
    t.fare_breakdown = params[3];
    t.rental_hours = params[4];
    return { rows: [t] };
  }
  if (sql.startsWith('SELECT id, customer_id, driver_id FROM trips WHERE id = $1')) {
    return { rows: state.trips.filter((t) => t.id === params[0]) };
  }
  if (sql.startsWith('UPDATE trips SET stops = $1 WHERE id = $2')) {
    const t = state.trips.find((x) => x.id === params[1]);
    if (!t) return { rows: [] };
    t.stops = typeof params[0] === 'string' ? JSON.parse(params[0]) : (params[0] || []);
    return { rows: [t] };
  }
  if (sql.startsWith('UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4')) {
    const t = state.trips.find((x) => x.id === params[3]);
    if (!t) return { rows: [] };
    t.dispatch_round = Number(params[0] || 0);
    t.dispatch_next_at = params[1] ? new Date(params[1]).toISOString() : null;
    t.dispatch_notified = typeof params[2] === 'string' ? JSON.parse(params[2]) : (params[2] || []);
    return { rows: [t] };
  }
  if (sql.startsWith("SELECT * FROM trips WHERE status = 'requested' AND driver_id IS NULL AND dispatch_next_at IS NOT NULL")) {
    const now = Date.now();
    return {
      rows: state.trips.filter(
        (t) =>
          t.status === 'requested' &&
          !t.driver_id &&
          t.dispatch_next_at &&
          new Date(t.dispatch_next_at).getTime() <= now
      ),
    };
  }
  if (sql.startsWith('INSERT INTO trip_messages (trip_id, sender_id, sender_role, sender_name, text)')) {
    if (!state.trip_messages) state.trip_messages = [];
    const msg = {
      id: uuid(),
      trip_id: params[0],
      sender_id: params[1],
      sender_role: params[2],
      sender_name: params[3],
      text: params[4],
      created_at: nowIso(),
    };
    state.trip_messages.push(msg);
    return { rows: [msg] };
  }
  if (sql.startsWith('SELECT * FROM trip_messages WHERE trip_id = $1 ORDER BY created_at ASC')) {
    const rows = (state.trip_messages || []).filter((m) => m.trip_id === params[0]);
    return { rows };
  }
  if (sql.startsWith('SELECT t.*, du.name AS driver_name, du.phone AS driver_phone, d.vehicle_number, d.upi_id AS driver_upi_id FROM trips t')) {
    const t = state.trips.find((x) => x.id === params[0]);
    if (!t) return { rows: [] };
    const du = t.driver_id ? state.users.find((u) => u.id === t.driver_id) : null;
    const drv = t.driver_id ? state.drivers.find((d) => d.user_id === t.driver_id) : null;
    return {
      rows: [{
        ...t,
        driver_name: du?.name || null,
        driver_phone: du?.phone || null,
        vehicle_number: drv?.vehicle_number || null,
        driver_upi_id: drv?.upi_id || null,
      }],
    };
  }
  if (sql.startsWith('UPDATE users SET is_active = $1, is_verified = $2 WHERE id = $3')) {
    const u = state.users.find((x) => x.id === params[2]);
    if (!u) return { rows: [] };
    u.is_active = Boolean(params[0]);
    u.is_verified = Boolean(params[1]);
    return { rows: [u] };
  }
  if (sql.startsWith('UPDATE users SET password_hash = $1 WHERE id = $2')) {
    const u = state.users.find((x) => x.id === params[1]);
    if (!u) return { rows: [] };
    u.password_hash = params[0];
    return { rows: [u] };
  }
  if (sql.startsWith("SELECT id, name, phone, home_address, work_address, is_active, is_verified, created_at FROM users WHERE role = 'customer'")) {
    return {
      rows: state.users
        .filter((u) => u.role === 'customer')
        .map((u) => ({
          id: u.id,
          name: u.name,
          phone: u.phone,
          home_address: u.home_address,
          work_address: u.work_address,
          is_active: u.is_active !== false,
          is_verified: Boolean(u.is_verified),
          created_at: u.created_at,
        })),
    };
  }

  throw new Error(`[DEMO_MODE] Unhandled SQL query: ${sql}`);
}

module.exports = { demoQuery, resetDemoState, getDemoState };
