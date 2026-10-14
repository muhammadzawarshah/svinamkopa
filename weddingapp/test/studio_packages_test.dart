import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/theme/studio_theme.dart';
import 'package:weddingapp/widgets/studio/studio_widgets.dart';

/// A package priced the way the seeded ones are: cheaper by the year, and
/// offered as a one-off too.
const _complete = Plan(
  id: 'plan-complete',
  key: 'complete',
  name: 'Complete',
  tagline: 'The website and the memories feed',
  highlights: ['Wedding website', 'Guest memories feed', 'Unlimited guests'],
  priceMonthly: 1200,
  priceYearly: 11900,
  priceLifetime: 24900,
  currency: 'EUR',
  featured: true,
  features: ['memories', 'website'],
);

/// A package sold by subscription only — its one-off price is zero, which is
/// the server's way of saying "not on that cycle" rather than "free".
const _memories = Plan(
  id: 'plan-memories',
  key: 'memories',
  name: 'Memories',
  tagline: 'The guest feed on its own',
  highlights: ['Guest memories feed'],
  priceMonthly: 700,
  priceYearly: 6900,
  priceLifetime: 0,
  currency: 'EUR',
  featured: false,
  features: ['memories'],
);

Widget _host(Widget child) => MaterialApp(
  theme: StudioTheme.themeData,
  home: Scaffold(body: SingleChildScrollView(child: child)),
);

void main() {
  group('money', () {
    test('renders minor units in the currency symbol', () {
      expect(formatMoney(11900, 'EUR'), '€119');
      expect(formatMoney(1250, 'USD'), '\$12.50');
      // A currency with no symbol of ours still has to read as money.
      expect(formatMoney(5000, 'PKR'), '50 PKR');
    });
  });

  group('a package card', () {
    testWidgets('prices the chosen cycle and shows what it saves', (tester) async {
      await tester.pumpWidget(
        _host(StudioPlanCard(plan: _complete, cycle: 'yearly', onChoose: () {})),
      );

      expect(find.text('Complete'), findsOneWidget);
      expect(find.text('€119'), findsOneWidget);
      expect(find.text('/year'), findsOneWidget);
      // 12 × €12 is €144, so €119 saves 17%. Worked out rather than written
      // down, so it stays true when the owner changes a rate.
      expect(find.text('Save 17% vs monthly'), findsOneWidget);
      expect(find.text('Most chosen'), findsOneWidget);
    });

    testWidgets('switching cycle reprices the same card', (tester) async {
      await tester.pumpWidget(
        _host(StudioPlanCard(plan: _complete, cycle: 'lifetime', onChoose: () {})),
      );

      expect(find.text('€249'), findsOneWidget);
      expect(find.text('once'), findsOneWidget);
      // The saving line belongs to the yearly cycle only.
      expect(find.text('Save 17% vs monthly'), findsNothing);
    });

    testWidgets('a cycle the package is not sold on cannot be bought', (tester) async {
      var chosen = false;
      await tester.pumpWidget(
        _host(
          StudioPlanCard(
            plan: _memories,
            cycle: 'lifetime',
            onChoose: () => chosen = true,
          ),
        ),
      );

      // A zero price must not read as free.
      expect(find.text('€0'), findsNothing);
      expect(find.text('—'), findsOneWidget);
      expect(find.text('Not available as a one-off plan'), findsOneWidget);

      await tester.tap(find.text('Not available'));
      await tester.pump();
      expect(chosen, isFalse);
    });

    testWidgets('the package already owned is not sold again', (tester) async {
      var chosen = false;
      await tester.pumpWidget(
        _host(
          StudioPlanCard(
            plan: _complete,
            cycle: 'yearly',
            owned: true,
            onChoose: () => chosen = true,
          ),
        ),
      );

      expect(find.text('Your current package'), findsOneWidget);
      await tester.tap(find.text('Your current package'));
      await tester.pump();
      expect(chosen, isFalse);
    });
  });

  testWidgets('the billing switch reports the cycle that was picked', (tester) async {
    String? picked;
    await tester.pumpWidget(
      _host(StudioCycleToggle(cycle: 'yearly', onChanged: (value) => picked = value)),
    );

    await tester.tap(find.text('One-off'));
    await tester.pump();
    expect(picked, 'lifetime');
  });
}
