import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/screens/studio/swinamkopa_onboarding_screen.dart';

Future<void> openIntro(
  WidgetTester tester, {
  bool reduced = false,
  double scale = 1,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          disableAnimations: reduced,
          textScaler: TextScaler.linear(scale),
        ),
        child: child!,
      ),
      home: const SwinamkopaOnboardingScreen(),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('Next, Back and completion preserve the onboarding journey', (
    tester,
  ) async {
    await openIntro(tester);
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('02 / 03'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('onboarding-back')));
    await tester.pumpAndSettle();
    expect(find.text('01 / 03'), findsOneWidget);
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text("Let's begin"), findsOneWidget);
    await tester.tap(find.text("Let's begin"));
    await tester.pumpAndSettle();
    expect(find.text('Create an account'), findsOneWidget);
    expect(find.text('Already have an account? Sign in'), findsOneWidget);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getBool('swinamkopa_onboarded'), isTrue);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Skip persists completion and returning visitors open welcome', (
    tester,
  ) async {
    await openIntro(tester, reduced: true);
    await tester.tap(find.byKey(const ValueKey('onboarding-skip-0')));
    await tester.pumpAndSettle();
    expect(find.text('Create an account'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await openIntro(tester);
    expect(find.text('Create an account'), findsOneWidget);
    expect(find.text('Next'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('small screens, large text and swipes retain usable navigation', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await openIntro(tester, reduced: true, scale: 1.8);
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('02 / 03'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.drag(
      find.byKey(const ValueKey('onboarding-pages')),
      const Offset(-300, 0),
    );
    await tester.pumpAndSettle();
    expect(find.text("Let's begin"), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('landscape retains readable headings and reachable navigation', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(740, 360);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await openIntro(tester, reduced: true, scale: 1.4);
    expect(
      find.byWidgetPredicate(
        (widget) =>
            widget is RichText &&
            widget.text.toPlainText() == 'Your day.\nYour own space.',
      ),
      findsOneWidget,
    );
    await tester.ensureVisible(find.text('Next'));
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('02 / 03'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('signed-in visitors can open Home and replay the introduction', (
    tester,
  ) async {
    await StudioSession.save(
      'preview-session',
      const StudioUser(
        id: 'preview',
        email: 'preview@example.com',
        fullName: 'Preview Person',
        role: 'owner',
      ),
    );
    addTearDown(StudioSession.clear);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('swinamkopa_onboarded', true);
    await openIntro(tester, reduced: true);
    expect(find.text('Open my home'), findsOneWidget);
    await tester.tap(find.text('View introduction'));
    await tester.pumpAndSettle();
    expect(find.text('Next'), findsOneWidget);
    expect(find.text('01 / 03'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
