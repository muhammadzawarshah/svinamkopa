import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/l10n/i18n.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/widgets/studio/organizer_plans.dart';

final _packages = [
  {
    'id': 'p1',
    'key': 'starter',
    'name': 'Early Birds',
    'tagline': 'For independent wedding planners.',
    'credits': 10,
    'price': 500,
    'yearlyPrice': 5000,
    'currency': 'EUR',
    'featured': false,
    'unlimited': false,
  },
  {
    'id': 'p2',
    'key': 'studio',
    'name': 'Studio',
    'tagline': 'For a growing planning team.',
    'credits': 25,
    'price': 1500,
    'yearlyPrice': 15000,
    'currency': 'EUR',
    'featured': true,
    'unlimited': true,
  },
];

Future<List<http.Request>> _pump(
  WidgetTester tester, {
  Map<String, dynamic>? current,
  String? cycle,
}) async {
  final requests = <http.Request>[];
  final api = PlatformApi.forTesting(
    MockClient((r) async {
      requests.add(r);
      final path = r.url.path;
      if (path.endsWith('/organizer-packages')) {
        return http.Response(jsonEncode(_packages), 200);
      }
      if (path.endsWith('/organizer-packages/subscription')) {
        return http.Response(
          jsonEncode({
            'current': current,
            'discount': {
              'paidWeddings': 1,
              'percent': 0,
              'next': {
                'minPaidWeddings': 3,
                'discountPercent': 10,
                'remaining': 2,
              },
            },
            'invoices': [],
          }),
          200,
        );
      }
      if (path.endsWith('/organizer-packages/checkout')) {
        // A non-https link: the widget refuses it before leaving the app.
        return http.Response(jsonEncode({'redirectUrl': 'about:blank'}), 200);
      }
      return http.Response('{}', 404);
    }),
  );
  tester.view.physicalSize = const Size(1200, 6000);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: OrganizerPlans(api: api, cycle: cycle),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return requests;
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppLanguage.instance.set('en');
  });

  testWidgets('shows Free and monthly plans first, yearly on request', (
    tester,
  ) async {
    final requests = await _pump(tester);
    expect(find.text('Choose a monthly plan'), findsOneWidget);
    expect(find.text('Free'), findsWidgets);
    expect(find.text('€5'), findsOneWidget);
    expect(find.text('€15'), findsOneWidget);
    expect(find.text('Subscribe monthly'), findsNWidgets(2));
    expect(find.text('2 more to unlock 10% off your monthly fee'), findsOneWidget);

    await tester.tap(find.text('Yearly'));
    await tester.pumpAndSettle();
    expect(find.text('€50'), findsOneWidget);
    expect(find.text('Subscribe yearly'), findsNWidgets(2));

    await tester.tap(find.text('Subscribe yearly').first);
    await tester.pumpAndSettle();
    final checkout = requests.last;
    expect(checkout.url.path, endsWith('/organizer-packages/checkout'));
    expect(jsonDecode(checkout.body), {'packageId': 'p1', 'cycle': 'yearly'});
    expect(find.text('Secure checkout is unavailable.'), findsOneWidget);
  });

  testWidgets('a running plan shows its renewal and locks switching', (
    tester,
  ) async {
    await _pump(
      tester,
      current: {
        'id': 's1',
        'packageId': 'p2',
        'packageName': 'Studio',
        'credits': 25,
        'amount': 1500,
        'currency': 'EUR',
        'status': 'active',
        'cancelAtPeriodEnd': false,
        'currentPeriodEnd': '2026-12-15T00:00:00Z',
        'unlimited': true,
        'cycle': 'monthly',
      },
    );
    expect(find.text('Your plan'), findsOneWidget);
    expect(find.text('Renews 15.12.2026'), findsOneWidget);
    expect(find.text('Cancel renewal'), findsOneWidget);
    expect(find.text('Your current plan'), findsOneWidget);
    expect(find.text('Cancel current plan to switch'), findsOneWidget);
  });

  testWidgets('follows the dashboard toggle instead of its own', (
    tester,
  ) async {
    await _pump(tester, cycle: 'yearly');
    expect(find.byKey(const ValueKey('organizer-plan-cycle')), findsNothing);
    expect(find.text('€50'), findsOneWidget);
    expect(find.text('Subscribe yearly'), findsNWidgets(2));
  });
}
