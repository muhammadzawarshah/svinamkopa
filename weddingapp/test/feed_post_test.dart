import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weddingapp/models/feed_models.dart';
import 'package:weddingapp/theme/wedding_theme.dart';
import 'package:weddingapp/widgets/feed_post_card.dart';

FeedMemory _memory(String id, {String type = 'image'}) =>
    FeedMemory(id: id, fileUrl: 'https://example.test/$id.jpg', mediaType: type);

FeedPost _post({
  required List<FeedMemory> memories,
  String caption = 'Dancing until the lights came up',
  String name = 'Rita Ozola',
  int reactionCount = 0,
  Map<String, int> reactionCounts = const {},
  String? myReaction,
  int commentCount = 0,
  List<FeedComment> comments = const [],
}) {
  return FeedPost(
    id: 'post-1',
    displayName: name,
    colorSeed: 2,
    caption: caption,
    createdAt: DateTime.now().toIso8601String(),
    memories: memories,
    reactionCount: reactionCount,
    reactionCounts: reactionCounts,
    myReaction: myReaction,
    commentCount: commentCount,
    comments: comments,
  );
}

Future<void> _draw(WidgetTester tester, FeedPost post) async {
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    MaterialApp(
      theme: WeddingTheme.light,
      home: Scaffold(
        body: ListView(
          children: [
            FeedPostCard(
              post: post,
              onOpen: (_) {},
              onReact: (_) {},
              onComment: () {},
            ),
          ],
        ),
      ),
    ),
  );
}

void main() {
  testWidgets('one photo, two, three and four all lay out', (tester) async {
    for (var count = 1; count <= 5; count++) {
      await _draw(
        tester,
        _post(memories: [for (var i = 0; i < count; i++) _memory('m$i')]),
      );
      expect(find.byType(PhotoCollage), findsOneWidget);
    }

    // The fifth and beyond are counted onto the fourth tile, not dropped.
    expect(find.text('+1'), findsOneWidget);
  });

  testWidgets('a caption under three characters renders nothing', (tester) async {
    await _draw(tester, _post(memories: [_memory('m0')], caption: 'ok'));
    expect(find.text('ok'), findsNothing);

    await _draw(tester, _post(memories: [_memory('m0')], caption: 'Our first dance'));
    expect(find.text('Our first dance'), findsOneWidget);
  });

  testWidgets('a guest with no name is "A guest"', (tester) async {
    await _draw(tester, _post(memories: [_memory('m0')], name: '   '));
    expect(find.text('A guest'), findsOneWidget);
  });

  testWidgets('reactions and comments show in the summary row', (tester) async {
    await _draw(
      tester,
      _post(
        memories: [_memory('m0')],
        reactionCount: 4,
        reactionCounts: const {'❤️': 3, '🎉': 1},
        myReaction: '❤️',
        commentCount: 2,
        comments: [
          const FeedComment(
            id: 'c1',
            displayName: 'Anna',
            colorSeed: 1,
            body: 'Beautiful!',
            createdAt: '',
          ),
        ],
      ),
    );

    expect(find.text('4'), findsOneWidget);
    expect(find.text('2 comments'), findsOneWidget);
    expect(find.text('Beautiful!'), findsOneWidget);
  });

  testWidgets('a video tile carries the play badge', (tester) async {
    await _draw(tester, _post(memories: [_memory('m0', type: 'video')]));
    expect(find.byIcon(Icons.play_arrow), findsOneWidget);
  });

  test('post age reads the way the website words it', () {
    final now = DateTime.utc(2026, 7, 17, 12);
    String age(Duration ago) =>
        postAge(now.subtract(ago).toIso8601String(), now);

    expect(age(const Duration(seconds: 10)), 'just now');
    expect(age(const Duration(minutes: 5)), '5m');
    expect(age(const Duration(hours: 3)), '3h');
    expect(age(const Duration(days: 2)), '2d');
    expect(age(const Duration(days: 30)), '17 Jun');
  });

  test('the same guest is always the same colour', () {
    expect(
      FeedAvatar.palette[2 % FeedAvatar.palette.length],
      FeedAvatar.palette[8 % FeedAvatar.palette.length],
    );
  });
}
