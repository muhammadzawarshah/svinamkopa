import 'dart:async';
import 'package:weddingapp/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/screens/splash_screen.dart';
import 'package:weddingapp/widgets/studio/splash_brand.dart';

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({'swinamkopa_onboarded': true});
    await AppConfig.clearTenant();
  });

  testWidgets('splash fits a narrow phone and landscape with larger text', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    for (final size in [const Size(320, 568), const Size(568, 320)]) {
      tester.view.physicalSize = size;
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(1.8)),
            child: child!,
          ),
          home: const SplashScreen(),
        ),
      );
      await tester.pump(const Duration(milliseconds: 900));
      expect(find.byType(SplashBrand), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    }
  });

  testWidgets('reduced motion keeps the artwork still and opens welcome', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: const SplashScreen(),
      ),
    );
    final initial = tester.widget<SplashBrand>(find.byType(SplashBrand));
    expect(initial.intro, 1);
    expect(initial.motion, 0);
    await tester.pump(const Duration(seconds: 2));
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump();
    expect(find.byType(SplashScreen), findsNothing);
    expect(find.text('Create an account'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
    'first frame animates while startup waits and navigation stays gated',
    (tester) async {
      final restored = Completer<void>();
      var started = false;
      await tester.pumpWidget(
        WeddingApp(
          initialize: () {
            started = true;
            return restored.future;
          },
        ),
      );
      expect(started, isTrue);
      await tester.pump(const Duration(milliseconds: 900));
      expect(
        tester.widget<SplashBrand>(find.byType(SplashBrand)).intro,
        greaterThan(0),
      );
      await tester.pump(const Duration(milliseconds: 1400));
      expect(find.byType(SplashScreen), findsOneWidget);
      restored.complete();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));
      await tester.pump();
      expect(find.byType(SplashScreen), findsNothing);
      expect(find.text('Create an account'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );

  testWidgets('disposing a splash cancels its pending navigation', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: SplashScreen()));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 3));
    expect(tester.takeException(), isNull);
  });
}
