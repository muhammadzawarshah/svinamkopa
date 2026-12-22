import 'package:flutter/material.dart';

import 'app.dart';
import 'config/app_config.dart';
import 'config/guest_session.dart';
import 'config/studio_session.dart';
import 'l10n/i18n.dart';
import 'services/api_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // The saved language is read before the first frame so the opening screen
  // never flashes in English for a Latvian user.
  await AppLanguage.instance.load();
  // Paint the animated opening immediately; restore storage behind that screen.
  runApp(WeddingApp(initialize: _restoreStartupSession));
}

Future<void> _restoreStartupSession() async {
  // Saved backend/tenant settings still precede every app network request.
  await AppConfig.init();
  await Future.wait([StudioSession.init(), GuestSession.init()]);
  ApiService.instance.restoreSession();
  AppLanguage.instance.loadCorrections();
}
