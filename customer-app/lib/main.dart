import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:url_launcher/url_launcher.dart';
import 'config.dart';

void main() => runApp(const TnRideCustomerApp());

const _gold = Color(0xFFFACC15);
const _amber = Color(0xFFF59E0B);
const _dark = Color(0xFF111827);
const _cream = Color(0xFFFFFDF5);

class TnRideCustomerApp extends StatelessWidget {
  const TnRideCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TN RIDE — dobbyauto',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: _cream,
        colorScheme: ColorScheme.fromSeed(seedColor: _amber, primary: _gold),
        useMaterial3: true,
      ),
      home: const CustomerRootPage(),
    );
  }
}

class CustomerRootPage extends StatefulWidget {
  const CustomerRootPage({super.key});
  @override
  State<CustomerRootPage> createState() => _CustomerRootPageState();
}

class _CustomerRootPageState extends State<CustomerRootPage> {
  String _lang = 'en';
  String _token = '';
  bool _otpStep = false;
  int _tab = 2;

  final _phoneCtrl = TextEditingController();
  final _nameCtrl = TextEditingController(text: 'Aravindhan');
  final _otpCtrl = TextEditingController();
  String _demoSmsBanner = '';

  String _vehicleType = 'auto';
  LatLng _pickup = const LatLng(12.4231, 78.2169);
  String _pickupAddr = 'Kaveripattinam Bus Stand';
  LatLng _drop = const LatLng(12.4292, 78.2175);
  String _dropAddr = 'Krishnagiri Road Junction';
  LatLng? _driverLoc;

  List<dynamic> _landmarks = [];
  Map<String, dynamic>? _estimate;
  Map<String, dynamic>? _activeTrip;
  List<dynamic> _history = [];
  io.Socket? _socket;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _loadLandmarks();
    _restoreSession();
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
      };

  Future<void> _loadLandmarks() async {
    try {
      final res = await http.get(Uri.parse('${AppConfig.apiBase}/landmarks'));
      if (res.statusCode == 200) {
        setState(() => _landmarks = jsonDecode(res.body)['landmarks'] ?? []);
      }
    } catch (_) {}
  }

  Future<void> _restoreSession() async {
    final prefs = await SharedPreferences.getInstance();
    final t = prefs.getString('cust_token') ?? '';
    if (t.isNotEmpty) {
      setState(() => _token = t);
      _connectSocket();
      _refreshTrips();
    }
  }

  void _connectSocket() {
    _socket?.dispose();
    _socket = io.io(
      AppConfig.socketBase,
      io.OptionBuilder().setTransports(['websocket']).setAuth({'token': _token}).build(),
    );
    _socket!.on('trip:status_changed', (_) => _refreshTrips());
    _socket!.on('trip:driver_location', (loc) {
      if (mounted && loc is Map) {
        setState(() => _driverLoc = LatLng((loc['lat'] as num).toDouble(), (loc['lng'] as num).toDouble()));
      }
    });
  }

  Future<void> _sendOtp() async {
    setState(() {
      _error = '';
      _demoSmsBanner = '';
    });
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/auth/send-otp'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'phone': _phoneCtrl.text.trim()}),
    );
    final data = jsonDecode(res.body);
    if (res.statusCode == 200) {
      setState(() {
        _otpStep = true;
        _demoSmsBanner = [data['demoSmsText'], data['demoWhatsAppText']].where((v) => v != null && v.toString().isNotEmpty).join(' • ');
      });
    } else {
      setState(() => _error = data['error'] ?? 'Failed to send OTP');
    }
  }

  Future<void> _verifyAndLogin() async {
    setState(() => _error = '');
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'phone': _phoneCtrl.text.trim(),
        'name': _nameCtrl.text.trim(),
        'role': 'customer',
        'language': _lang,
        'otp': _otpCtrl.text.trim(),
      }),
    );
    final data = jsonDecode(res.body);
    if (res.statusCode != 200) {
      setState(() => _error = data['error'] ?? 'Login failed');
      return;
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('cust_token', data['token']);
    setState(() => _token = data['token']);
    _connectSocket();
    _refreshTrips();
  }

  Future<void> _refreshTrips() async {
    final activeRes = await http.get(Uri.parse('${AppConfig.apiBase}/trips/active'), headers: _headers);
    final histRes = await http.get(Uri.parse('${AppConfig.apiBase}/trips/history'), headers: _headers);
    if (activeRes.statusCode == 200) setState(() => _activeTrip = jsonDecode(activeRes.body)['trip']);
    if (histRes.statusCode == 200) setState(() => _history = jsonDecode(histRes.body)['trips'] ?? []);
  }

  Future<void> _getEstimate() async {
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/trips/estimate'),
      headers: _headers,
      body: jsonEncode({
        'pickupLat': _pickup.latitude,
        'pickupLng': _pickup.longitude,
        'dropLat': _drop.latitude,
        'dropLng': _drop.longitude,
        'vehicleType': _vehicleType,
        'tripType': 'local',
      }),
    );
    if (res.statusCode == 200) setState(() => _estimate = jsonDecode(res.body));
  }

  Future<void> _bookNow() async {
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/trips'),
      headers: _headers,
      body: jsonEncode({
        'pickupLat': _pickup.latitude,
        'pickupLng': _pickup.longitude,
        'pickupAddress': _pickupAddr,
        'dropLat': _drop.latitude,
        'dropLng': _drop.longitude,
        'dropAddress': _dropAddr,
        'vehicleType': _vehicleType,
        'tripType': 'local',
        'paymentMethod': 'upi',
      }),
    );
    if (res.statusCode == 201) {
      setState(() {
        _activeTrip = jsonDecode(res.body)['trip'];
        _estimate = null;
      });
    }
  }

  Future<void> _triggerSos() async {
    if (_activeTrip == null) return;
    await http.post(
      Uri.parse('${AppConfig.apiBase}/trips/${_activeTrip!['id']}/sos'),
      headers: _headers,
      body: jsonEncode({'lat': _pickup.latitude, 'lng': _pickup.longitude}),
    );
    final tel = Uri.parse('tel:112');
    if (await canLaunchUrl(tel)) await launchUrl(tel);
  }

  @override
  Widget build(BuildContext context) {
    final isTa = _lang == 'ta';
    return Scaffold(
      appBar: AppBar(
        backgroundColor: _cream,
        elevation: 0,
        title: Image.asset('assets/tn-ride-logo.png', height: 48),
        actions: [
          if (_token.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: CircleAvatar(
                backgroundColor: _gold,
                child: Text((_nameCtrl.text.isEmpty ? 'R' : _nameCtrl.text[0]).toUpperCase(), style: const TextStyle(color: _dark, fontWeight: FontWeight.w900)),
              ),
            )
          else
            TextButton(
              onPressed: () => setState(() => _lang = isTa ? 'en' : 'ta'),
              child: Text(isTa ? 'EN' : 'தமிழ்', style: const TextStyle(color: _dark, fontWeight: FontWeight.bold)),
            ),
        ],
      ),
      body: _token.isEmpty
          ? _buildAuth(isTa)
          : [
              _buildHistory(),
              _buildSettings(isTa),
              _buildHome(isTa),
              _buildTour(isTa),
              _buildProfile(isTa),
            ][_tab],
      bottomNavigationBar: _token.isEmpty
          ? null
          : NavigationBar(
              selectedIndex: _tab,
              indicatorColor: const Color(0xFFFEF3C7),
              onDestinationSelected: (i) => setState(() => _tab = i),
              destinations: [
                NavigationDestination(icon: const Icon(Icons.history), label: isTa ? 'வரலாறு' : 'History'),
                NavigationDestination(icon: const Icon(Icons.settings), label: isTa ? 'அமைப்புகள்' : 'Settings'),
                NavigationDestination(icon: const Icon(Icons.home), label: isTa ? 'முகப்பு' : 'Home'),
                NavigationDestination(icon: const Icon(Icons.map), label: isTa ? 'சுற்றுலா' : 'One Day Tour'),
                NavigationDestination(icon: const Icon(Icons.person), label: isTa ? 'சுயவிவரம்' : 'Profile'),
              ],
            ),
    );
  }

  Widget _buildAuth(bool isTa) {
    return Padding(
      padding: const EdgeInsets.all(22),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Image.asset('assets/tn-ride-logo.png', height: 140),
          const SizedBox(height: 12),
          Text(_otpStep ? (isTa ? 'OTP சரிபார்ப்பு' : 'Verify OTP') : (isTa ? 'நல்வரவு TN Ride' : 'Welcome to TN Ride'),
              textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          if (_error.isNotEmpty) Text(_error, textAlign: TextAlign.center, style: const TextStyle(color: Colors.red)),
          const SizedBox(height: 16),
          if (!_otpStep) ...[
            TextField(controller: _phoneCtrl, decoration: const InputDecoration(prefixText: '🇮🇳 +91 ', border: OutlineInputBorder(), labelText: 'Mobile Number')),
            const SizedBox(height: 12),
            TextField(controller: _nameCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Full Name')),
            const SizedBox(height: 16),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
              onPressed: _sendOtp,
              child: const Text('Get OTP →', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            ),
          ] else ...[
            TextField(controller: _otpCtrl, textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, letterSpacing: 12, fontWeight: FontWeight.bold), decoration: const InputDecoration(border: OutlineInputBorder(), labelText: '4-Digit OTP')),
            const SizedBox(height: 16),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
              onPressed: _verifyAndLogin,
              child: const Text('Verify & Continue →', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildHome(bool isTa) {
    if (_activeTrip != null) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${_activeTrip!['status'].toString().toUpperCase()} • ₹${_activeTrip!['estimated_fare']}',
              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFFEF9C3), borderRadius: BorderRadius.circular(12)),
            child: Text('Ride OTP: ${_activeTrip!['ride_otp'] ?? 'sent by SMS/WhatsApp'}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
          ),
          TextButton(
            onPressed: () async {
              final id = _activeTrip!['id'];
              final res = await http.post(
                Uri.parse('${AppConfig.apiBase}/trips/$id/resend-otp'),
                headers: _headers,
              );
              final data = jsonDecode(res.body);
              if (res.statusCode == 200) {
                setState(() => _activeTrip = data['trip']);
              } else {
                setState(() => _error = data['error'] ?? 'Could not resend OTP');
              }
            },
            child: const Text('Resend OTP'),
          ),
          if (_activeTrip!['driver_phone'] != null)
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF22C55E), foregroundColor: Colors.white, shape: const StadiumBorder()),
                    onPressed: () async {
                      final phone = _activeTrip!['driver_phone'].toString().replaceAll(RegExp(r'\D'), '');
                      final text = Uri.encodeComponent('Hi, this is TN Ride customer. Ride OTP: ${_activeTrip!['ride_otp']}');
                      final uri = Uri.parse('https://wa.me/91${phone.length > 10 ? phone.substring(phone.length - 10) : phone}?text=$text');
                      if (await canLaunchUrl(uri)) await launchUrl(uri, mode: LaunchMode.externalApplication);
                    },
                    icon: const Icon(Icons.chat),
                    label: const Text('WhatsApp'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder()),
                    onPressed: () async {
                      final phone = _activeTrip!['driver_phone'].toString().replaceAll(RegExp(r'\D'), '');
                      final body = Uri.encodeComponent('TN Ride OTP: ${_activeTrip!['ride_otp']}');
                      final uri = Uri.parse('sms:+91${phone.length > 10 ? phone.substring(phone.length - 10) : phone}?body=$body');
                      if (await canLaunchUrl(uri)) await launchUrl(uri);
                    },
                    icon: const Icon(Icons.sms),
                    label: const Text('SMS'),
                  ),
                ),
              ],
            ),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red.shade50, foregroundColor: Colors.red, shape: const StadiumBorder()),
            onPressed: _triggerSos,
            icon: const Icon(Icons.shield),
            label: Text(isTa ? 'SOS அவசர உதவி' : 'Emergency SOS'),
          ),
        ],
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('${isTa ? 'வணக்கம்' : 'Hi'} ${_nameCtrl.text} 👋', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
        Text(isTa ? 'இன்று எங்கே செல்ல விரும்புகிறீர்கள்?' : 'Where do you want to go today?', style: const TextStyle(color: Colors.black54)),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                ListTile(leading: const Icon(Icons.circle, color: Colors.green, size: 14), title: Text(isTa ? 'புறப்படும் இடம்' : 'Pickup'), subtitle: Text(_pickupAddr)),
                ListTile(leading: const Icon(Icons.location_on, color: Colors.red), title: Text(isTa ? 'சேரும் இடம்' : 'Drop'), subtitle: Text(_dropAddr)),
                if (_landmarks.isNotEmpty)
                  DropdownButtonFormField<String>(
                    decoration: InputDecoration(labelText: isTa ? 'சேரும் இடம்' : 'Drop Landmark', border: const OutlineInputBorder()),
                    items: _landmarks.map((l) => DropdownMenuItem<String>(value: l['id'], child: Text(isTa ? l['nameTa'] : l['nameEn']))).toList(),
                    onChanged: (id) {
                      final lm = _landmarks.firstWhere((e) => e['id'] == id);
                      setState(() {
                        _drop = LatLng((lm['lat'] as num).toDouble(), (lm['lng'] as num).toDouble());
                        _dropAddr = isTa ? lm['nameTa'] : lm['nameEn'];
                        _estimate = null;
                      });
                    },
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(isTa ? 'வாகனத்தைத் தேர்ந்தெடுக்கவும்' : 'Choose Your Vehicle', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            Text(isTa ? 'அனைத்தும்' : 'View All', style: const TextStyle(color: Colors.black54, fontWeight: FontWeight.w700)),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            for (final v in [('auto', 'Auto', '₹40 onwards'), ('mini', 'Car', '₹249 onwards'), ('suv', 'Goods Vehicle', '₹899 onwards')])
              Expanded(
                child: GestureDetector(
                  onTap: () => setState(() {
                    _vehicleType = v.$1;
                    _estimate = null;
                  }),
                  child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 4),
                    padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
                    decoration: BoxDecoration(
                      color: _vehicleType == v.$1 ? const Color(0xFFFFFBEB) : Colors.white,
                      border: Border.all(color: _vehicleType == v.$1 ? _amber : Colors.grey.shade300, width: 2),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Column(
                      children: [
                        Text(v.$2, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        Text(v.$3, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _estimate != null ? _bookNow : _getEstimate,
          child: Text(
            _estimate != null ? 'Book Now • ₹${_estimate!['estimatedFare']} →' : 'Book Now →',
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
        ),
        const SizedBox(height: 16),
        Text(isTa ? 'பிரபல நகரங்கள்' : 'Popular Cities', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            for (final city in [
              ('Chennai', 13.0827, 80.2707),
              ('Coimbatore', 11.0168, 76.9558),
              ('Madurai', 9.9252, 78.1198),
              ('Trichy', 10.7905, 78.7047),
              ('Salem', 11.6643, 78.1460),
            ])
              ActionChip(
                label: Text(city.$1),
                onPressed: () => setState(() {
                  _drop = LatLng(city.$2, city.$3);
                  _dropAddr = city.$1;
                  _estimate = null;
                }),
              ),
          ],
        ),
      ],
    );
  }

  Widget _buildSettings(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(isTa ? 'அமைப்புகள்' : 'Settings', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
        const ListTile(title: Text('Edit Profile'), subtitle: Text('Manage your personal details')),
        const ListTile(title: Text('Saved Addresses'), subtitle: Text('Home, Work & others')),
        ListTile(title: const Text('Language'), subtitle: Text(isTa ? 'தமிழ்' : 'English'), onTap: () => setState(() => _lang = isTa ? 'en' : 'ta')),
        const ListTile(title: Text('Help, Support & FAQ'), subtitle: Text('FAQs, contact and feedback')),
        ListTile(
          title: const Text('SOS Emergency Button'),
          subtitle: const Text('Call 112 for urgent help'),
          onTap: () async {
            final tel = Uri.parse('tel:112');
            if (await canLaunchUrl(tel)) await launchUrl(tel);
          },
        ),
      ],
    );
  }

  Widget _buildTour(bool isTa) {
    const districts = [
      ('Ariyalur', 'Temple Town'),
      ('Chengalpattu', 'Temple & Lake'),
      ('Chennai', 'Capital City'),
      ('Coimbatore', 'Textile City'),
      ('Cuddalore', 'Coastal Town'),
      ('Dharmapuri', 'Hill & Fort'),
      ('Dindigul', 'Fort City'),
      ('Erode', 'Turmeric City'),
      ('Kallakurichi', 'Waterfalls'),
      ('Kanchipuram', 'Temple City'),
      ('Kanyakumari', 'Southern Tip'),
      ('Karur', 'River Town'),
      ('Krishnagiri', 'Fort & Dam'),
      ('Madurai', 'Temple City'),
      ('Mayiladuthurai', 'Cauvery Delta'),
      ('Nagapattinam', 'Coastal Heritage'),
      ('Namakkal', 'Fort City'),
      ('Nilgiris', 'Hill District'),
      ('Perambalur', 'Fossil Town'),
      ('Pudukkottai', 'Heritage Town'),
      ('Ramanathapuram', 'Rameswaram Gateway'),
      ('Ranipet', 'Industrial Town'),
      ('Salem', 'Steel City'),
      ('Sivaganga', 'Chettinad'),
      ('Tenkasi', 'Courtallam Falls'),
      ('Thanjavur', 'Big Temple'),
      ('Theni', 'Hill Gateway'),
      ('Thoothukudi', 'Pearl City'),
      ('Tiruchirappalli', 'Rockfort City'),
      ('Tirunelveli', 'Halwa City'),
      ('Tirupathur', 'Yelagiri Hills'),
      ('Tiruppur', 'Knitwear City'),
      ('Tiruvallur', 'Temple Town'),
      ('Tiruvannamalai', 'Annamalaiyar Temple'),
      ('Tiruvarur', 'Temple Town'),
      ('Vellore', 'Fort City'),
      ('Viluppuram', 'Gingee Fort'),
      ('Virudhunagar', 'Trade Town'),
    ];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(isTa ? 'அனைத்து 38 மாவட்டங்கள்' : 'All 38 Districts', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
        const Text('ஒரு நாள் சுற்றுலா', style: TextStyle(color: Color(0xFFB45309), fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        for (final d in districts)
          Card(
            child: ListTile(
              title: Text(d.$1, style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text(d.$2),
              trailing: const Text('1 Day Tour'),
              onTap: () => setState(() {
                _dropAddr = d.$1;
                _tab = 2;
              }),
            ),
          ),
      ],
    );
  }

  Widget _buildProfile(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Center(child: Image.asset('assets/tn-ride-logo.png', height: 72)),
        const SizedBox(height: 8),
        const CircleAvatar(radius: 42, backgroundColor: Color(0xFFFEF08A), child: Icon(Icons.person, size: 42, color: _dark)),
        const SizedBox(height: 8),
        Text(_nameCtrl.text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
        Text('+91 ${_phoneCtrl.text}', textAlign: TextAlign.center),
        const SizedBox(height: 6),
        const Center(child: Chip(backgroundColor: _dark, label: Text('★ 4.8 · Customer Since 2023', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800)))),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(child: ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _dark, foregroundColor: Colors.white), onPressed: () {}, child: Text(isTa ? 'நான் வாடிக்கையாளர்' : 'I am a Customer'))),
                const SizedBox(width: 8),
                Expanded(child: OutlinedButton(onPressed: () {}, child: Text(isTa ? 'நான் ஓட்டுநர்' : 'I am a Driver'))),
              ],
            ),
          ),
        ),
        Card(
          child: Column(
            children: [
              ListTile(title: const Text('Full Name'), trailing: Text(_nameCtrl.text, style: const TextStyle(fontWeight: FontWeight.w800))),
              ListTile(title: const Text('Phone'), trailing: Text('+91 ${_phoneCtrl.text}', style: const TextStyle(fontWeight: FontWeight.w800))),
              ListTile(title: const Text('Total Rides'), trailing: Text('${_history.length} Rides Completed', style: const TextStyle(fontWeight: FontWeight.w800))),
            ],
          ),
        ),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: () {},
          child: Text(isTa ? 'சுயவிவரம் திருத்து' : 'Edit Profile', style: const TextStyle(fontWeight: FontWeight.w900)),
        ),
      ],
    );
  }

  Widget _buildHistory() {
    return ListView.builder(
      padding: const EdgeInsets.all(14),
      itemCount: _history.length,
      itemBuilder: (_, i) {
        final t = _history[i];
        return Card(
          child: ListTile(
            title: Text('${t['pickup_address']} → ${t['drop_address']}', style: const TextStyle(fontWeight: FontWeight.bold)),
            subtitle: Text('${t['vehicle_type']} • ${t['status']}'),
            trailing: Text('₹${t['final_fare'] ?? t['estimated_fare']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
          ),
        );
      },
    );
  }
}
