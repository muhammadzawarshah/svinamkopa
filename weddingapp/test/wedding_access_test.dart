import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/screens/login_screen.dart';
import 'package:weddingapp/screens/join_wedding_screen.dart';
import 'package:weddingapp/widgets/wedding_access_widgets.dart';

Future<void> open(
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

Future<void> tap(WidgetTester tester, String label) async {
  await tester.ensureVisible(find.text(label));
  await tester.tap(find.text(label));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppConfig.clearTenant();
  });

  testWidgets('PIN input supports paste, leading zeroes and four digits only', (
    tester,
  ) async {
    final controller = TextEditingController();
    addTearDown(controller.dispose);
    await open(
      tester,
      Scaffold(
        body: InvitationPinField(controller: controller, onSubmitted: () {}),
      ),
    );
    await tester.enterText(find.byType(TextField), '0a12345');
    expect(controller.text, '0123');
    await tester.enterText(find.byType(TextField), '01');
    expect(controller.text, '01');
    expect(find.byType(TextField), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'access gate shows the chosen wedding and validates incomplete codes locally',
    (tester) async {
      await AppConfig.setTenant('preview-wedding', name: 'Alex & Jamie');
      await open(tester, const LoginScreen());
      expect(find.text('Alex & Jamie'), findsOneWidget);
      await tap(tester, 'Enter the celebration');
      expect(
        find.text('Please enter all 4 digits of your access code.'),
        findsOneWidget,
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('invitation-pin-input')),
      );
      await tester.enterText(
        find.byKey(const ValueKey('invitation-pin-input')),
        '12',
      );
      await tap(tester, 'Enter the celebration');
      expect(
        find.text('Please enter all 4 digits of your access code.'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'wedding lookup retains invitation slugs and validates empty input',
    (tester) async {
      await open(tester, const JoinWeddingScreen());
      await tap(tester, 'Find my wedding');
      expect(
        find.text('Enter the wedding code from your invitation.'),
        findsOneWidget,
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('wedding-invitation-code')),
      );
      await tester.enterText(
        find.byKey(const ValueKey('wedding-invitation-code')),
        'alex-jamie',
      );
      await tester.pump();
      expect(
        tester
            .widget<TextField>(
              find.byKey(const ValueKey('wedding-invitation-code')),
            )
            .controller!
            .text,
        'alex-jamie',
      );
      expect(
        find.text('Enter the wedding code from your invitation.'),
        findsNothing,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'changing weddings clears the old workspace before showing lookup',
    (tester) async {
      await AppConfig.setTenant('preview-wedding', name: 'Alex & Jamie');
      await open(tester, const LoginScreen());
      await tap(tester, 'Join a different wedding');
      expect(AppConfig.hasTenant, isFalse);
      expect(find.text('Find my wedding'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'small screens, large text and keyboard keep code entry and button reachable',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await open(tester, const LoginScreen(), scale: 1.8);
      expect(tester.takeException(), isNull);
      tester.view.viewInsets = const FakeViewPadding(bottom: 220);
      addTearDown(tester.view.resetViewInsets);
      await tester.pumpAndSettle();
      await tester.ensureVisible(
        find.byKey(const ValueKey('invitation-pin-input')),
      );
      await tester.enterText(
        find.byKey(const ValueKey('invitation-pin-input')),
        '12',
      );
      await tester.ensureVisible(find.text('Enter the celebration'));
      expect(find.text('Enter the celebration').hitTestable(), findsOneWidget);
      expect(
        find.byKey(const ValueKey('wedding-access-back')).hitTestable(),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'Back is visible on root code pages and preserves the selected wedding',
    (tester) async {
      await AppConfig.setTenant('preview-wedding', name: 'Alex & Jamie');
      for (final screen in [const LoginScreen(), const JoinWeddingScreen()]) {
        await open(tester, screen);
        expect(
          find.byKey(const ValueKey('wedding-access-back')).hitTestable(),
          findsOneWidget,
        );
        await tester.tap(find.byKey(const ValueKey('wedding-access-back')));
        await tester.pumpAndSettle();
        expect(find.text('Create an account'), findsOneWidget);
        expect(AppConfig.hasTenant, isTrue);
        await tester.pumpWidget(const SizedBox());
      }
    },
  );

  testWidgets(
    'Back returns to the previous screen when navigation history exists',
    (tester) async {
      for (final screen in [const LoginScreen(), const JoinWeddingScreen()]) {
        await tester.pumpWidget(
          MaterialApp(
            home: Builder(
              builder: (context) => Scaffold(
                body: TextButton(
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => screen),
                  ),
                  child: const Text('Open entry'),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.text('Open entry'));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('wedding-access-back')));
        await tester.pumpAndSettle();
        expect(find.text('Open entry'), findsOneWidget);
        expect(find.text('Create an account'), findsNothing);
        await tester.pumpWidget(const SizedBox());
      }
    },
  );

  testWidgets('Android Back also provides a way out of a root wedding lookup', (
    tester,
  ) async {
    await open(tester, const JoinWeddingScreen());
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Create an account'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
