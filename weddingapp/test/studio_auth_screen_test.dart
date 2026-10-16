import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/screens/studio/studio_auth_screen.dart';

Future<void> openAuth(
  WidgetTester tester, {
  StudioAuthMode mode = StudioAuthMode.login,
  String? resetToken,
  double scale = 1,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(scale)),
        child: child!,
      ),
      home: StudioAuthScreen(mode: mode, resetToken: resetToken),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> tapText(WidgetTester tester, String text) async {
  await tester.ensureVisible(find.text(text));
  await tester.tap(find.text(text));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('login validation, password visibility and reset remain usable', (
    tester,
  ) async {
    await openAuth(tester);
    await tapText(tester, 'Sign in');
    expect(find.text('Enter your email and password'), findsOneWidget);
    await tester.enterText(
      find.byKey(const ValueKey('auth-password')),
      'Example123',
    );
    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(
      tester
          .widget<TextField>(find.byKey(const ValueKey('auth-password')))
          .obscureText,
      isFalse,
    );
    await tapText(tester, 'Forgot password?');
    await tapText(tester, 'Send reset link');
    expect(find.text('Enter a valid email address'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'signup validates details, preserves data and selects either account type',
    (tester) async {
      await openAuth(tester, mode: StudioAuthMode.signup);
      await tapText(tester, 'Continue');
      expect(find.text('Enter a valid email address'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('auth-email')),
        'preview@example.com',
      );
      await tapText(tester, 'Continue');
      await tapText(tester, 'Continue');
      expect(find.text('Tell us your full name'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('auth-name')),
        'Preview Person',
      );
      await tester.enterText(
        find.byKey(const ValueKey('auth-phone')),
        '+447700900000',
      );
      await tester.enterText(
        find.byKey(const ValueKey('auth-password')),
        'Example123',
      );
      await tester.ensureVisible(find.byKey(const ValueKey('auth-confirm')));
      await tester.enterText(
        find.byKey(const ValueKey('auth-confirm')),
        'Different123',
      );
      await tapText(tester, 'Continue');
      expect(find.text('Passwords do not match'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('auth-confirm')),
        'Example123',
      );
      await tapText(tester, 'Continue');
      expect(find.text('Create account'), findsOneWidget);
      await tester.ensureVisible(
        find.byKey(const ValueKey('auth-role-organizer')),
      );
      await tester.tap(find.byKey(const ValueKey('auth-role-organizer')));
      await tester.pumpAndSettle();
      final selected = tester.widget<Semantics>(
        find
            .ancestor(
              of: find.byKey(const ValueKey('auth-role-organizer')),
              matching: find.byType(Semantics),
            )
            .first,
      );
      expect(selected.properties.selected, isTrue);
      await tester.ensureVisible(find.byTooltip('Back'));
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextField>(find.byKey(const ValueKey('auth-name')))
            .controller!
            .text,
        'Preview Person',
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'keyboard and large text on small screens leave forms reachable',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await openAuth(tester, mode: StudioAuthMode.signup, scale: 1.8);
      expect(tester.takeException(), isNull);
      await tester.enterText(
        find.byKey(const ValueKey('auth-email')),
        'preview@example.com',
      );
      await tapText(tester, 'Continue');
      expect(tester.takeException(), isNull);
      tester.view.viewInsets = FakeViewPadding(bottom: 240);
      addTearDown(tester.view.resetViewInsets);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const ValueKey('auth-confirm')));
      expect(
        find.byKey(const ValueKey('auth-confirm')).hitTestable(),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'reset route validates password matching without network requests',
    (tester) async {
      await openAuth(tester, resetToken: 'preview-token');
      await tester.enterText(
        find.byKey(const ValueKey('auth-password')),
        'Example123',
      );
      await tester.enterText(
        find.byKey(const ValueKey('auth-confirm')),
        'Different123',
      );
      await tapText(tester, 'Save new password');
      expect(find.text('Passwords do not match'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
