import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/app.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/guest_session.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/models/wedding_models.dart';
import 'package:weddingapp/screens/guest_entry_screen.dart';
import 'package:weddingapp/screens/studio/swinamkopa_onboarding_screen.dart';

Future<void> launch(WidgetTester tester) async {
  await tester.pumpWidget(const WeddingApp());
  await tester.pump(const Duration(milliseconds: 1300));
  await tester.pump(const Duration(milliseconds: 500));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await GuestSession.clear();
    await StudioSession.clear();
    await AppConfig.clearTenant();
  });
  testWidgets(
    'fresh installs start with the introduction and can skip to account or guest entry',
    (tester) async {
      await launch(tester);
      expect(find.byType(SwinamkopaOnboardingScreen), findsOneWidget);
      await tester.tap(find.text('Skip'));
      await tester.pumpAndSettle();
      expect(find.text('Create an account'), findsOneWidget);
      expect(find.text('Guest'), findsOneWidget);
    },
  );
  testWidgets(
    'a remembered guest can still open account entry without losing their session',
    (tester) async {
      await GuestSession.save(
        const AdminUser(
          name: 'Wedding Guest',
          role: UserRole.guest,
          code: '1234',
        ),
      );
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool('swinamkopa_onboarded', true);
      await launch(tester);
      expect(find.text('Create an account'), findsOneWidget);
      expect(GuestSession.user?.code, '1234');
    },
  );
  testWidgets('guest entry remains reachable without signing in', (
    tester,
  ) async {
    await launch(tester);
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Guest'));
    await tester.pumpAndSettle();
    expect(find.byType(GuestEntryScreen), findsOneWidget);
    expect(find.text('Your guest code'), findsOneWidget);
  });
}
