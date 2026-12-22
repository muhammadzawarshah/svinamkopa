import '../config/app_config.dart';
import '../l10n/i18n.dart';

/// The memories feed, as the API assembles it.
///
/// These mirror `web/src/lib/feed.ts` field for field, because they parse the
/// same `GET /api/uploads/feed` response. The app used to read the flat
/// `/uploads/approved` list instead and draw one card per file, which is why a
/// guest who sent six photos in one go filled the app's feed with six posts
/// and the website's with one.

/// One photo or video inside a post. `width`/`height` are null until the
/// server-side backfill has run over that row — the collage falls back to 4:3.
class FeedMemory {
  const FeedMemory({
    required this.id,
    required this.fileUrl,
    required this.mediaType,
    this.width,
    this.height,
    this.voiceNoteUrl = '',
  });

  factory FeedMemory.fromApi(Map<String, dynamic> json) => FeedMemory(
    id: (json['id'] ?? '').toString(),
    fileUrl: AppConfig.resolveMedia((json['fileUrl'] ?? '').toString()),
    mediaType: (json['mediaType'] ?? 'image').toString(),
    width: (json['width'] as num?)?.toDouble(),
    height: (json['height'] as num?)?.toDouble(),
    voiceNoteUrl: AppConfig.resolveMedia((json['voiceNoteUrl'] ?? '').toString()),
  );

  final String id;
  final String fileUrl;
  final String mediaType;
  final double? width;
  final double? height;
  final String voiceNoteUrl;

  bool get isVideo => mediaType == 'video';

  /// The shape of a single-photo post, from the photo's own dimensions.
  /// `PhotoCollage` falls back to 4:3 for a row the backfill has not reached.
  double get aspectRatio {
    final w = width;
    final h = height;
    if (w == null || h == null || w <= 0 || h <= 0) return 4 / 3;
    return w / h;
  }
}

class FeedComment {
  const FeedComment({
    required this.id,
    required this.displayName,
    required this.colorSeed,
    required this.body,
    required this.createdAt,
  });

  factory FeedComment.fromApi(Map<String, dynamic> json) {
    final guest = json['guest'] as Map<String, dynamic>? ?? const {};
    return FeedComment(
      id: (json['id'] ?? '').toString(),
      displayName: (guest['displayName'] ?? '').toString(),
      colorSeed: (guest['colorSeed'] as num?)?.toInt() ?? 0,
      body: (json['body'] ?? '').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }

  final String id;
  final String displayName;
  final int colorSeed;
  final String body;
  final String createdAt;
}

/// What one guest sent in one go, assembled by the API at request time.
class FeedPost {
  const FeedPost({
    required this.id,
    required this.displayName,
    required this.colorSeed,
    required this.caption,
    required this.createdAt,
    required this.memories,
    required this.reactionCount,
    required this.reactionCounts,
    required this.myReaction,
    required this.commentCount,
    required this.comments,
    this.eventId,
  });

  factory FeedPost.fromApi(Map<String, dynamic> json) {
    final guest = json['guest'] as Map<String, dynamic>? ?? const {};
    final counts = <String, int>{};
    final rawCounts = json['reactionCounts'];
    if (rawCounts is Map) {
      rawCounts.forEach((key, value) {
        final count = (value as num?)?.toInt() ?? 0;
        if (count > 0) counts[key.toString()] = count;
      });
    }
    return FeedPost(
      id: (json['id'] ?? '').toString(),
      displayName: (guest['displayName'] ?? '').toString(),
      colorSeed: (guest['colorSeed'] as num?)?.toInt() ?? 0,
      eventId: json['eventId']?.toString(),
      caption: (json['caption'] ?? '').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
      memories: ((json['memories'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(FeedMemory.fromApi)
          .where((memory) => memory.fileUrl.isNotEmpty)
          .toList(),
      reactionCount: (json['reactionCount'] as num?)?.toInt() ?? 0,
      reactionCounts: counts,
      myReaction: json['myReaction']?.toString(),
      commentCount: (json['commentCount'] as num?)?.toInt() ?? 0,
      comments: ((json['comments'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(FeedComment.fromApi)
          .toList(),
    );
  }

  final String id;
  final String displayName;
  final int colorSeed;
  final String? eventId;
  final String caption;
  final String createdAt;
  final List<FeedMemory> memories;
  final int reactionCount;
  final Map<String, int> reactionCounts;
  final String? myReaction;
  final int commentCount;
  final List<FeedComment> comments;

  FeedPost copyWith({
    int? reactionCount,
    Map<String, int>? reactionCounts,
    String? myReaction,
    bool clearMyReaction = false,
    int? commentCount,
    List<FeedComment>? comments,
  }) {
    return FeedPost(
      id: id,
      displayName: displayName,
      colorSeed: colorSeed,
      eventId: eventId,
      caption: caption,
      createdAt: createdAt,
      memories: memories,
      reactionCount: reactionCount ?? this.reactionCount,
      reactionCounts: reactionCounts ?? this.reactionCounts,
      myReaction: clearMyReaction ? null : (myReaction ?? this.myReaction),
      commentCount: commentCount ?? this.commentCount,
      comments: comments ?? this.comments,
    );
  }
}

class FeedResponse {
  const FeedResponse({required this.posts, required this.total});

  factory FeedResponse.fromApi(Map<String, dynamic> json) => FeedResponse(
    posts: ((json['posts'] as List<dynamic>?) ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(FeedPost.fromApi)
        .toList(),
    total: (json['total'] as num?)?.toInt() ?? 0,
  );

  final List<FeedPost> posts;
  final int total;
}

/// `displayName` missing → "A guest". Never render an empty string.
String displayNameOrFallback(String? displayName) {
  final trimmed = (displayName ?? '').trim();
  return trimmed.isEmpty ? tr('A guest') : trimmed;
}

/// A caption that is missing, whitespace-only, or under three characters
/// renders as nothing — the rule in `web/src/lib/memory-model.ts`, added after
/// the old page printed placeholder junk like "fxvf" straight to screen.
String? postCaptionOrNull(String? caption) {
  final trimmed = (caption ?? '').trim();
  return trimmed.length < 3 ? null : trimmed;
}

/// How long ago a post was made, in the website's own words.
String postAge(String iso, [DateTime? now]) {
  final then = DateTime.tryParse(iso);
  if (then == null) return '';
  final seconds = (now ?? DateTime.now()).difference(then).inSeconds;
  if (seconds < 60) return tr('just now');
  if (seconds < 3600) return '${seconds ~/ 60}m';
  if (seconds < 86400) return '${seconds ~/ 3600}h';
  if (seconds < 7 * 86400) return '${seconds ~/ 86400}d';
  final months = [
    tr('Jan'), tr('Feb'), tr('Mar'), tr('Apr'), tr('May'), tr('Jun'),
    tr('Jul'), tr('Aug'), tr('Sep'), tr('Oct'), tr('Nov'), tr('Dec'),
  ];
  final utc = then.toUtc();
  return '${utc.day} ${months[utc.month - 1]}';
}

/// The emoji guests can react with. Must match the backend's
/// `ALLOWED_REACTIONS` and the website's `REACTIONS`.
const List<String> kReactions = ['👍', '❤️', '😂', '😮', '😢', '👏', '🎉', '🔥'];
