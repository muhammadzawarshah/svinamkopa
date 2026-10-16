import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/screens/chatbot_screen.dart';
import 'package:weddingapp/theme/wedding_theme.dart';
import 'package:weddingapp/widgets/app_components.dart';
import 'package:weddingapp/widgets/server_settings_dialog.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets(
    'assistant composer stays usable on a narrow phone with keyboard',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          theme: WeddingTheme.light,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(1.5)),
            child: child!,
          ),
          home: const ChatbotScreen(),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      tester.view.viewInsets = const FakeViewPadding(bottom: 220);
      await tester.pumpAndSettle();
      await tester.tap(find.byType(TextField));
      await tester.enterText(find.byType(TextField), 'Where is the venue?');
      expect(find.byTooltip('Send message').hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
      // No question is submitted during layout verification.
    },
  );

  testWidgets('empty states can scroll at large text sizes', (tester) async {
    tester.view.physicalSize = const Size(320, 480);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: WeddingTheme.light,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(2)),
          child: child!,
        ),
        home: Scaffold(
          appBar: AppBar(title: const Text('Couple & family')),
          body: const WeddingEmptyState(
            title: 'The people we love',
            message:
                'The hosts have not added their family yet. Their introductions will appear here.',
            icon: Icons.favorite_border_rounded,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.textContaining('Their introductions'));
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'connection dialog keeps save reachable with keyboard and closes without changing address',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final original = AppConfig.apiBaseUrl;
      await tester.pumpWidget(
        MaterialApp(
          theme: WeddingTheme.light,
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => showServerSettingsDialog(context),
                child: const Text('Settings'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Settings'));
      await tester.pumpAndSettle();
      tester.view.viewInsets = const FakeViewPadding(bottom: 220);
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextField),
        'https://preview.example.com/api',
      );
      await tester.ensureVisible(find.text('Save connection'));
      expect(find.text('Save connection').hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
      tester.view.viewInsets = const FakeViewPadding();
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byTooltip('Close'));
      await tester.tap(find.byTooltip('Close'));
      await tester.pumpAndSettle();
      expect(AppConfig.apiBaseUrl, original);
      expect(find.text('Settings'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
