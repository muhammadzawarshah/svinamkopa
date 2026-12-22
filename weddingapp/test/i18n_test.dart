import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/l10n/i18n.dart';
import 'package:weddingapp/l10n/lv_strings.dart';

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppLanguage.instance.set('en');
  });

  test('English is the default and passes text through', () {
    expect(tr('Sign out'), 'Sign out');
    expect(trArgs('Code: {0}', ['1234']), 'Code: 1234');
  });

  test('Latvian comes from the dictionary and is saved', () async {
    await AppLanguage.instance.set('lv');
    expect(tr('Sign out'), lvStrings['Sign out']);
    expect(trArgs('Code: {0}', ['1234']), 'Kods: 1234');
    // Unknown text stays English rather than disappearing.
    expect(tr('Not in the dictionary'), 'Not in the dictionary');
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('app_language'), 'lv');
  });

  test('Latvian plurals follow the 1 / 11 rule', () async {
    await AppLanguage.instance.set('lv');
    expect(trPlural(1, 'day', 'days'), 'diena');
    expect(trPlural(21, 'day', 'days'), 'diena');
    expect(trPlural(11, 'day', 'days'), 'dienas');
    expect(trPlural(2, 'day', 'days'), 'dienas');
    await AppLanguage.instance.set('en');
    expect(trPlural(21, 'day', 'days'), 'days');
  });

  testWidgets('switching language re-translates without losing state', (
    tester,
  ) async {
    final language = AppLanguage.instance;
    await tester.pumpWidget(
      ValueListenableBuilder<String>(
        valueListenable: language,
        builder: (context, value, child) => MaterialApp(
          locale: language.locale,
          home: Builder(
            builder: (context) {
              return Scaffold(body: Text(tr('Sign out')));
            },
          ),
        ),
      ),
    );
    expect(find.text('Sign out'), findsOneWidget);
    await language.set('lv');
    await tester.pumpAndSettle();
    expect(find.text(lvStrings['Sign out']!), findsOneWidget);
  });
}
