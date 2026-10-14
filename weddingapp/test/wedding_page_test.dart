import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weddingapp/models/wedding_models.dart';
import 'package:weddingapp/theme/wedding_theme.dart';
import 'package:weddingapp/widgets/wedding_sections.dart';

/// The wedding page's sections, rendered at phone size.
///
/// These sections are ports of the website's, and the thing most likely to go
/// wrong in a port is the layout: a row the CSS lets wrap has no wrapping in
/// Flutter, and overflows. An overflow throws during a pump, so simply drawing
/// each section at 390×844 is a real check, and the copy assertions keep the
/// two surfaces saying the same words.

const _overview = WeddingOverview(
  brideName: 'Aija',
  groomName: 'Abhi',
  weddingDate: '2099-07-17',
  venueName: 'Birini Castle',
  venueAddress: 'Birini, Latvia',
  mapUrl: 'https://maps.example.com/birini',
  streamUrl: '',
  giftUrl: '',
  heroEyebrow: 'Passport Invitation',
  heroTagline: 'A celebration of two families.',
  heroCtaLabel: 'Begin the journey',
  transportDescription: 'A coach leaves Riga at nine.',
);

Future<void> _draw(WidgetTester tester, List<Widget> sections) async {
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    MaterialApp(
      theme: WeddingTheme.light,
      home: Scaffold(body: ListView(children: sections)),
    ),
  );
}

void main() {
  testWidgets('the hero is the invitation, not a photo with type over it', (tester) async {
    await _draw(tester, [
      WeddingHero(
        overview: _overview,
        onBeginJourney: () {},
        onTransport: () {},
        onGift: () {},
      ),
    ]);

    // The couple's names, lowercased by the stylesheet, and the eyebrow and
    // call to action they set in the admin panel.
    expect(find.textContaining('aija'), findsOneWidget);
    expect(find.text('PASSPORT INVITATION'), findsOneWidget);
    expect(find.text('Begin the journey'), findsOneWidget);

    // The three pills under it: the journey, transport, and the gift.
    expect(find.byType(HeroPillButton), findsNWidgets(3));
  });

  testWidgets('the action band offers what the site offers', (tester) async {
    await _draw(tester, [
      WeddingActionBand(
        cards: [
          WeddingActionCard(
            icon: Icons.sensors,
            title: 'Live ceremony',
            text: 'Join the celebration from anywhere when the broadcast room opens.',
            action: 'Open live room',
            onTap: () {},
          ),
          WeddingActionCard(
            icon: Icons.card_giftcard,
            title: 'Send a gift',
            text: 'Choose your currency and send your blessings.',
            action: 'Open gift options',
            onTap: () {},
          ),
        ],
      ),
    ]);

    expect(find.text('Live ceremony'), findsOneWidget);
    expect(find.text('OPEN GIFT OPTIONS'), findsOneWidget);
  });

  testWidgets('the countdown shows only while the day is still ahead', (tester) async {
    await _draw(tester, [const WeddingIntroBand(weddingDate: '2099-07-17')]);
    expect(find.text('COUNTDOWN'), findsOneWidget);
    expect(find.text('DAYS TO GO'), findsOneWidget);

    await _draw(tester, [const WeddingIntroBand(weddingDate: '2001-07-17')]);
    expect(find.text('COUNTDOWN'), findsNothing);
    // The couple's note stays either way.
    expect(find.text('Thank you for being part of our story!'), findsOneWidget);
  });

  testWidgets('the itinerary draws a row per event', (tester) async {
    await _draw(tester, [
      const WeddingItinerary(
        events: [
          WeddingEvent(
            title: 'Ceremony',
            date: '17.07',
            time: '14:00',
            venue: 'Birini Castle',
            description: 'The vows, in the castle garden.',
          ),
          WeddingEvent(
            title: 'Dinner',
            date: '17.07',
            time: '19:00',
            venue: 'The great hall',
            description: '',
          ),
        ],
      ),
    ]);

    expect(find.text('Wedding itinerary'), findsOneWidget);
    expect(find.text('Ceremony'), findsOneWidget);
    expect(find.text('14:00'), findsOneWidget);
  });

  testWidgets('family members are split the way the website splits them', (tester) async {
    await _draw(tester, [
      const WeddingFamilySection(
        members: [
          FamilyMember(name: 'Aija', relation: 'Bride', side: 'Couple', imageAsset: ''),
          FamilyMember(name: 'Rita', relation: 'Mother', side: "Bride's Family", imageAsset: ''),
          FamilyMember(name: 'Rex', relation: 'Good boy', side: 'Pets', imageAsset: ''),
        ],
        overview: _overview,
      ),
    ]);

    expect(find.text('The Couple'), findsOneWidget);
    expect(find.text('Our Pets'), findsOneWidget);
    expect(find.text('Aija Family'), findsOneWidget);
  });

  testWidgets('the venue band and the footer render', (tester) async {
    await _draw(tester, [
      WeddingLocationStrip(overview: _overview, onDirections: () {}),
      const WeddingFooter(overview: _overview),
    ]);

    expect(find.text('Birini Castle'), findsOneWidget);
    expect(find.text('Open directions'), findsOneWidget);
    expect(find.text('A & A'), findsOneWidget);
  });

  testWidgets('a wedding with nothing filled in still draws', (tester) async {
    await _draw(tester, [
      WeddingHero(
        overview: WeddingOverview.fallback,
        onBeginJourney: () {},
        onTransport: () {},
        onGift: () {},
      ),
      const WeddingActionBand(cards: []),
      const WeddingIntroBand(weddingDate: ''),
      const WeddingItinerary(events: []),
      const WeddingFamilySection(members: [], overview: WeddingOverview.fallback),
      WeddingLocationStrip(overview: WeddingOverview.fallback, onDirections: () {}),
    ]);

    // The hero falls back to the same defaults the website's does.
    expect(find.text('PASSPORT INVITATION'), findsOneWidget);
  });
}
