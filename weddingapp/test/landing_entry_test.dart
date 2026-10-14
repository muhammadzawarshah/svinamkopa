import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/app.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/guest_session.dart';
import 'package:weddingapp/models/wedding_models.dart';

/// Where a launch lands.
///
/// The website shows its home page at `/` to everyone — someone who has never
/// heard of this, an owner between dashboard visits, a guest who has already
/// been to a wedding. The app used to hide it the moment a phone joined a
/// wedding, which also removed every route to buying one.

Future<void> _launch(WidgetTester tester) async {
  await tester.pumpWidget(const WeddingApp());
  // Past the splash timer, then past the route transition — the splash names
  // the joined wedding too, and while it is still on screen its text would
  // answer for the storefront's. Deliberately not `pumpAndSettle`: the
  // storefront is waiting on the server for its prices, and that spinner
  // never settles.
  await tester.pump(const Duration(seconds: 3));
  await tester.pump(const Duration(seconds: 1));
  await tester.pump();
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await GuestSession.clear();
    await AppConfig.clearTenant();
  });

  testWidgets('a fresh install opens on the home page', (tester) async {
    await _launch(tester);

    expect(find.textContaining('Lasting Memories'), findsOneWidget);
    // Signed out, the header offers both ways in, as the website's does.
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Get started'), findsOneWidget);
  });

  testWidgets('a phone that has joined a wedding still opens on it', (tester) async {
    await AppConfig.setTenant('sara-bilal', name: 'Sara & Bilal');
    await GuestSession.save(
      const AdminUser(name: 'Wedding Guest', role: UserRole.guest, code: '1234'),
    );

    await _launch(tester);

    // The page everyone sees, not the wedding straight away.
    expect(find.textContaining('Lasting Memories'), findsOneWidget);

    // And the wedding is one tap from it, named, with no code to retype.
    await tester.scrollUntilVisible(find.text('Sara & Bilal'), 220);
    expect(find.text('Open'), findsOneWidget);
  });

  testWidgets('a phone with no wedding is asked for a code instead', (tester) async {
    await _launch(tester);

    await tester.scrollUntilVisible(find.text('Invited to a wedding?'), 220);
    expect(find.text('Enter code'), findsOneWidget);
  });
}
