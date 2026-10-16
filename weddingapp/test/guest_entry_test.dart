import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/guest_session.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/models/wedding_models.dart';
import 'package:weddingapp/services/api_service.dart';
import 'package:weddingapp/screens/guest_entry_screen.dart';
import 'package:weddingapp/screens/home_screen.dart';
import 'package:weddingapp/screens/studio/swinamkopa_onboarding_screen.dart';

void main() {
  var scenario = 'success';
  final requests = <http.Request>[];
  http.Response json(Object body, [int status = 200]) => http.Response(
    jsonEncode(body),
    status,
    headers: {'content-type': 'application/json'},
  );
  http.runWithClient(
    () {
      ApiService.instance;
    },
    () => MockClient((request) async {
      requests.add(request);
      if (scenario == 'offline') throw http.ClientException('offline');
      if (request.url.path.contains('/site/lookup/')) {
        if (scenario == 'unknown' ||
            !request.url.path.endsWith('/alex-jamie')) {
          return json({}, 404);
        }
        return json({
          'tenant': {
            'id': 'wedding-42',
            'slug': 'alex-jamie',
            'name': 'Alex & Jamie',
          },
          'features': ['website', 'memories'],
        });
      }
      if (request.url.path.endsWith('/auth/code-login')) {
        if (scenario == 'invalid') return json({}, 401);
        if (scenario == 'limited') return json({}, 429);
        return json({
          'accessToken': 'preview-guest-token',
          'user': {
            'role': scenario == 'admin' ? 'super_admin' : 'guest',
            'tenantId': scenario == 'wrong-tenant'
                ? 'some-other-wedding'
                : 'wedding-42',
            'sub': 'Preview guest',
          },
        });
      }
      if (request.url.path.endsWith('/wedding')) return json({});
      return json([]);
    }),
  );

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.clear();
    await AppConfig.clearTenant();
    ApiService.instance.restoreSession();
    AppConfig.backendOnline.value = true;
    requests.clear();
    scenario = 'success';
  });

  Future<void> oldSession() async {
    await AppConfig.setTenant('previous', name: 'Previous wedding');
    await GuestSession.save(
      const AdminUser(
        name: 'Previous guest',
        role: UserRole.guest,
        code: '9999',
      ),
      token: 'previous-token',
    );
    ApiService.instance.restoreSession();
  }

  test(
    'name resolves to invitation ID, leading zero is retained and auth uses the verified wedding',
    () async {
      await oldSession();
      final user = await ApiService.instance.joinGuestWedding(
        'Alex & Jamie',
        '0123',
      );
      final login = requests.singleWhere((r) => r.method == 'POST');
      expect(login.headers['X-Tenant'], 'alex-jamie');
      expect(jsonDecode(login.body)['code'], '0123');
      expect(user.role, UserRole.guest);
      expect(AppConfig.tenantSlug, 'alex-jamie');
      expect(AppConfig.tenantName, 'Alex & Jamie');
      expect(GuestSession.token, 'preview-guest-token');
      expect(ApiService.instance.token, 'preview-guest-token');
      expect(AppConfig.tenantFeatures.value, contains('website'));
    },
  );

  for (final failure in [
    'unknown',
    'invalid',
    'limited',
    'offline',
    'admin',
    'wrong-tenant',
  ]) {
    test('$failure cannot replace the existing wedding or session', () async {
      await oldSession();
      scenario = failure;
      await expectLater(
        ApiService.instance.joinGuestWedding('alex-jamie', '0123'),
        throwsA(isA<GuestJoinException>()),
      );
      expect(AppConfig.tenantSlug, 'previous');
      expect(GuestSession.token, 'previous-token');
      expect(ApiService.instance.token, 'previous-token');
      if (failure == 'unknown') {
        expect(requests.where((r) => r.method == 'POST'), isEmpty);
      }
    });
  }

  Future<void> host(
    WidgetTester tester,
    Widget screen, {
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
        home: screen,
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> press(WidgetTester tester, String label) async {
    await tester.ensureVisible(find.text(label));
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'welcome offers account creation and Guest; Back returns to welcome',
    (tester) async {
      await host(tester, const SwinamkopaOnboardingScreen(welcome: true));
      expect(find.text('Create an account'), findsOneWidget);
      await press(tester, 'Guest');
      expect(find.byType(GuestEntryScreen), findsOneWidget);
      expect(find.text('Wedding name'), findsOneWidget);
      expect(find.text('Your guest code'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('wedding-access-back')));
      await tester.pumpAndSettle();
      expect(find.text('Guest'), findsOneWidget);
    },
  );

  testWidgets('guest form validates both fields before any network requests', (
    tester,
  ) async {
    await host(tester, const GuestEntryScreen());
    await press(tester, 'Join the wedding');
    expect(
      find.text('Enter the wedding name from your invitation.'),
      findsOneWidget,
    );
    await tester.enterText(
      find.byKey(const ValueKey('guest-wedding-name')),
      'Alex & Jamie',
    );
    await press(tester, 'Join the wedding');
    expect(find.text('Enter all 4 digits of your guest code.'), findsOneWidget);
    expect(requests, isEmpty);
  });

  testWidgets('valid details open that wedding guest home directly', (
    tester,
  ) async {
    await host(tester, const GuestEntryScreen());
    await tester.enterText(
      find.byKey(const ValueKey('guest-wedding-name')),
      'Alex & Jamie',
    );
    await tester.enterText(
      find.byKey(const ValueKey('invitation-pin-input')),
      '0123',
    );
    await press(tester, 'Join the wedding');
    expect(find.byType(HomeScreen), findsOneWidget);
    expect(AppConfig.tenantSlug, 'alex-jamie');
    expect(GuestSession.user?.role, UserRole.guest);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'welcome account and Guest actions fit a small phone with large text',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await host(
        tester,
        const SwinamkopaOnboardingScreen(welcome: true),
        scale: 1.8,
      );
      expect(find.text('Guest').hitTestable(), findsOneWidget);
      expect(find.text('Create an account').hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('large text and keyboard keep the guest form action reachable', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await host(tester, const GuestEntryScreen(), scale: 1.8);
    tester.view.viewInsets = const FakeViewPadding(bottom: 220);
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('guest-wedding-name')),
    );
    await tester.enterText(
      find.byKey(const ValueKey('guest-wedding-name')),
      'Alex & Jamie',
    );
    await tester.ensureVisible(
      find.byKey(const ValueKey('invitation-pin-input')),
    );
    await tester.enterText(
      find.byKey(const ValueKey('invitation-pin-input')),
      '0123',
    );
    await tester.ensureVisible(find.text('Join the wedding'));
    expect(find.text('Join the wedding').hitTestable(), findsOneWidget);
    expect(
      find.byKey(const ValueKey('wedding-access-back')).hitTestable(),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });
}
