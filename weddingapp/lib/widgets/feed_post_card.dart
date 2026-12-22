import 'package:flutter/material.dart';

import '../models/feed_models.dart';
import '../theme/wedding_theme.dart';
import 'media_image.dart';
import 'animated_emoji.dart';
import '../l10n/i18n.dart';

/// One post in the memories feed — the website's `.card`.
///
/// Header, caption, collage, reaction summary, action bar, comments, in that
/// order and at those sizes (`web/src/styles/feed.css`, `.card` onwards). A
/// post with no caption renders no caption. A guest whose name never made it
/// into the upload renders as "A guest".
class FeedPostCard extends StatelessWidget {
  const FeedPostCard({
    required this.post,
    required this.onOpen,
    required this.onReact,
    required this.onComment,
    this.onMore,
    this.onCommentMore,
    this.eventTitle,
    super.key,
  });

  final FeedPost post;
  final void Function(int index) onOpen;
  final void Function(String emoji) onReact;
  final VoidCallback onComment;

  /// The post's "…" menu: report the post or block its author.
  final VoidCallback? onMore;

  /// Long-press on a comment: report it or block its author.
  final void Function(FeedComment comment)? onCommentMore;
  final String? eventTitle;

  @override
  Widget build(BuildContext context) {
    final name = displayNameOrFallback(post.displayName);
    final caption = postCaptionOrNull(post.caption);

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: FeedTokens.card,
        borderRadius: BorderRadius.circular(10),
        boxShadow: FeedTokens.shadow,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // `.ph` — avatar, name, and when it was posted.
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
            child: Row(
              children: [
                FeedAvatar(name: name, colorSeed: post.colorSeed, size: 40),
                const SizedBox(width: 9),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: FeedTokens.body,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: FeedTokens.txt,
                        ),
                      ),
                      Row(
                        children: [
                          Text(
                            postAge(post.createdAt),
                            style: TextStyle(
                              fontFamily: FeedTokens.body,
                              fontSize: 14.5,
                              color: FeedTokens.txt2,
                            ),
                          ),
                          const SizedBox(width: 5),
                          const Icon(
                            Icons.public,
                            size: 12,
                            color: FeedTokens.txt2,
                          ),
                          if (eventTitle != null &&
                              eventTitle!.trim().isNotEmpty) ...[
                            const SizedBox(width: 5),
                            Flexible(
                              child: Text(
                                '· ${eventTitle!}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontFamily: FeedTokens.body,
                                  fontSize: 14.5,
                                  color: FeedTokens.txt2,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
                if (onMore != null)
                  IconButton(
                    tooltip: tr('More options'),
                    onPressed: onMore,
                    icon: const Icon(
                      Icons.more_horiz_rounded,
                      color: FeedTokens.txt2,
                    ),
                  ),
              ],
            ),
          ),

          // `.px`
          if (caption != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
              child: Text(
                caption,
                style: TextStyle(
                  fontFamily: FeedTokens.body,
                  fontSize: 15,
                  height: 1.4,
                  color: FeedTokens.txt,
                ),
              ),
            ),

          PhotoCollage(memories: post.memories, onOpen: onOpen),

          // `.sum` — who reacted, and how many comments.
          if (post.reactionCount > 0 || post.commentCount > 0)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                children: [
                  if (post.reactionCount > 0) ...[
                    _ReactionBubbles(counts: post.reactionCounts),
                    const SizedBox(width: 6),
                    Text(
                      '${post.reactionCount}',
                      style: TextStyle(
                        fontFamily: FeedTokens.body,
                        fontSize: 15,
                        color: FeedTokens.txt2,
                      ),
                    ),
                  ],
                  const Spacer(),
                  if (post.commentCount > 0)
                    Text(
                      post.commentCount == 1
                          ? tr('1 comment')
                          : '${post.commentCount} comments',
                      style: TextStyle(
                        fontFamily: FeedTokens.body,
                        fontSize: 15,
                        color: FeedTokens.txt2,
                      ),
                    ),
                ],
              ),
            ),

          // `.acts` — one hairline, then three equal buttons.
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Container(
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: FeedTokens.line)),
              ),
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  Expanded(
                    child: _Action(
                      label: post.myReaction ?? tr('Like'),
                      icon: Icons.favorite_border,
                      emoji: post.myReaction,
                      active: post.myReaction != null,
                      onTap: () => onReact(post.myReaction ?? '❤️'),
                      onLongPress: () => _pickReaction(context),
                    ),
                  ),
                  Expanded(
                    child: _Action(
                      label: tr('Comment'),
                      icon: Icons.mode_comment_outlined,
                      onTap: onComment,
                    ),
                  ),
                  Expanded(
                    child: _Action(
                      label: tr('Open'),
                      icon: Icons.open_in_full,
                      onTap: () => onOpen(0),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // `.cms` — the two most recent comments, as the card shows them.
          if (post.comments.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final comment in post.comments.take(2))
                    GestureDetector(
                      onLongPress: onCommentMore == null
                          ? null
                          : () => onCommentMore!(comment),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: _Comment(comment: comment),
                      ),
                    ),
                  if (post.commentCount > post.comments.length)
                    GestureDetector(
                      onTap: onComment,
                      child: Text(
                        trArgs('View all {0} comments', [post.commentCount]),
                        style: TextStyle(
                          fontFamily: FeedTokens.body,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: FeedTokens.txt2,
                        ),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  /// `.feed-reaction-picker` — the full set, on a long press.
  void _pickReaction(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: FeedTokens.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(FeedTokens.radiusLarge),
        ),
      ),
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Wrap(
            alignment: WrapAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final emoji in kReactions)
                InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: () {
                    Navigator.pop(sheetContext);
                    onReact(emoji);
                  },
                  child: Container(
                    width: 44,
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: post.myReaction == emoji
                          ? FeedTokens.line
                          : Colors.transparent,
                    ),
                    child: AnimatedEmoji(emoji, size: 30),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.av` — the initials disc. Its colour comes from the guest's seed, so the
/// same person is the same colour on every render and on both surfaces.
class FeedAvatar extends StatelessWidget {
  const FeedAvatar({
    required this.name,
    required this.colorSeed,
    this.size = 40,
    super.key,
  });

  final String name;
  final int colorSeed;
  final double size;

  /// `AVATAR_COLORS` in `web/src/lib/memory-model.ts`. Indexed by an integer,
  /// which is why these six are the one exception to "no hex outside tokens".
  static const List<Color> palette = [
    Color(0xFF8A6812),
    Color(0xFF9C5B34),
    Color(0xFF5C6B4A),
    Color(0xFF5C5F55),
    Color(0xFF4E6470),
    Color(0xFF7A5C2E),
  ];

  @override
  Widget build(BuildContext context) {
    final initials = name.trim().isEmpty
        ? 'A'
        : name
              .trim()
              .substring(0, name.trim().length >= 2 ? 2 : 1)
              .toUpperCase();
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: palette[colorSeed.abs() % palette.length],
      ),
      child: Text(
        initials,
        style: TextStyle(
          fontFamily: FeedTokens.body,
          fontSize: size * 0.375,
          fontWeight: FontWeight.w600,
          color: FeedTokens.card,
        ),
      ),
    );
  }
}

/// `.rx` — the overlapping reaction discs in the summary row.
class _ReactionBubbles extends StatelessWidget {
  const _ReactionBubbles({required this.counts});

  final Map<String, int> counts;

  @override
  Widget build(BuildContext context) {
    final top = counts.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final shown = top.take(3).toList();
    if (shown.isEmpty) return const SizedBox.shrink();

    // `margin-left: -4px` on every disc but the first. Flutter has no negative
    // margin — a Container given one lays out at an infinite size rather than
    // overlapping — so the offsets are placed rather than subtracted.
    const size = 22.0;
    const overlap = 4.0;
    return SizedBox(
      width: size + (shown.length - 1) * (size - overlap),
      height: size,
      child: Stack(
        children: [
          for (var index = 0; index < shown.length; index++)
            Positioned(
              left: index * (size - overlap),
              child: Container(
                width: size,
                height: size,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: FeedTokens.card,
                  border: Border.all(color: FeedTokens.line),
                ),
                child: Text(
                  shown[index].key,
                  style: const TextStyle(fontSize: 13.5),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// `.act`
class _Action extends StatelessWidget {
  const _Action({
    required this.label,
    required this.icon,
    required this.onTap,
    this.emoji,
    this.active = false,
    this.onLongPress,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final String? emoji;
  final bool active;
  final VoidCallback? onLongPress;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      onLongPress: onLongPress,
      borderRadius: BorderRadius.circular(6),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (emoji != null)
              AnimatedEmoji(emoji!, size: 22)
            else
              Icon(
                icon,
                size: 20,
                color: active ? FeedTokens.like : FeedTokens.txt2,
              ),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: FeedTokens.body,
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: active ? FeedTokens.like : FeedTokens.txt2,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// `.cm` — one comment: a small avatar and a rounded bubble.
class _Comment extends StatelessWidget {
  const _Comment({required this.comment});

  final FeedComment comment;

  @override
  Widget build(BuildContext context) {
    final name = displayNameOrFallback(comment.displayName);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        FeedAvatar(name: name, colorSeed: comment.colorSeed, size: 32),
        const SizedBox(width: 8),
        Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: FeedTokens.hover,
              borderRadius: BorderRadius.circular(FeedTokens.radiusMedium),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  style: TextStyle(
                    fontFamily: FeedTokens.body,
                    fontSize: 14.5,
                    fontWeight: FontWeight.w600,
                    color: FeedTokens.txt,
                  ),
                ),
                Text(
                  comment.body,
                  style: TextStyle(
                    fontFamily: FeedTokens.body,
                    fontSize: 14,
                    height: 1.4,
                    color: FeedTokens.txt,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// The photo grid inside a post — the website's `.cg` block:
///
///   1  — `.g1` full width, shaped by the photo's own dimensions
///   2  — `.g2` two squares
///   3  — `.g3` one 16:9 across the top, two squares below
///   4+ — `.g4` 2×2, with "+N" over the fourth tile
///
/// The fixed ratios in the multi-photo layouts are what make a column of mixed
/// portrait and landscape read as one feed.
class PhotoCollage extends StatelessWidget {
  const PhotoCollage({required this.memories, required this.onOpen, super.key});

  final List<FeedMemory> memories;
  final void Function(int index) onOpen;

  static const double _gap = 2;

  @override
  Widget build(BuildContext context) {
    final usable = memories.where((m) => m.fileUrl.isNotEmpty).toList();
    if (usable.isEmpty) return const SizedBox.shrink();

    final shown = usable.take(4).toList();
    final extra = usable.length - shown.length;

    return switch (shown.length) {
      1 => AspectRatio(
        aspectRatio: shown[0].aspectRatio,
        child: _Tile(memory: shown[0], onTap: () => onOpen(0)),
      ),
      2 => Row(
        children: [
          Expanded(child: _square(shown[0], 0)),
          const SizedBox(width: _gap),
          Expanded(child: _square(shown[1], 1)),
        ],
      ),
      3 => Column(
        children: [
          AspectRatio(
            aspectRatio: 16 / 9,
            child: _Tile(memory: shown[0], onTap: () => onOpen(0)),
          ),
          const SizedBox(height: _gap),
          Row(
            children: [
              Expanded(child: _square(shown[1], 1)),
              const SizedBox(width: _gap),
              Expanded(child: _square(shown[2], 2)),
            ],
          ),
        ],
      ),
      _ => Column(
        children: [
          Row(
            children: [
              Expanded(child: _square(shown[0], 0)),
              const SizedBox(width: _gap),
              Expanded(child: _square(shown[1], 1)),
            ],
          ),
          const SizedBox(height: _gap),
          Row(
            children: [
              Expanded(child: _square(shown[2], 2)),
              const SizedBox(width: _gap),
              Expanded(child: _square(shown[3], 3, extra: extra)),
            ],
          ),
        ],
      ),
    };
  }

  Widget _square(FeedMemory memory, int index, {int extra = 0}) {
    return AspectRatio(
      aspectRatio: 1,
      child: _Tile(memory: memory, extra: extra, onTap: () => onOpen(index)),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.memory, required this.onTap, this.extra = 0});

  final FeedMemory memory;
  final VoidCallback onTap;
  final int extra;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Stack(
        fit: StackFit.expand,
        children: [
          MediaImage(source: memory.fileUrl, fit: BoxFit.cover),
          // `.feed-video-play`
          if (memory.isVideo)
            Center(
              child: Container(
                width: 46,
                height: 46,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: FeedTokens.txt.withValues(alpha: 0.68),
                  border: Border.all(
                    color: FeedTokens.card.withValues(alpha: 0.88),
                    width: 2,
                  ),
                ),
                child: const Icon(
                  Icons.play_arrow,
                  size: 21,
                  color: FeedTokens.card,
                ),
              ),
            ),
          // `.plus`
          if (extra > 0)
            ColoredBox(
              color: FeedTokens.txt.withValues(alpha: 0.45),
              child: Center(
                child: Text(
                  '+$extra',
                  style: TextStyle(
                    fontFamily: FeedTokens.body,
                    fontSize: 38,
                    fontWeight: FontWeight.w600,
                    color: FeedTokens.card,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
