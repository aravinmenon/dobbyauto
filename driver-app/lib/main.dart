import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:url_launcher/url_launcher.dart';
import 'config.dart';

void main() => runApp(const TnRideDriverApp());

const _gold = Color(0xFFFACC15);
const _amber = Color(0xFFF59E0B);
const _dark = Color(0xFF111827);
const _cream = Color(0xFFFFFDF5);

class TnRideDriverApp extends StatelessWidget {
  const TnRideDriverApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TN RIDE Driver — dobbyauto',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: _cream,
        colorScheme: ColorScheme.fromSeed(seedColor: _amber, primary: _gold),
        useMaterial3: true,
      ),
      home: const DriverRootPage(),
    );
  }
}

class DriverRootPage extends StatefulWidget {
  const DriverRootPage({super.key});
  @override
  State<DriverRootPage> createState() => _DriverRootPageState();
}

class _DriverRootPageState extends State<DriverRootPage> {
  String _lang = 'ta';
  String _token = '';
  int _tab = 2;
  String _driverMode = 'available';

  final _phoneCtrl = TextEditingController(text: '9111111111');
  final _nameCtrl = TextEditingController(text: 'Senthil Kumar');
  final _otpCtrl = TextEditingController(text: '1234');
  final _vehCtrl = TextEditingController(text: 'TN-24-AB-1042');
  final _licCtrl = TextEditingController(text: 'TN2420200012345');
  final _upiCtrl = TextEditingController(text: 'senthil.auto@okaxis');
  final _districtCtrl = TextEditingController(text: 'Krishnagiri');
  final _pinCtrl = TextEditingController(text: '635112');
  final _villageCtrl = TextEditingController(text: 'Kaveripattinam');
  final _rideOtpCtrl = TextEditingController();

  Map<String, dynamic>? _driver;
  List<dynamic> _docs = [];
  Map<String, dynamic>? _earnings;
  Map<String, dynamic>? _incomingRide;
  Map<String, dynamic>? _activeTrip;
  io.Socket? _socket;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    final prefs = await SharedPreferences.getInstance();
    final t = prefs.getString('driver_token') ?? '';
    if (t.isNotEmpty) {
      setState(() => _token = t);
      _connectSocket();
      _loadDriverData();
    }
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
      };

  void _connectSocket() {
    _socket?.dispose();
    _socket = io.io(
      AppConfig.socketBase,
      io.OptionBuilder().setTransports(['websocket']).setAuth({'token': _token}).build(),
    );
    _socket!.on('trip:new_request', (data) {
      if (mounted && data is Map) {
        setState(() => _incomingRide = Map<String, dynamic>.from(data));
      }
    });
  }

  Future<void> _login() async {
    setState(() => _error = '');
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'phone': _phoneCtrl.text.trim(),
        'name': _nameCtrl.text.trim(),
        'role': 'driver',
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
    await prefs.setString('driver_token', data['token']);
    setState(() => _token = data['token']);
    _connectSocket();
    _loadDriverData();
  }

  Future<void> _loadDriverData() async {
    final profRes = await http.get(Uri.parse('${AppConfig.apiBase}/driver/profile'), headers: _headers);
    final earnRes = await http.get(Uri.parse('${AppConfig.apiBase}/driver/earnings'), headers: _headers);
    if (profRes.statusCode == 200) {
      final p = jsonDecode(profRes.body);
      setState(() {
        _driver = p['driver'];
        _docs = p['documents'] ?? [];
      });
    }
    if (earnRes.statusCode == 200) {
      setState(() => _earnings = jsonDecode(earnRes.body));
    }
  }

  Future<void> _saveProfile() async {
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/driver/profile'),
      headers: _headers,
      body: jsonEncode({
        'vehicleType': 'auto',
        'vehicleNumber': _vehCtrl.text.trim(),
        'licenseNumber': _licCtrl.text.trim(),
        'upiId': _upiCtrl.text.trim(),
      }),
    );
    if (res.statusCode == 200) _loadDriverData();
  }

  Future<void> _uploadDoc(String docType) async {
    final picked = await ImagePicker().pickImage(source: ImageSource.gallery);
    if (picked == null) return;
    final req = http.MultipartRequest('POST', Uri.parse('${AppConfig.apiBase}/driver/documents'));
    req.headers['Authorization'] = 'Bearer $_token';
    req.fields['docType'] = docType;
    req.files.add(await http.MultipartFile.fromPath('file', picked.path));
    await req.send();
    _loadDriverData();
  }

  Future<void> _toggleOnline(bool val) async {
    final res = await http.patch(
      Uri.parse('${AppConfig.apiBase}/driver/status'),
      headers: _headers,
      body: jsonEncode({'isOnline': val, 'lat': 12.4231, 'lng': 78.2169}),
    );
    if (res.statusCode != 200) {
      setState(() => _error = jsonDecode(res.body)['error'] ?? 'Status update failed');
      return;
    }
    if (val) {
      _socket?.emit('driver:location_update', {'lat': 12.4231, 'lng': 78.2169, 'vehicleType': 'auto'});
    }
    _loadDriverData();
  }

  Future<void> _acceptRide() async {
    if (_incomingRide == null) return;
    final id = _incomingRide!['tripId'];
    final res = await http.post(Uri.parse('${AppConfig.apiBase}/driver/trips/$id/accept'), headers: _headers);
    if (res.statusCode == 200) {
      setState(() {
        _activeTrip = jsonDecode(res.body)['trip'];
        _incomingRide = null;
      });
    }
  }

  Future<void> _markArrived() async {
    final id = _activeTrip!['id'];
    final res = await http.post(Uri.parse('${AppConfig.apiBase}/driver/trips/$id/arrived'), headers: _headers);
    if (res.statusCode == 200) setState(() => _activeTrip = jsonDecode(res.body)['trip']);
  }

  Future<void> _startWithOtp() async {
    final id = _activeTrip!['id'];
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/driver/trips/$id/start'),
      headers: _headers,
      body: jsonEncode({'otp': _rideOtpCtrl.text.trim()}),
    );
    if (res.statusCode == 200) {
      setState(() {
        _activeTrip = jsonDecode(res.body)['trip'];
        _rideOtpCtrl.clear();
      });
    } else {
      setState(() => _error = jsonDecode(res.body)['error'] ?? 'Wrong OTP');
    }
  }

  Future<void> _completeRide(String method) async {
    final id = _activeTrip!['id'];
    final res = await http.post(
      Uri.parse('${AppConfig.apiBase}/driver/trips/$id/complete'),
      headers: _headers,
      body: jsonEncode({'paymentMethod': method}),
    );
    if (res.statusCode == 200) {
      setState(() => _activeTrip = null);
      _loadDriverData();
    }
  }

  Future<void> _openGoogleMaps(double lat, double lng) async {
    final uri = Uri.parse('google.navigation:q=$lat,$lng');
    if (await canLaunchUrl(uri)) await launchUrl(uri);
  }

  @override
  Widget build(BuildContext context) {
    final isTa = _lang == 'ta';
    // Page 19 Dark-Gold Incoming Ride Screen
    if (_incomingRide != null) {
      return Scaffold(
        backgroundColor: _dark,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
                      child: Image.asset('assets/tn-ride-logo.png', height: 56),
                    ),
                    const SizedBox(height: 18),
                    Text(isTa ? 'புதிய சவாரி அழைப்பு...' : 'Incoming Ride Request...', style: const TextStyle(color: Colors.white70)),
                  ],
                ),
                Column(
                  children: [
                    CircleAvatar(radius: 44, backgroundColor: _gold, child: const Icon(Icons.electric_rickshaw, size: 42, color: _dark)),
                    const SizedBox(height: 16),
                    Text('₹${_incomingRide!['estimatedFare']}', style: const TextStyle(color: _gold, fontSize: 38, fontWeight: FontWeight.w900)),
                    Text('${_incomingRide!['pickupAddress']} → ${_incomingRide!['dropAddress']}',
                        textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 16)),
                  ],
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    FloatingActionButton.large(
                      heroTag: 'accept',
                      backgroundColor: Colors.green,
                      onPressed: _acceptRide,
                      child: const Icon(Icons.call, color: Colors.white, size: 32),
                    ),
                    FloatingActionButton.large(
                      heroTag: 'decline',
                      backgroundColor: Colors.red,
                      onPressed: () => setState(() => _incomingRide = null),
                      child: const Icon(Icons.call_end, color: Colors.white, size: 32),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        backgroundColor: _cream,
        elevation: 0,
        title: Image.asset('assets/tn-ride-logo.png', height: 48),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Text(
              _tab == 1 ? 'Settings' : _tab == 4 ? 'Profile' : _tab == 0 ? 'My History' : _tab == 3 ? 'One Day Tour' : (isTa ? 'ஓட்டுநர்' : 'Driver'),
              style: const TextStyle(fontWeight: FontWeight.w900, color: _dark),
            ),
          ),
        ],
      ),
      body: _token.isEmpty
          ? _buildLogin(isTa)
          : IndexedStack(index: _tab, children: [_buildHistory(isTa), _buildSettings(isTa), _buildHome(isTa), _buildTour(isTa), _buildProfile(isTa)]),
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

  Widget _buildLogin(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Image.asset('assets/tn-ride-logo.png', height: 140),
        const SizedBox(height: 12),
        Text(isTa ? 'TN Ride ஓட்டுநர் உள்நுழைவு' : 'Welcome to TN Ride Driver', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
        if (_error.isNotEmpty) Text(_error, style: const TextStyle(color: Colors.red)),
        const SizedBox(height: 14),
        TextField(controller: _phoneCtrl, decoration: const InputDecoration(prefixText: '🇮🇳 +91 ', border: OutlineInputBorder(), labelText: 'Mobile Number')),
        const SizedBox(height: 10),
        TextField(controller: _nameCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Full Name')),
        const SizedBox(height: 10),
        TextField(controller: _otpCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: '4-Digit OTP (1234)')),
        const SizedBox(height: 16),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _login,
          child: const Text('Verify & Continue →', style: TextStyle(fontWeight: FontWeight.w800)),
        ),
      ],
    );
  }

  Widget _buildHome(bool isTa) {
    final isOnline = _driver?['is_online'] == true;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error.isNotEmpty) Text(_error, style: const TextStyle(color: Colors.red)),
        Card(
          child: SwitchListTile(
            title: Text(isOnline ? (isTa ? 'ஆன்லைன் (தயார்)' : 'Online (Ready)') : (isTa ? 'ஆஃப்லைன்' : 'Offline'), style: const TextStyle(fontWeight: FontWeight.bold)),
            subtitle: Text('Approval: ${_driver?['approval_status'] ?? 'pending'}'),
            value: isOnline,
            activeColor: Colors.green,
            onChanged: _toggleOnline,
          ),
        ),
        if (_activeTrip != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Active Trip (${_activeTrip!['status']})', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
                  Text('${_activeTrip!['pickup_address']} → ${_activeTrip!['drop_address']}'),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: () => _openGoogleMaps(
                      (_activeTrip!['status'] == 'started' ? _activeTrip!['drop_lat'] : _activeTrip!['pickup_lat']).toDouble(),
                      (_activeTrip!['status'] == 'started' ? _activeTrip!['drop_lng'] : _activeTrip!['pickup_lng']).toDouble(),
                    ),
                    icon: const Icon(Icons.navigation),
                    label: const Text('Navigate in Google Maps'),
                  ),
                  if (_activeTrip!['status'] == 'accepted')
                    ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark), onPressed: _markArrived, child: const Text('Mark Arrived')),
                  if (_activeTrip!['status'] == 'accepted' || _activeTrip!['status'] == 'arrived') ...[
                    const SizedBox(height: 8),
                    TextField(controller: _rideOtpCtrl, keyboardType: TextInputType.number, maxLength: 6, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: '6-Digit Ride OTP')),
                    const SizedBox(height: 8),
                    ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark), onPressed: _startWithOtp, child: const Text('Verify OTP & Start Ride')),
                  ],
                  if (_activeTrip!['status'] == 'started')
                    Row(
                      children: [
                        Expanded(child: ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark), onPressed: () => _completeRide('cash'), child: const Text('Collect Cash'))),
                        const SizedBox(width: 8),
                        Expanded(child: ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _dark, foregroundColor: _gold), onPressed: () => _completeRide('upi'), child: const Text('Collect UPI'))),
                      ],
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  // Page 14 Driver Verification Form
  Widget _buildVerification(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Driver Verification', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),
        TextField(controller: _vehCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Vehicle Number (e.g. TN 24 AB 1042)')),
        const SizedBox(height: 10),
        TextField(controller: _licCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Driving Licence Number')),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(child: TextField(controller: _districtCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'District'))),
            const SizedBox(width: 8),
            Expanded(child: TextField(controller: _pinCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'PIN Code'))),
          ],
        ),
        const SizedBox(height: 10),
        TextField(controller: _villageCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Village / Town')),
        const SizedBox(height: 10),
        TextField(controller: _upiCtrl, decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'UPI ID')),
        const SizedBox(height: 14),
        Row(
          children: [
            for (final doc in [('rc', 'RC Book'), ('insurance', 'Insurance'), ('dl', 'Licence')])
              Expanded(
                child: Card(
                  child: InkWell(
                    onTap: () => _uploadDoc(doc.$1),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: Column(
                        children: [
                          const Icon(Icons.camera_alt, color: _amber),
                          const SizedBox(height: 4),
                          Text(doc.$2, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        Text('Uploaded documents: ${_docs.length}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
        const SizedBox(height: 12),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _saveProfile,
          child: const Text('Submit →', style: TextStyle(fontWeight: FontWeight.w900)),
        ),
      ],
    );
  }

  Widget _buildEarnings(bool isTa) {
    final sum = _earnings?['summary'] ?? {};
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(child: ListTile(title: const Text('Completed Trips'), trailing: Text('${sum['completed_trips'] ?? 0}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)))),
        Card(child: ListTile(title: const Text('Total Fare Collected'), trailing: Text('₹${sum['total_fare_collected'] ?? '0.00'}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)))),
        Card(child: ListTile(title: const Text('Commission Due'), trailing: Text('₹${_earnings?['commissionBalanceDue'] ?? '0.00'}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Colors.red)))),
      ],
    );
  }

  Widget _buildHistory(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: _dark,
          child: ListTile(
            title: const Text('Total Earnings', style: TextStyle(color: Colors.white70)),
            trailing: Text('₹${_earnings?['summary']?['total_fare_collected'] ?? '0.00'}', style: const TextStyle(color: _gold, fontWeight: FontWeight.w900, fontSize: 20)),
          ),
        ),
        if (_activeTrip != null)
          Card(child: ListTile(title: Text('${_activeTrip!['pickup_address']} → ${_activeTrip!['drop_address']}'), subtitle: Text('${_activeTrip!['status']}'))),
        if (_activeTrip == null) const Card(child: ListTile(title: Text('No trips yet.'))),
      ],
    );
  }

  Widget _buildSettings(bool isTa) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ListTile(title: const Text('Edit Profile'), subtitle: const Text('Manage your personal details'), onTap: () => setState(() => _tab = 4)),
        ListTile(title: const Text('My Vehicles'), subtitle: Text(_vehCtrl.text), onTap: () => setState(() => _tab = 4)),
        ListTile(title: const Text('Documents'), subtitle: const Text('Licence, RC, Insurance'), onTap: () => setState(() => _tab = 4)),
        ListTile(title: const Text('Outstation Districts'), subtitle: const Text('Choose districts for 1 Day Tour trips'), onTap: () => setState(() => _tab = 3)),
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
    const districts = ['Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram', 'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar'];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(isTa ? 'அனைத்து 38 மாவட்டங்கள்' : 'All 38 Districts', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
        const Text('ஒரு நாள் சுற்றுலா', style: TextStyle(color: Color(0xFFB45309), fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        for (final d in districts)
          Card(child: ListTile(title: Text(d, style: const TextStyle(fontWeight: FontWeight.w800)), trailing: const Text('1 Day Tour'), onTap: () => setState(() { _driverMode = 'outstation'; _tab = 2; }))),
      ],
    );
  }

  Widget _buildProfile(bool isTa) {
    final online = _driver?['is_online'] == true;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Center(child: Image.asset('assets/tn-ride-logo.png', height: 72)),
        const SizedBox(height: 8),
        const CircleAvatar(radius: 42, backgroundColor: Color(0xFFFEF08A), child: Icon(Icons.person, size: 42, color: _dark)),
        const SizedBox(height: 8),
        Text(_nameCtrl.text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
        Text('+91 ${_phoneCtrl.text}', textAlign: TextAlign.center),
        const Text('★ 4.8 · Driver Since 2023', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(child: OutlinedButton(onPressed: () {}, child: const Text('Customer'))),
                const SizedBox(width: 8),
                Expanded(child: ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: _dark, foregroundColor: Colors.white), onPressed: () {}, child: const Text('Driver'))),
              ],
            ),
          ),
        ),
        const Text('Driver Status', style: TextStyle(fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            ChoiceChip(label: const Text('Available'), selected: online && _activeTrip == null && _driverMode != 'outstation', onSelected: (_) { setState(() => _driverMode = 'available'); if (!online) _toggleOnline(true); }),
            ChoiceChip(label: const Text('On Trip'), selected: _activeTrip != null, onSelected: (_) {}),
            ChoiceChip(label: const Text('Outstation'), selected: online && _driverMode == 'outstation' && _activeTrip == null, onSelected: (_) { setState(() => _driverMode = 'outstation'); if (!online) _toggleOnline(true); }),
            ChoiceChip(label: const Text('Offline'), selected: !online, onSelected: (_) { setState(() => _driverMode = 'offline'); if (online) _toggleOnline(false); }),
          ],
        ),
        const SizedBox(height: 12),
        Card(
          child: ListTile(
            title: Text(_vehCtrl.text, style: const TextStyle(fontWeight: FontWeight.w900)),
            subtitle: Text('Licence: ${_licCtrl.text}'),
            trailing: Text(_driver?['approval_status']?.toString() ?? 'pending'),
          ),
        ),
        Card(
          color: _dark,
          child: const ListTile(
            title: Text('Monthly Plan', style: TextStyle(color: Colors.white70)),
            subtitle: Text('₹99 Only / Month\nNo Commission • Unlimited Trips', style: TextStyle(color: Color(0xFFFACC15), fontWeight: FontWeight.w800)),
          ),
        ),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: _gold, foregroundColor: _dark, shape: const StadiumBorder()),
          onPressed: () => setState(() => _tab = 4),
          child: const Text('Edit Profile', style: TextStyle(fontWeight: FontWeight.w900)),
        ),
        const SizedBox(height: 12),
        _buildVerification(isTa),
      ],
    );
  }
}
