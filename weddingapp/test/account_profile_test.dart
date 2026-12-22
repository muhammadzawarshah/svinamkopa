import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/l10n/i18n.dart';
import 'package:weddingapp/screens/studio/account_profile.dart';
import 'package:weddingapp/screens/studio/workspace_screen.dart';
import 'package:weddingapp/widgets/language_toggle.dart';

Future<void> _pump(WidgetTester tester, StudioUser user) async {
  await StudioSession.save('token', user);
  tester.view.physicalSize = const Size(1200, 4000);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    const MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: WorkspaceProfile())),
    ),
  );
  // The profile re-reads /me; with no server it keeps the saved identity.
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppLanguage.instance.set('en');
  });
  tearDown(StudioSession.clear);

  testWidgets('organizer profile mirrors the website, with branding', (
    tester,
  ) async {
    await _pump(
      tester,
      const StudioUser(
        id: 'o1',
        email: 'org@example.com',
        fullName: 'Olga Organizer',
        role: 'organizer_owner',
        organizationName: 'Riga Weddings',
      ),
    );
    expect(find.text('My profile'), findsOneWidget);
    expect(find.text('Wedding organiser'), findsWidgets);
    expect(find.text('Company Branding & Logo'), findsOneWidget);
    expect(find.text('Riga Weddings'), findsOneWidget);
    expect(find.text('Change password'), findsOneWidget);
    expect(find.text('App language'), findsOneWidget);
  });

  testWidgets('team member sees their job role and no branding', (
    tester,
  ) async {
    await _pump(
      tester,
      const StudioUser(
        id: 's1',
        email: 'staff@example.com',
        fullName: 'Sam Staff',
        role: 'organizer_staff',
        jobRole: 'wedding_photographer',
      ),
    );
    expect(find.text('Wedding photographer'), findsWidgets);
    expect(find.text('Company Branding & Logo'), findsNothing);
  });

  testWidgets('couple gets account settings in Latvian', (tester) async {
    await AppLanguage.instance.set('lv');
    await _pump(
      tester,
      const StudioUser(
        id: 'c1',
        email: 'couple@example.com',
        fullName: 'Anna & Jānis',
        role: 'client',
      ),
    );
    expect(find.text('Konta iestatījumi'), findsOneWidget);
    expect(find.text('Kāzas, ko pārvalda organizators'), findsOneWidget);
    expect(find.text('Pieslēgšanās un drošība'), findsOneWidget);
    expect(find.text('Mainīt paroli'), findsOneWidget);
  });

  testWidgets('every profile shows delete account and asks before deleting', (
    tester,
  ) async {
    for (final role in ['organizer_owner', 'organizer_staff', 'owner']) {
      await _pump(
        tester,
        StudioUser(
          id: 'u-$role',
          email: 'a@example.com',
          fullName: 'A',
          role: role,
        ),
      );
      final button = find.byKey(const ValueKey('delete-account'));
      expect(button, findsOneWidget, reason: role);
      expect(find.text('Delete my account'), findsOneWidget);
    }
    await tester.ensureVisible(find.byKey(const ValueKey('delete-account')));
    await tester.tap(find.byKey(const ValueKey('delete-account')));
    await tester.pumpAndSettle();
    expect(find.text('Delete your account?'), findsOneWidget);
  });

  testWidgets('organizer drawer switches the app to Latvian', (tester) async {
    await StudioSession.save(
      'token',
      const StudioUser(
        id: 'o1',
        email: 'org@example.com',
        fullName: 'Olga Organizer',
        role: 'organizer_owner',
      ),
    );
    tester.view.physicalSize = const Size(1200, 3000);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ValueListenableBuilder<String>(
        valueListenable: AppLanguage.instance,
        builder: (context, value, child) => MaterialApp(
          home: Scaffold(body: WorkspaceDrawer(key: ValueKey(value))),
        ),
      ),
    );
    expect(find.byType(LanguageSelector), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);
    await tester.tap(find.text('Latviešu'));
    await tester.pumpAndSettle();
    expect(AppLanguage.instance.value, 'lv');
    expect(find.text('Iziet'), findsOneWidget);
  });
}
