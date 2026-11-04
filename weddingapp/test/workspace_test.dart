import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/config/workspace_access.dart';
import 'package:weddingapp/screens/studio/workspace_screen.dart';
import 'package:weddingapp/screens/studio/workspace_reports.dart';
import 'package:weddingapp/screens/studio/organizer_workspace.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/widgets/workspace_ui.dart';

const wedding = '11111111-1111-4111-8111-111111111111';
const roles = [
  'owner',
  'client',
  'organizer_owner',
  'organizer_staff',
  ...platformWorkspaceRoles,
];
Map<String, dynamic> user(String role) => {
  'id': 'preview-user',
  'email': 'preview@example.test',
  'fullName': 'Preview Person',
  'role': role,
};
http.Response response(dynamic value, [int status = 200]) => http.Response(
  jsonEncode(value),
  status,
  headers: {'content-type': 'application/json'},
);
final report = {
  'currency': 'EUR',
  'from': '2026-10-01',
  'to': '2026-10-30',
  'trendLabel': 'Daily receipts',
  'trendFormat': 'money',
  'breakdownLabel': 'By package',
  'metrics': [
    {'label': 'Confirmed sales', 'format': 'money', 'value': 12345},
    {'label': 'Successful orders', 'format': 'number', 'value': 3},
  ],
  'trend': [
    {'date': '2026-10-01', 'value': 12345},
    {'date': '2026-10-02', 'value': 0},
  ],
  'breakdown': [
    {'label': 'Complete', 'value': 12345},
  ],
  'tables': [
    {
      'title': 'Payments',
      'columns': ['Name', 'Status'],
      'rows': [
        ['Preview', 'paid'],
      ],
    },
  ],
};
Future<void> open(
  WidgetTester tester,
  PlatformApi api,
  Widget child, {
  double scale = 1,
}) async {
  await tester.pumpWidget(
    WorkspaceApiScope(
      api: api,
      child: MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.clear();
  });
  tearDown(StudioSession.clear);
  test(
    'every platform role has a separate allowed dashboard; unknown roles deny access',
    () {
      for (final role in roles) {
        expect(workspaceSections(role), isNotEmpty);
      }
      for (final area in ['sales', 'marketing', 'finance', 'accounts']) {
        expect(workspaceSections('platform_$area'), [area, 'profile']);
      }
      expect(workspaceSections('organizer_staff'), isNot(contains('budgets')));
      expect(workspaceSections('organizer_staff'), isNot(contains('credits')));
      expect(
        workspaceSections('platform_support'),
        isNot(contains('accounts')),
      );
      expect(
        workspaceSections('platform_developer'),
        isNot(contains('finance')),
      );
      expect(workspaceSections('unexpected-role'), isEmpty);
    },
  );
  for (final role in platformWorkspaceRoles) {
    test(
      '$role password login adopts the returned session without OTP',
      () async {
        final api = PlatformApi.forTesting(
          MockClient((r) async {
            expect(r.url.path.endsWith('/platform/auth/login'), isTrue);
            return response({'accessToken': 'token-$role', 'user': user(role)});
          }),
        );
        expect(
          await api.login(
            email: 'preview@example.test',
            password: 'example123',
          ),
          isNull,
        );
        expect(StudioSession.token, 'token-$role');
        expect(StudioSession.user?.role, role);
      },
    );
  }
  test(
    'couple and organizer login keep OTP and do not adopt a session prematurely',
    () async {
      final api = PlatformApi.forTesting(
        MockClient(
          (r) async => response({
            'purpose': 'login',
            'challenge': 'code-reference',
            'email': 'pr***@example.test',
          }),
        ),
      );
      final challenge = await api.login(
        email: 'preview@example.test',
        password: 'example123',
      );
      expect(challenge?.challenge, 'code-reference');
      expect(StudioSession.isSignedIn, isFalse);
    },
  );
  test(
    'password rotation replaces the token and authenticated requests use the new token',
    () async {
      await StudioSession.save(
        'old-token',
        StudioUser.fromJson(user('platform_sales')),
      );
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          if (r.url.path.endsWith('change-password')) {
            expect(jsonDecode(r.body)['newPassword'], 'nextPassword123');
            return response({
              'accessToken': 'new-token',
              'user': user('platform_sales'),
            });
          }
          expect(r.headers['Authorization'], 'Bearer new-token');
          return response(report);
        }),
      );
      await api.changeWorkspacePassword('oldPassword123', 'nextPassword123');
      await api.workspace('GET', '/platform/admin/dashboards/sales');
      expect(StudioSession.token, 'new-token');
    },
  );
  test('401 expires the session and 403 preserves it', () async {
    await StudioSession.save(
      'token',
      StudioUser.fromJson(user('platform_sales')),
    );
    final forbidden = PlatformApi.forTesting(
      MockClient((r) async => response({'message': 'Forbidden'}, 403)),
    );
    await expectLater(
      forbidden.workspace('GET', '/platform/admin/accounts'),
      throwsA(isA<StudioException>()),
    );
    expect(StudioSession.isSignedIn, isTrue);
    final expired = PlatformApi.forTesting(
      MockClient((r) async => response({'message': 'Expired'}, 401)),
    );
    await expectLater(
      expired.workspace('GET', '/platform/admin/dashboards/sales'),
      throwsA(isA<StudioException>()),
    );
    expect(StudioSession.isSignedIn, isFalse);
  });
  test('EUR parsing and retry references preserve financial correctness', () {
    expect(euroCents('12.34'), 1234);
    expect(euroCents('12,3'), 1230);
    for (final invalid in ['-1', 'NaN', '1.234', '1e5']) {
      expect(() => euroCents(invalid), throwsFormatException);
    }
    final attempt = WorkspaceAttempt();
    final first = attempt.forPayload({'amount': 1234});
    expect(attempt.forPayload({'amount': 1234}), first);
    expect(attempt.forPayload({'amount': 1500}), isNot(first));
  });
  for (final kind in ['sales', 'marketing', 'finance']) {
    testWidgets(
      '$kind report loads API data and fits a narrow phone with large text',
      (tester) async {
        tester.view.physicalSize = const Size(320, 780);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final api = PlatformApi.forTesting(
          MockClient((r) async {
            expect(r.url.path.endsWith('/dashboards/$kind'), isTrue);
            expect(r.url.queryParameters['currency'], 'EUR');
            return response(report);
          }),
        );
        await open(tester, api, BusinessReportView(kind: kind), scale: 1.5);
        expect(find.text('EUR 123.45'), findsWidgets);
        expect(find.text('Confirmed sales'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
  testWidgets('cross-role page is blocked before it can request account data', (
    tester,
  ) async {
    await StudioSession.save(
      'sales-token',
      StudioUser.fromJson(user('platform_sales')),
    );
    final paths = <String>[];
    final api = PlatformApi.forTesting(
      MockClient((r) async {
        paths.add(r.url.path);
        return response({'user': user('platform_sales')});
      }),
    );
    await tester.pumpWidget(
      WorkspaceApiScope(
        api: api,
        child: const MaterialApp(home: WorkspaceScreen(section: 'accounts')),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.text('This workspace is not available for your account.'),
      findsOneWidget,
    );
    expect(paths.where((s) => s.endsWith('/admin/accounts')), isEmpty);
  });
  testWidgets(
    'budgets record payments in cents and reuse the reference after a network failure',
    (tester) async {
      final requests = <Map<String, dynamic>>[];
      int paid = 2500;
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          if (r.method == 'POST') {
            requests.add(Map<String, dynamic>.from(jsonDecode(r.body)));
            if (requests.length == 1) {
              return response({'message': 'Temporary failure'}, 500);
            }
            paid += requests.last['amount'] as int;
            return response({'id': 'payment'});
          }
          if (r.url.path.endsWith('/payments')) return response([]);
          return response({
            'summary': {
              'total': 10000,
              'paid': paid,
              'remaining': 10000 - paid,
              'overpaid': 0,
            },
            'weddings': [
              {
                'id': wedding,
                'name': 'Preview Wedding',
                'total': 10000,
                'version': 1,
                'paid': paid,
                'remaining': 10000 - paid,
                'overpaid': 0,
              },
            ],
          });
        }),
      );
      await open(tester, api, const OrganizerBudgetView());
      await tester.ensureVisible(find.text('Record payment'));
      await tester.tap(find.text('Record payment'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Amount (EUR)'),
        '12.34',
      );
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(find.text('Temporary failure'), findsOneWidget);
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(requests.length, 2);
      expect(requests[0]['amount'], 1234);
      expect(requests[1]['requestId'], requests[0]['requestId']);
      expect(paid, 3734);
      expect(find.text('EUR 62.66'), findsWidgets);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('team members cannot create enquiries from their assigned list', (
    tester,
  ) async {
    await StudioSession.save(
      'member-token',
      StudioUser.fromJson(user('organizer_staff')),
    );
    final api = PlatformApi.forTesting(
      MockClient(
        (r) async => response({
          'canEdit': false,
          'canManageLeads': false,
          'records': [],
          'weddings': [],
          'people': [],
          'responses': [],
        }),
      ),
    );
    await open(tester, api, const PlanningView(mode: 'enquiries'));
    expect(find.text('Add enquiry'), findsNothing);
    expect(tester.takeException(), isNull);
  });
  for (final role in platformWorkspaceRoles) {
    testWidgets('$role opens only its own native dashboard', (tester) async {
      await StudioSession.save('role-token', StudioUser.fromJson(user(role)));
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          if (r.url.path.endsWith('/auth/me')) {
            return response({'user': user(role)});
          }
          if (r.url.path.contains('/dashboards/')) return response(report);
          if (r.url.path.endsWith('/developer/overview')) {
            return response({
              'api': {'status': 'online'},
              'database': {'status': 'connected', 'latencyMs': 2},
              'runtime': {
                'memoryMb': 100,
                'environment': 'test',
                'nodeVersion': 'test',
                'uptimeSeconds': 1,
              },
              'metrics': {},
              'services': [],
              'monitoringAvailable': true,
            });
          }
          if (r.url.path.endsWith('/contacts')) return response([]);
          return response({
            'rows': [],
            'total': 0,
            'accounts': 2,
            'users': 3,
            'organizers': 1,
          });
        }),
      );
      await tester.pumpWidget(
        WorkspaceApiScope(
          api: api,
          child: const MaterialApp(home: WorkspaceScreen()),
        ),
      );
      await tester.pumpAndSettle();
      final section = workspaceSections(role).first;
      expect(find.text(workspaceTitles[section]!), findsWidgets);
      expect(
        find.text('This workspace is not available for your account.'),
        findsNothing,
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    });
  }
  test(
    'private document downloads carry auth and sanitize the exported filename',
    () async {
      await StudioSession.save(
        'file-token',
        StudioUser.fromJson(user('organizer_owner')),
      );
      final api = PlatformApi.forTesting(
        MockClient((r) async {
          expect(r.headers['Authorization'], 'Bearer file-token');
          return http.Response(
            '%PDF-test',
            200,
            headers: {
              'content-type': 'application/pdf',
              'content-disposition': 'attachment; filename="../contract.pdf"',
            },
          );
        }),
      );
      final file = await api.downloadWorkspaceDocument(wedding);
      expect(utf8.decode(file.bytes), '%PDF-test');
      expect(file.mime, 'application/pdf');
      expect(file.name, isNot(contains('/')));
    },
  );
  testWidgets('calendar dates and assigned task details fit a small screen', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 780);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await StudioSession.save(
      'member-token',
      StudioUser.fromJson(user('organizer_staff')),
    );
    final date = DateTime.now().toUtc().toIso8601String();
    final api = PlatformApi.forTesting(
      MockClient(
        (r) async => response({
          'records': [],
          'weddings': [],
          'legacyTasks': [
            {'title': 'Confirm flowers', 'createdAt': date, 'dueAt': date},
          ],
          'canEdit': false,
        }),
      ),
    );
    await open(tester, api, const PlanningView(mode: 'calendar'), scale: 1.5);
    expect(find.text('Confirm flowers'), findsNWidgets(2));
    expect(tester.takeException(), isNull);
  });
}
