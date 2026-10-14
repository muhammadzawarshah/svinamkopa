import 'package:flutter/material.dart';

import 'app.dart';
import 'config/app_config.dart';
import 'config/guest_session.dart';
import 'config/studio_session.dart';
import 'services/api_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Load any saved backend URL override before the first network call.
  await AppConfig.init();
  // And who is signed in to Wedding Studio, so the splash already knows
  // whether this install belongs to a customer, a guest, or neither.
  await StudioSession.init();
  // And whether a guest has already entered their wedding's code on this
  // phone, so the app opens on the wedding rather than asking for it again.
  await GuestSession.init();
  ApiService.instance.restoreSession();
  runApp(const WeddingApp());
}
