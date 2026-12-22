import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/l10n/i18n.dart';
import 'package:weddingapp/screens/studio/organizer_workspace.dart';

Future<void> _show(WidgetTester tester, Map<String, dynamic> result) async {
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => TextButton(
            onPressed: () => showInviteResult(context, result),
            child: const Text('go'),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('go'));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppLanguage.instance.set('en');
  });

  testWidgets('an emailed invitation says so and keeps the link', (
    tester,
  ) async {
    await _show(tester, {
      'email': 'anna@example.com',
      'inviteUrl': 'https://svinamkopa.lv/invite/abc',
      'emailed': true,
    });
    expect(find.text('Invitation sent'), findsOneWidget);
    expect(find.textContaining('anna@example.com'), findsOneWidget);
    expect(find.text('https://svinamkopa.lv/invite/abc'), findsOneWidget);
    expect(find.text('Share'), findsOneWidget);
  });

  testWidgets('an unsent email offers the link to send by hand', (
    tester,
  ) async {
    await _show(tester, {
      'email': 'anna@example.com',
      'inviteUrl': 'https://svinamkopa.lv/invite/abc',
      'emailed': false,
    });
    expect(find.text('Email could not be sent'), findsOneWidget);
    expect(find.text('Copy'), findsOneWidget);
  });

  testWidgets('an existing account is joined without a link', (tester) async {
    await _show(tester, {
      'email': 'anna@example.com',
      'inviteUrl': null,
      'emailed': true,
      'joined': true,
    });
    expect(find.text('Added to the wedding'), findsOneWidget);
    expect(find.text('Copy'), findsNothing);
  });
}
