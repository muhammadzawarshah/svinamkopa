import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/app.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/screens/splash_screen.dart';
import 'package:weddingapp/screens/studio/swinamkopa_onboarding_screen.dart';

void main() {
  testWidgets('the app paints its splash before moving to the introduction', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await AppConfig.clearTenant();
    await tester.pumpWidget(const WeddingApp());
    expect(find.byType(SplashScreen), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1300));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pumpAndSettle();
    expect(find.byType(SwinamkopaOnboardingScreen), findsOneWidget);
    expect(find.text('Next'), findsOneWidget);
  });
}
