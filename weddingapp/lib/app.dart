import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'l10n/i18n.dart';

import 'screens/splash_screen.dart';
import 'screens/studio/studio_auth_screen.dart';
import 'theme/wedding_theme.dart';

class WeddingApp extends StatefulWidget {
  const WeddingApp({super.key, this.initialize});

  final Future<void> Function()? initialize;

  @override
  State<WeddingApp> createState() => _WeddingAppState();
}

class _WeddingAppState extends State<WeddingApp> {
  @override
  void initState() {
    super.initState();
    AppLanguage.instance.addListener(_onLanguageChanged);
  }

  @override
  void dispose() {
    AppLanguage.instance.removeListener(_onLanguageChanged);
    super.dispose();
  }

  /// Re-translates every screen in place: open pages, typed input and scroll
  /// positions all survive a language switch.
  void _onLanguageChanged() {
    if (!mounted) return;
    setState(() {});
    rebuildAllChildren(context);
  }

  @override
  Widget build(BuildContext context) {
    final initialize = widget.initialize;
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Svinamkopa',
      theme: WeddingTheme.light,
      locale: AppLanguage.instance.locale,
      supportedLocales: const [Locale('en'), Locale('lv')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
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
