// Captures the shipping onboarding UI on real iOS simulators. The host runner
// watches CAPTURE markers and uses simctl for native-resolution PNG files.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/screens/studio/swinamkopa_onboarding_screen.dart';
import 'package:weddingapp/theme/wedding_theme.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('App Store screenshots', (tester) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('swinamkopa_onboarded');
    await AppConfig.init();
    await StudioSession.init();
    await tester.pumpWidget(MaterialApp(debugShowCheckedModeBanner: false,
      theme: WeddingTheme.light, home: const SwinamkopaOnboardingScreen()));
    await tester.pumpAndSettle();
    for (final name in ['01-your-day', '02-every-guest', '03-lasting-memories', '04-welcome']) {
      await tester.pumpAndSettle();
      debugPrint('CAPTURE:$name');
      await tester.runAsync(() => Future<void>.delayed(const Duration(seconds: 5)));
      if (name != '04-welcome') {
        final next = find.text(name == '03-lasting-memories' ? "Let's begin" : 'Next');
        await tester.ensureVisible(next);
        await tester.tap(next);
        await tester.pumpAndSettle();
      }
    }
  });
}
