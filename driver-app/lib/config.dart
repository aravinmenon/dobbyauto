class AppConfig {
  // Use 10.0.2.2 for Android Emulator -> localhost, or your VPS/LAN IP on real device
  static const String apiBase = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'http://10.0.2.2:4000/api/v1',
  );
  static const String socketBase = String.fromEnvironment(
    'SOCKET_BASE',
    defaultValue: 'http://10.0.2.2:4000',
  );
}
