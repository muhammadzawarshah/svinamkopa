import 'package:flutter/material.dart';

import 'screens/splash_screen.dart';
import 'screens/studio/studio_auth_screen.dart';
import 'theme/wedding_theme.dart';

class WeddingApp extends StatelessWidget {
  const WeddingApp({super.key, this.initialize});

  final Future<void> Function()? initialize;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Svinamkopa',
      theme: WeddingTheme.light,
      // The branded splash, which then opens the welcome screen.
      home: SplashScreen(initialize: initialize),
      onGenerateRoute: (settings) {
        final uri = Uri.tryParse(settings.name ?? '');
        if (uri != null &&
            uri.pathSegments.length == 2 &&
            uri.pathSegments.first == 'reset-password') {
          return MaterialPageRoute(
            builder: (_) => StudioAuthScreen(resetToken: uri.pathSegments.last),
          );
        }
        return null;
      },
    );
  }
}
