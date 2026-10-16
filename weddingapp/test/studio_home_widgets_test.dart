import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/widgets/studio/studio_home_widgets.dart';

const plan = Plan(
  id: 'sample',
  key: 'complete',
  name: 'Complete',
  tagline: 'One beautiful home for your celebration.',
  highlights: [
    'Guest photos and videos',
    'Your private wedding website',
    'A private guest space',
    'Download your memories',
  ],
  priceMonthly: 1200,
  priceYearly: 11900,
  priceLifetime: 0,
  currency: 'EUR',
  featured: true,
  features: ['memories', 'website'],
);

Widget host(Widget child, {double scale = 1}) => MaterialApp(
  theme: HomeTheme.themeData,
  home: MediaQuery(
    data: MediaQueryData(textScaler: TextScaler.linear(scale)),
    child: Scaffold(
      body: SingleChildScrollView(
        child: Padding(padding: const EdgeInsets.all(20), child: child),
      ),
    ),
  ),
);

void main() {
  testWidgets('package details expand and selection uses the chosen plan', (
    tester,
  ) async {
    var chosen = 0;
    await tester.pumpWidget(
      host(HomePlanCard(plan: plan, cycle: 'yearly', onChoose: () => chosen++)),
    );
    expect(find.text(formatMoney(11900, 'EUR')), findsOneWidget);
    expect(find.text(plan.yearlySaving!), findsOneWidget);
    expect(find.text('Guest photos and videos'), findsOneWidget);
    expect(find.text('Download your memories'), findsNothing);
    await tester.tap(find.text('See all features'));
    await tester.pumpAndSettle();
    expect(find.text('Download your memories'), findsOneWidget);
    await tester.ensureVisible(find.text('Choose this package'));
    await tester.tap(find.text('Choose this package'));
    expect(chosen, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('unavailable and owned packages cannot start checkout', (
    tester,
  ) async {
    var chosen = 0;
    await tester.pumpWidget(
      host(
        HomePlanCard(plan: plan, cycle: 'lifetime', onChoose: () => chosen++),
      ),
    );
    expect(find.text('Unavailable'), findsOneWidget);
    await tester.tap(find.text('Not available'));
    expect(chosen, 0);
    await tester.pumpWidget(
      host(
        HomePlanCard(
          plan: plan,
          cycle: 'monthly',
          owned: true,
          onChoose: () => chosen++,
        ),
      ),
    );
    expect(find.text(formatMoney(1200, 'EUR')), findsOneWidget);
    expect(find.text(plan.yearlySaving!), findsNothing);
    await tester.tap(find.text('Your current package'));
    expect(chosen, 0);
  });

  testWidgets('billing choices and cards fit narrow screens with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    String chosen = 'yearly';
    await tester.pumpWidget(
      host(
        Column(
          children: [
            HomeCycleToggle(
              cycle: chosen,
              onChanged: (value) => chosen = value,
            ),
            const SizedBox(height: 20),
            HomePlanCard(plan: plan, cycle: 'yearly', onChoose: () {}),
          ],
        ),
        scale: 1.8,
      ),
    );
    await tester.tap(find.text('Monthly'));
    expect(chosen, 'monthly');
    expect(tester.takeException(), isNull);
  });
}
