import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/screens/studio/studio_checkout_screen.dart';

const plan = Plan(
  id: 'preview',
  key: 'complete',
  name: 'Complete wedding collection',
  tagline: 'Your celebration, together',
  highlights: ['Wedding website', 'Photos and videos from every guest'],
  priceMonthly: 1200,
  priceYearly: 11900,
  priceLifetime: 24900,
  currency: 'EUR',
  featured: true,
  features: ['website', 'memories'],
);

void main() {
  final requests = <String>[];
  http.runWithClient(
    () {
      PlatformApi.instance;
    },
    () => MockClient((request) async {
      requests.add(request.method);
      return http.Response(
        '{"stripe":false,"paypal":false}',
        200,
        headers: {'content-type': 'application/json'},
      );
    }),
  );

  for (final scale in [1.0, 1.8]) {
    testWidgets('checkout summary fits a narrow phone at text scale $scale', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: const StudioCheckoutScreen(plan: plan, cycle: 'yearly'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Complete wedding collection'),
        150,
      );
      expect(tester.takeException(), isNull);
      await tester.scrollUntilVisible(
        find.textContaining('Payments are temporarily unavailable'),
        150,
      );
      expect(tester.takeException(), isNull);
      expect(requests.every((method) => method == 'GET'), isTrue);
    });
  }
}
