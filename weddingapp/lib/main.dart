import 'package:flutter/material.dart';

import 'app.dart';
import 'config/app_config.dart';
import 'config/guest_session.dart';
import 'config/studio_session.dart';
import 'services/api_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // Paint the animated opening immediately; restore storage behind that screen.
  runApp(WeddingApp(initialize: _restoreStartupSession));
}

Future<void> _restoreStartupSession() async {
  // Saved backend/tenant settings still precede every app network request.
  await AppConfig.init();
  await Future.wait([StudioSession.init(), GuestSession.init()]);
  ApiService.instance.restoreSession();
}
