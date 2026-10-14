import 'package:flutter_test/flutter_test.dart';
import 'package:weddingapp/app.dart';

void main() {
  testWidgets('a fresh install opens on the Wedding Studio storefront', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const WeddingApp());

    // Nothing has joined a wedding yet, so the splash names the product
    // rather than a couple.
    expect(find.text('Wedding Studio'), findsOneWidget);
    expect(find.text('YOUR MOMENTS, FOREVER'), findsOneWidget);

    // Past the splash timer and onto the shop window. Deliberately not
    // `pumpAndSettle`: the storefront is waiting on the server for its prices,
    // and the spinner it shows while it waits never settles.
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();

    expect(find.textContaining('Lasting Memories'), findsOneWidget);

    // The way in for a guest holding a code sits directly under the hero,
    // ahead of every selling section — it is why most people install this app.
    await tester.scrollUntilVisible(find.text('Invited to a wedding?'), 220);
    expect(find.text('Enter code'), findsOneWidget);
  });
}
