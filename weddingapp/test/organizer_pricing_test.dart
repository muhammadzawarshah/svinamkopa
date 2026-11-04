import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/screens/studio/studio_auth_screen.dart';
import 'package:weddingapp/screens/studio/studio_landing_screen.dart';
import 'package:weddingapp/widgets/studio/organizer_pricing.dart';

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.clear();
  });
  testWidgets(
    'public organizer packages show server prices and open organizer signup',
    (tester) async {
      tester.view.physicalSize = const Size(320, 780);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          expect(r.url.path.endsWith('/organizer-packages'), isTrue);
          expect(r.headers.containsKey('Authorization'), isFalse);
          return http.Response(
            jsonEncode([
              for (final entry in [
                ('Early birds', 500),
                ('Professional', 1500),
                ('Studio', 3000),
              ])
                {
                  'id': entry.$1,
                  'name': entry.$1,
                  'price': entry.$2,
                  'currency': 'EUR',
                  'credits': 5,
                },
            ]),
            200,
          );
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(1.5)),
            child: child!,
          ),
          home: Scaffold(
            body: SingleChildScrollView(child: OrganizerPricing(api: api)),
          ),
        ),
      );
      await tester.pumpAndSettle();
      for (final price in ['EUR 5.00', 'EUR 15.00', 'EUR 30.00']) {
        expect(find.text(price), findsOneWidget);
      }
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Choose package').first);
      await tester.tap(find.text('Choose package').first);
      await tester.pumpAndSettle();
      final auth = tester.widget<StudioAuthScreen>(
        find.byType(StudioAuthScreen),
      );
      expect(auth.initialAccountType, 'organizer');
      expect(auth.reason, contains('Early birds'));
    },
  );
  testWidgets('unpriced organizer packages cannot start a checkout', (
    tester,
  ) async {
    final api = PlatformApi.forTesting(
      MockClient(
        (r) async => http.Response(
          jsonEncode([
            {
              'id': 'unpriced',
              'name': 'Unpriced',
              'price': null,
              'credits': 10,
            },
          ]),
          200,
        ),
      ),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: OrganizerPricing(api: api)),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Not available'), findsOneWidget);
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Choose package'),
          )
          .onPressed,
      isNull,
    );
  });
  testWidgets(
    'landing pricing switches between couples and organizers on a narrow phone',
    (tester) async {
      tester.view.physicalSize = const Size(320, 780);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          final data = r.url.path.endsWith('/organizer-packages')
              ? [
                  {
                    'id': 'early',
                    'name': 'Early birds',
                    'price': 500,
                    'currency': 'EUR',
                    'credits': 5,
                  },
                ]
              : r.url.path.endsWith('/plans')
              ? []
              : {};
          return http.Response(jsonEncode(data), 200);
        }),
      );
      await tester.pumpWidget(
        MaterialApp(home: StudioLandingScreen(pricingOnly: true, api: api)),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('pricing-couples')), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('pricing-organizers')));
      await tester.pumpAndSettle();
      expect(find.text('Early birds'), findsOneWidget);
      expect(find.text('EUR 5.00'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.tap(find.byKey(const ValueKey('pricing-couples')));
      await tester.pumpAndSettle();
      expect(find.text('Early birds'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.tap(find.byKey(const ValueKey('pricing-home')));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<StudioLandingScreen>(find.byType(StudioLandingScreen))
            .pricingOnly,
        isFalse,
      );
    },
  );
}
