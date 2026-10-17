import 'package:flutter/material.dart';

/// Animated emoji from Google's Noto Animated Emoji set (CC BY 4.0,
/// https://googlefonts.github.io/noto-emoji-animation/), bundled as small
/// looping WebP files under `assets/emoji/`. Flutter plays animated WebP on
/// its own, so no extra package is needed.
///
/// Any emoji without a bundled animation falls back to the plain character,
/// so a string can never lose an emoji because of this.
class AnimatedEmoji extends StatelessWidget {
  const AnimatedEmoji(this.emoji, {super.key, this.size = 24});

  final String emoji;
  final double size;

  /// Emoji character -> bundled file name (its Unicode code points).
  static const Map<String, String> files = {
    '💕': '1f495',
    '✈️': '2708_fe0f',
    '💍': '1f48d',
    '📸': '1f4f8',
    '🥂': '1f942',
    '🎉': '1f389',
    '💌': '1f48c',
    '✨': '2728',
    '👇': '1f447',
    '🎁': '1f381',
    '🥹': '1f979',
    '💖': '1f496',
    '💬': '1f4ac',
    '👋': '1f44b',
    '💞': '1f49e',
    '💝': '1f49d',
    '🎬': '1f3ac',
    '✅': '2705',
    '⏰': '23f0',
    '🌍': '1f30e',
    '🚨': '1f6a8',
    '🥰': '1f970',
    '💐': '1f490',
    '🍾': '1f37e',
    '❤️': '2764_fe0f',
    // memories-feed reactions
    '👍': '1f44d',
    '😂': '1f602',
    '😮': '1f62e',
    '😢': '1f622',
    '👏': '1f44f',
    '🔥': '1f525',
  };

  static bool has(String emoji) => files.containsKey(emoji);

  @override
  Widget build(BuildContext context) {
    final file = files[emoji];
    if (file == null) {
      return Text(emoji, style: TextStyle(fontSize: size * 0.86, height: 1));
    }
    return Image.asset(
      'assets/emoji/$file.webp',
      width: size,
      height: size,
      filterQuality: FilterQuality.medium,
      gaplessPlayback: true,
      excludeFromSemantics: true,
      errorBuilder: (_, _, _) =>
          Text(emoji, style: TextStyle(fontSize: size * 0.86, height: 1)),
    );
  }
}

/// A [Text] whose emoji play as [AnimatedEmoji], sized to the text.
///
/// Drop-in for `Text(value, style: …)`: plain text is laid out exactly as
/// before, and each known emoji becomes an inline animated image.
class EmojiText extends StatelessWidget {
  const EmojiText(
    this.data, {
    super.key,
    this.style,
    this.textAlign,
    this.maxLines,
    this.overflow,
    this.emojiScale = 1.25,
  });

  final String data;
  final TextStyle? style;
  final TextAlign? textAlign;
  final int? maxLines;
  final TextOverflow? overflow;

  /// Emoji size relative to the font size.
  final double emojiScale;

  /// Longest keys first, so "✈️" (two code units plus a selector) wins over
  /// any shorter key that might be a prefix of it.
  static final RegExp _pattern = RegExp(
    (AnimatedEmoji.files.keys.toList()
          ..sort((a, b) => b.length.compareTo(a.length)))
        .map(RegExp.escape)
        .join('|'),
  );

  /// The same text as inline spans, for use inside a [Text.rich].
  static List<InlineSpan> spans(
    String data,
    double fontSize, {
    double scale = 1.25,
  }) {
    final out = <InlineSpan>[];
    var last = 0;
    for (final match in _pattern.allMatches(data)) {
      if (match.start > last) {
        out.add(TextSpan(text: data.substring(last, match.start)));
      }
      out.add(
        WidgetSpan(
          alignment: PlaceholderAlignment.middle,
          child: AnimatedEmoji(match.group(0)!, size: fontSize * scale),
        ),
      );
      last = match.end;
    }
    if (last < data.length) out.add(TextSpan(text: data.substring(last)));
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final effective = DefaultTextStyle.of(context).style.merge(style);
    final fontSize = effective.fontSize ?? 14;
    if (!_pattern.hasMatch(data)) {
      return Text(
        data,
        style: style,
        textAlign: textAlign,
        maxLines: maxLines,
        overflow: overflow,
      );
    }
    return Text.rich(
      TextSpan(children: spans(data, fontSize, scale: emojiScale)),
      style: style,
      textAlign: textAlign,
      maxLines: maxLines,
      overflow: overflow,
    );
  }
}
