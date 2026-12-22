import 'package:flutter/material.dart';

import '../models/wedding_models.dart';
import '../theme/wedding_theme.dart';
import 'media_image.dart';
import 'animated_emoji.dart';
import '../l10n/i18n.dart';

/// The wedding page, in the pieces the website builds it from.
///
/// Each widget here is one section of `web/src/app/website/page.tsx`, in the
/// same order and with the same words: hero, action band, intro, itinerary,
/// gallery, family, location, footer. The sizes are the small end of that
/// page's `clamp()`s and its `@media (max-width: 560px)` rules — a phone is
/// the narrow end of the site's own layout, not a separate design.
///
/// Copy that is not the couple's own is quoted from `web/src/lib/i18n.ts` so
/// the two surfaces say the same thing word for word.

/// The gutter `clamp(22px, 5vw, 76px)` settles on at phone width.
const double kGutter = 22;

/// `.content-section` vertical padding under the 560px rule.
const double kSectionGap = 70;

/// `.hero-eyebrow` / `.eyebrow` — small tracked capitals, in a rose outline
/// pill when it leads the hero.
class Eyebrow extends StatelessWidget {
  const Eyebrow(
    this.text, {
    this.icon,
    this.pill = false,
    this.color,
    super.key,
  });

  final String text;
  final IconData? icon;
  final bool pill;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final label = Text(
      text.toUpperCase(),
      textAlign: pill ? TextAlign.center : null,
      style: WeddingType.eyebrow.copyWith(color: color ?? WeddingColors.rose),
    );
    if (!pill) {
      if (icon == null) return label;
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: color ?? WeddingColors.rose),
          const SizedBox(width: 9),
          Flexible(child: label),
        ],
      );
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 9),
      decoration: BoxDecoration(
        color: WeddingColors.white.withValues(alpha: 0.6),
        border: Border.all(color: WeddingColors.rose),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: WeddingColors.rose),
            const SizedBox(width: 9),
          ],
          // Wraps rather than overflowing a narrow phone at the larger size.
          Flexible(child: label),
        ],
      ),
    );
  }
}

/// `.section-heading`: an eyebrow over a large serif title.
class SectionHeading extends StatelessWidget {
  const SectionHeading({
    required this.eyebrow,
    required this.title,
    this.light = false,
    this.trailing,
    super.key,
  });

  final String eyebrow;
  final String title;

  /// `.light-heading` — the gallery sets its heading on a dark ground.
  final bool light;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Eyebrow(
          eyebrow,
          color: light ? WeddingColors.white.withValues(alpha: 0.72) : null,
        ),
        const SizedBox(height: 10),
        EmojiText(
          title,
          style: WeddingType.sectionHeading.copyWith(
            color: light ? WeddingColors.white : WeddingColors.ink,
          ),
        ),
        if (trailing != null) ...[const SizedBox(height: 14), trailing!],
        const SizedBox(height: 32),
      ],
    );
  }
}

/// `.hero-rule` and `.intro-heart`: a hairline, a heart, a hairline.
class HeartRule extends StatelessWidget {
  const HeartRule({this.width = 340, this.armWidth, super.key});

  final double width;

  /// `.intro-heart` uses two fixed 54px arms instead of filling the row.
  final double? armWidth;

  @override
  Widget build(BuildContext context) {
    Widget arm(bool leading) {
      final gradient = LinearGradient(
        colors: leading
            ? const [Color(0x00BFC4AE), WeddingColors.roseSoft]
            : const [WeddingColors.roseSoft, Color(0x00BFC4AE)],
      );
      final line = DecoratedBox(
        decoration: BoxDecoration(gradient: gradient),
        child: SizedBox(height: 1, width: armWidth),
      );
      return armWidth == null ? Expanded(child: line) : line;
    }

    return SizedBox(
      // With fixed arms the rule is as wide as its own parts; `width` sizes
      // only the variant whose arms stretch.
      width: armWidth == null ? width : null,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        mainAxisSize: armWidth == null ? MainAxisSize.max : MainAxisSize.min,
        children: [
          arm(true),
          const SizedBox(width: 14),
          const Icon(Icons.favorite, size: 15, color: WeddingColors.rose),
          const SizedBox(width: 14),
          arm(false),
        ],
      ),
    );
  }
}

/// `.hero-actions > *` — the pill the hero's three buttons share. Only the
/// first is filled; the rest are rose outlines on paper.
class HeroPillButton extends StatelessWidget {
  const HeroPillButton({
    required this.label,
    required this.icon,
    required this.onPressed,
    this.filled = false,
    super.key,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        boxShadow: filled
            ? const [
                BoxShadow(
                  color: Color(0x427C8069),
                  blurRadius: 24,
                  offset: Offset(0, 10),
                ),
              ]
            : null,
      ),
      child: Material(
        color: filled ? WeddingColors.rose : Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(999),
          side: const BorderSide(color: WeddingColors.rose),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onPressed,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 14),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  icon,
                  size: 18,
                  color: filled ? WeddingColors.white : WeddingColors.rose,
                ),
                const SizedBox(width: 10),
                Text(
                  label,
                  style: WeddingType.button.copyWith(
                    fontSize: 14,
                    letterSpacing: 0.28,
                    color: filled ? WeddingColors.white : WeddingColors.rose,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The invitation itself — `components/home/Hero.tsx`.
///
/// The couple's names on warm paper with two photographs pinned beside them
/// like keepsakes. The photograph is not a background any more: the old app
/// hero was a carousel with white type burned over it, which is precisely what
/// the website removed, and why the two stopped looking alike.
class WeddingHero extends StatelessWidget {
  const WeddingHero({
    required this.overview,
    required this.onBeginJourney,
    required this.onTransport,
    required this.onGift,
    this.audioPlayer,
    super.key,
  });

  final WeddingOverview overview;
  final VoidCallback onBeginJourney;
  final VoidCallback onTransport;
  final VoidCallback onGift;

  /// The music control. It has no counterpart on the website, so it sits
  /// quietly at the end of the meta row rather than over the photographs.
  final Widget? audioPlayer;

  // A getter, not a field, so the text follows a language switch.
  static String get _defaultTagline =>
      tr('A celebration of two families, one journey, and every guest joining us '
      'from near and far.');

  String get _bride =>
      overview.brideName.trim().isNotEmpty ? overview.brideName.trim() : tr('Aija');
  String get _groom =>
      overview.groomName.trim().isNotEmpty ? overview.groomName.trim() : tr('Abhi');

  String _initial(String name) {
    final trimmed = name.trim();
    return trimmed.isEmpty ? '' : trimmed[0].toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final eyebrow = overview.heroEyebrow.trim().isNotEmpty
        ? overview.heroEyebrow.trim()
        : tr('Passport Invitation');
    final tagline = overview.heroTagline.trim().isNotEmpty
        ? overview.heroTagline.trim()
        : _defaultTagline;
    final ctaLabel = overview.heroCtaLabel.trim().isNotEmpty
        ? overview.heroCtaLabel.trim()
        : tr('Begin the journey');
    final photo = overview.heroPhotoUrl.trim().isNotEmpty
        ? overview.heroPhotoUrl.trim()
        : 'assets/images/couple_login.jpg';
    final photo2 = overview.heroBackgroundUrl.trim().isNotEmpty
        ? overview.heroBackgroundUrl.trim()
        : photo;
    final date = overview.weddingDate.trim();
    final venue = overview.venueName.trim();

    // `.hero-title` at ≤560px: clamp(42px, 15vw, 62px).
    final titleSize = MediaQuery.sizeOf(context).width * 0.15;
    final heroTitle = WeddingType.heroTitle.copyWith(
      fontSize: titleSize.clamp(42, 62),
      letterSpacing: titleSize.clamp(42, 62) * -0.03,
    );

    return Padding(
      padding: const EdgeInsets.fromLTRB(kGutter, 26, kGutter, 46),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Eyebrow(eyebrow, icon: Icons.flight, pill: true),
          const SizedBox(height: 22),

          // `{bride} <em>&</em><br/>{groom}`, lowercased by the stylesheet.
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: '${_bride.toLowerCase()} '),
                TextSpan(
                  text: '&',
                  style: heroTitle.copyWith(
                    fontStyle: FontStyle.italic,
                    fontWeight: FontWeight.w400,
                    color: WeddingColors.rose,
                  ),
                ),
                TextSpan(text: '\n${_groom.toLowerCase()}'),
              ],
            ),
            textAlign: TextAlign.center,
            style: heroTitle,
          ),

          const SizedBox(height: 26),
          const HeartRule(),
          const SizedBox(height: 22),

          Text(
            tagline,
            textAlign: TextAlign.center,
            style: WeddingType.lede.copyWith(
              fontSize: 16,
              height: 1.62,
              color: WeddingColors.ink.withValues(alpha: 0.8),
            ),
          ),
          const SizedBox(height: 24),

          if (date.isNotEmpty || venue.isNotEmpty) ...[
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 14,
              runSpacing: 10,
              children: [
                if (date.isNotEmpty)
                  _metaItem(Icons.calendar_today_outlined, date),
                if (date.isNotEmpty && venue.isNotEmpty)
                  Container(
                    width: 1,
                    height: 18,
                    color: WeddingColors.roseSoft,
                  ),
                if (venue.isNotEmpty) _metaItem(Icons.place_outlined, venue),
                ?audioPlayer,
              ],
            ),
            const SizedBox(height: 30),
          ],

          Wrap(
            alignment: WrapAlignment.center,
            spacing: 12,
            runSpacing: 12,
            children: [
              HeroPillButton(
                label: ctaLabel,
                icon: Icons.flight,
                filled: true,
                onPressed: onBeginJourney,
              ),
              HeroPillButton(
                label: tr('Transport'),
                icon: Icons.directions_bus_outlined,
                onPressed: onTransport,
              ),
              HeroPillButton(
                label: tr('Send a gift'),
                icon: Icons.card_giftcard,
                onPressed: onGift,
              ),
            ],
          ),

          const SizedBox(height: 30),
          _Frames(
            photo: photo,
            photo2: photo2,
            couple: '$_bride & $_groom',
            stamp: '${_initial(_bride)} · ${_initial(_groom)}',
          ),
        ],
      ),
    );
  }

  Widget _metaItem(IconData icon, String text) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: WeddingColors.rose),
        const SizedBox(width: 9),
        Text(
          text,
          style: TextStyle(
            fontFamily: WeddingType.sans,
            fontSize: 15,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.54,
            color: WeddingColors.ink,
          ),
        ),
      ],
    );
  }
}

/// `.hero-frames`: two tilted photographs with the admission stamp between.
class _Frames extends StatelessWidget {
  const _Frames({
    required this.photo,
    required this.photo2,
    required this.couple,
    required this.stamp,
  });

  final String photo;
  final String photo2;
  final String couple;
  final String stamp;

  @override
  Widget build(BuildContext context) {
    // `.hero-frame { width: 62vw }` under the 560px rule.
    final frameWidth = MediaQuery.sizeOf(context).width * 0.62;

    // What one frame occupies: 10px of mount above a 3:4 photograph, then the
    // caption block. `min-height: 360px` is the floor the CSS sets, not a
    // ceiling — a frame this wide is taller than that, and clipping it would
    // cut the couple's names off the bottom of the print.
    final frameHeight = 10 + frameWidth * 4 / 3 + _captionHeight;

    return SizedBox(
      height: (frameHeight + frameWidth * 0.06).clamp(360.0, double.infinity),
      child: Stack(
        alignment: Alignment.center,
        clipBehavior: Clip.none,
        children: [
          // rotate(4deg) translate(22%, 6%)
          Transform.translate(
            offset: Offset(frameWidth * 0.22, frameWidth * 0.06),
            child: Transform.rotate(
              angle: 4 * 3.1415926535 / 180,
              child: _Frame(width: frameWidth, photo: photo2, couple: couple),
            ),
          ),
          // rotate(-5deg) translate(-22%, 0)
          Transform.translate(
            offset: Offset(-frameWidth * 0.22, 0),
            child: Transform.rotate(
              angle: -5 * 3.1415926535 / 180,
              child: _Frame(width: frameWidth, photo: photo, couple: couple),
            ),
          ),
          Positioned(
            top: 0,
            left: MediaQuery.sizeOf(context).width * 0.5 - kGutter - 74 * 1.68,
            child: _Stamp(text: stamp),
          ),
        ],
      ),
    );
  }
}

/// 14 above the names, the names, 3, the line under them, 18 below — the
/// figcaption's `padding: 14px 4px 18px` and its two lines.
const double _captionHeight = 14 + 22 + 3 + 11 + 18;

class _Frame extends StatelessWidget {
  const _Frame({
    required this.width,
    required this.photo,
    required this.couple,
  });

  final double width;
  final String photo;
  final String couple;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
      decoration: BoxDecoration(
        color: WeddingColors.white,
        borderRadius: BorderRadius.circular(3),
        boxShadow: const [
          BoxShadow(
            color: Color(0x2E555C4C),
            blurRadius: 50,
            offset: Offset(0, 24),
          ),
          BoxShadow(
            color: Color(0x1A555C4C),
            blurRadius: 6,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AspectRatio(
            aspectRatio: 3 / 4,
            child: MediaImage(source: photo, fit: BoxFit.cover),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 14, 4, 18),
            child: Column(
              children: [
                Text(
                  couple,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: WeddingType.serif,
                    fontStyle: FontStyle.italic,
                    fontSize: 18,
                    height: 22 / 18,
                    color: WeddingColors.ink,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  tr('OUR ADVENTURE BEGINS'),
                  maxLines: 1,
                  overflow: TextOverflow.clip,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: WeddingType.sans,
                    fontSize: 10,
                    height: 11 / 8.5,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 2.04,
                    color: WeddingColors.muted,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// `.hero-frames .passport-stamp` — 74px at phone width.
class _Stamp extends StatelessWidget {
  const _Stamp({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 74,
      height: 74,
      decoration: BoxDecoration(
        color: const Color(0xFFF5F3ED),
        shape: BoxShape.circle,
        border: Border.all(color: WeddingColors.roseSoft),
        boxShadow: const [
          BoxShadow(
            color: Color(0x24555C4C),
            blurRadius: 20,
            offset: Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            text,
            maxLines: 1,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontSize: 17,
              height: 1.1,
              letterSpacing: 1.7,
              color: WeddingColors.ink,
            ),
          ),
          Text(
            tr('ADMIT ONE'),
            maxLines: 1,
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 9,
              height: 1.2,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.5,
              color: WeddingColors.muted,
            ),
          ),
          const SizedBox(height: 1),
          const Icon(Icons.favorite, size: 11, color: WeddingColors.rose),
        ],
      ),
    );
  }
}

/// `.action-band` — what the site offers a guest, as one soft bar under the
/// invitation: watch, gift, share, and find the place.
class WeddingActionBand extends StatelessWidget {
  const WeddingActionBand({required this.cards, super.key});

  final List<WeddingActionCard> cards;

  @override
  Widget build(BuildContext context) {
    if (cards.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: kGutter),
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFFF3F1EB), Color(0xFFF5F3ED)],
          ),
          border: Border.all(color: const Color(0x1F7C8069)),
          borderRadius: BorderRadius.circular(18),
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          // One column under 560px. The cards' vertical rule is dropped in
          // that state rather than drawn down the right edge of a stack,
          // where it would read as a stray line rather than a divider.
          child: Column(children: cards),
        ),
      ),
    );
  }
}

class WeddingActionCard extends StatelessWidget {
  const WeddingActionCard({
    required this.icon,
    required this.title,
    required this.text,
    required this.action,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String title;
  final String text;
  final String action;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 26),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 22, color: WeddingColors.rose),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                        color: WeddingColors.ink,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      text,
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14.5,
                        height: 1.5,
                        color: WeddingColors.muted,
                      ),
                    ),
                    if (onTap != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        action.toUpperCase(),
                        style: TextStyle(
                          fontFamily: WeddingType.sans,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.54,
                          color: WeddingColors.rose,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.intro-band` — a note in the couple's voice, and, while the day is still
/// ahead, how long there is to wait.
class WeddingIntroBand extends StatelessWidget {
  const WeddingIntroBand({required this.weddingDate, super.key});

  final String weddingDate;

  /// Whole days from today until the wedding, or null once it has happened.
  /// Same rule as `IntroBand.tsx`: dates are compared by calendar day, so a
  /// wedding later today still reads as a day away rather than as past.
  int? get _daysUntil {
    final raw = weddingDate.trim();
    if (raw.isEmpty) return null;
    final target = DateTime.tryParse(raw);
    if (target == null) return null;
    final today = DateTime.now();
    final left = DateTime.utc(
      target.year,
      target.month,
      target.day,
    ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
    return left > 0 ? left : null;
  }

  @override
  Widget build(BuildContext context) {
    final days = _daysUntil;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: kGutter, vertical: 62),
      child: Column(
        children: [
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: tr('“The best journeys\n')),
                TextSpan(text: tr('lead to forever” ')),
                WidgetSpan(
                  alignment: PlaceholderAlignment.middle,
                  child: Icon(
                    Icons.favorite,
                    size: 13,
                    color: WeddingColors.rose,
                  ),
                ),
              ],
            ),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontStyle: FontStyle.italic,
              fontSize: 17,
              height: 1.35,
              color: WeddingColors.rose,
            ),
          ),
          const SizedBox(height: 26),
          Text(
            tr('Your digital passport to the ceremony, celebration, stream, and '
            'shared memories.'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontSize: 19,
              height: 1.5,
              color: WeddingColors.ink,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            tr('Thank you for being part of our story!'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontStyle: FontStyle.italic,
              fontSize: 17,
              color: WeddingColors.rose,
            ),
          ),
          const SizedBox(height: 16),
          const HeartRule(width: 140, armWidth: 54),
          if (days != null) ...[
            const SizedBox(height: 26),
            _Countdown(days: days),
          ],
        ],
      ),
    );
  }
}

/// `.countdown` — the days remaining, ringed like a wax seal.
class _Countdown extends StatelessWidget {
  const _Countdown({required this.days});

  final int days;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 148,
      height: 148,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: WeddingColors.roseSoft),
        gradient: const RadialGradient(
          center: Alignment(0, -0.2),
          colors: [WeddingColors.white, Color(0xFFF7F5EF)],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x1F7C8069),
            blurRadius: 26,
            offset: Offset(0, 10),
          ),
        ],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            'COUNTDOWN',
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.87,
              color: WeddingColors.muted,
            ),
          ),
          Text(
            '$days',
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontSize: 46,
              fontWeight: FontWeight.w500,
              height: 1,
              color: WeddingColors.rose,
            ),
          ),
          Text(
            days == 1 ? tr('DAY TO GO') : tr('DAYS TO GO'),
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.87,
              color: WeddingColors.muted,
            ),
          ),
        ],
      ),
    );
  }
}

/// `.timeline` — the wedding's events, one hairline-separated row each.
///
/// At ≤560px the row is `grid-template-columns: 70px 1fr`: the rose serif
/// clock down the left, everything else beside it, and the venue moved under
/// the description rather than out to the right.
class WeddingItinerary extends StatelessWidget {
  const WeddingItinerary({
    required this.events,
    this.onWatch,
    this.onAddToCalendar,
    super.key,
  });

  final List<WeddingEvent> events;
  final void Function(WeddingEvent event)? onWatch;

  /// The app's own affordance, which the website has no counterpart for. It is
  /// set in `.action-link`'s idiom — a small tracked-out rose label — rather
  /// than as a second button shape nothing else on the page uses.
  final void Function(WeddingEvent event)? onAddToCalendar;

  @override
  Widget build(BuildContext context) {
    if (events.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: kGutter,
        vertical: kSectionGap,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeading(
            eyebrow: tr('Travel schedule'),
            title: tr('Wedding itinerary'),
          ),
          const Divider(height: 1),
          for (final event in events)
            _EventRow(
              event: event,
              onWatch: onWatch,
              onAddToCalendar: onAddToCalendar,
            ),
        ],
      ),
    );
  }
}

class _EventRow extends StatelessWidget {
  const _EventRow({required this.event, this.onWatch, this.onAddToCalendar});

  final WeddingEvent event;
  final void Function(WeddingEvent event)? onWatch;
  final void Function(WeddingEvent event)? onAddToCalendar;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(18),
      decoration: const BoxDecoration(
        color: WeddingColors.white,
        borderRadius: BorderRadius.all(Radius.circular(20)),
        border: Border.fromBorderSide(BorderSide(color: WeddingColors.line)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 70,
            child: Text(
              event.time,
              style: WeddingType.eventTime.copyWith(fontSize: 20),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (event.date.trim().isNotEmpty)
                  Text(event.date.toUpperCase(), style: WeddingType.label),
                const SizedBox(height: 5),
                Text(
                  event.title,
                  style: WeddingType.cardTitle.copyWith(fontSize: 25),
                ),
                if (event.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    event.description,
                    style: WeddingType.body.copyWith(height: 1.55),
                  ),
                ],
                if (event.venue.trim().isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      const Icon(
                        Icons.place_outlined,
                        size: 17,
                        color: WeddingColors.ink,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          event.venue,
                          style: TextStyle(
                            fontFamily: WeddingType.sans,
                            fontSize: 14.5,
                            fontWeight: FontWeight.w600,
                            color: WeddingColors.ink,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                // `EventWatch`: only rendered when there is something to watch.
                if (onWatch != null &&
                    (event.hasStream || event.hasRecording)) ...[
                  const SizedBox(height: 12),
                  HeroPillButton(
                    label: event.hasStream ? tr('Watch live') : tr('Watch recording'),
                    icon: event.hasStream
                        ? Icons.sensors
                        : Icons.play_circle_outline,
                    filled: event.hasStream,
                    onPressed: () => onWatch!(event),
                  ),
                ],
                if (onAddToCalendar != null) ...[
                  const SizedBox(height: 12),
                  GestureDetector(
                    onTap: () => onAddToCalendar!(event),
                    child: Container(
                      padding: const EdgeInsets.only(bottom: 6),
                      decoration: const BoxDecoration(
                        border: Border(
                          bottom: BorderSide(color: WeddingColors.rose),
                        ),
                      ),
                      child: Text(
                        tr('ADD TO CALENDAR'),
                        style: TextStyle(
                          fontFamily: WeddingType.sans,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.68,
                          color: WeddingColors.ink,
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// `.gallery-section` — the one section set on a dark ground (`#6B4A50`),
/// with the first item featured.
class WeddingGallerySection extends StatelessWidget {
  const WeddingGallerySection({
    required this.items,
    required this.onOpen,
    required this.onBrowseByEvent,
    super.key,
  });

  final List<GalleryItem> items;
  final void Function(int index) onOpen;
  final VoidCallback onBrowseByEvent;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      color: WeddingColors.gallery,
      padding: const EdgeInsets.symmetric(
        horizontal: kGutter,
        vertical: kSectionGap,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeading(
            eyebrow: tr('Stamped memories'),
            title: tr('Gallery'),
            light: true,
            trailing: GestureDetector(
              onTap: onBrowseByEvent,
              child: Text(
                tr('Browse by event →'),
                style: TextStyle(
                  fontFamily: WeddingType.sans,
                  fontSize: 14.5,
                  fontWeight: FontWeight.w600,
                  color: WeddingColors.white,
                ),
              ),
            ),
          ),
          for (var index = 0; index < items.length; index++) ...[
            if (index > 0) const SizedBox(height: 14),
            // `grid-auto-rows: 320px` in the single-column state.
            SizedBox(
              height: 320,
              child: _GalleryTile(
                item: items[index],
                onTap: () => onOpen(index),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _GalleryTile extends StatelessWidget {
  const _GalleryTile({required this.item, required this.onTap});

  final GalleryItem item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Stack(
        fit: StackFit.expand,
        children: [
          MediaImage(source: item.imageAsset, fit: BoxFit.cover),
          // `.gallery-item:after` — a scrim over the bottom 55%.
          const Positioned(
            left: 0,
            right: 0,
            top: null,
            bottom: 0,
            height: 176,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x000F1619), Color(0xCC0F1619)],
                ),
              ),
            ),
          ),
          if (item.isVideo)
            const Center(
              child: CircleAvatar(
                radius: 30,
                backgroundColor: Color(0x73000000),
                child: Icon(
                  Icons.play_arrow,
                  color: WeddingColors.white,
                  size: 32,
                ),
              ),
            ),
          Positioned(
            left: 22,
            right: 22,
            bottom: 18,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (item.title.trim().isNotEmpty)
                  Text(
                    item.title,
                    style: WeddingType.cardTitle.copyWith(
                      fontSize: 28,
                      color: WeddingColors.white,
                    ),
                  ),
                if (item.caption.trim().isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      item.caption,
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14.5,
                        color: WeddingColors.white.withValues(alpha: 0.72),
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
}

/// Which group a family member belongs to.
///
/// The same rule as `web/src/lib/family.ts`'s `classifyFamilySide`, including
/// its tolerance of older and hand-typed labels: the admin panel is shared, so
/// a side that reads one way on the website must not read another here.
enum FamilySideGroup { couple, pet, groom, bride, other }

FamilySideGroup classifyFamilySide(
  String side,
  String groomName,
  String brideName,
) {
  final value = side.toLowerCase();
  final groom = groomName.trim().toLowerCase();
  final bride = brideName.trim().toLowerCase();

  if (value.contains('couple')) return FamilySideGroup.couple;
  if (value.contains('pet')) return FamilySideGroup.pet;
  if (value.contains('groom') || (groom.isNotEmpty && value.contains(groom))) {
    return FamilySideGroup.groom;
  }
  if (value.contains('bride') || (bride.isNotEmpty && value.contains(bride))) {
    return FamilySideGroup.bride;
  }
  return FamilySideGroup.other;
}

/// `.content-section#family` — the couple, their pets, and each side of the
/// family, in that order.
class WeddingFamilySection extends StatelessWidget {
  const WeddingFamilySection({
    required this.members,
    required this.overview,
    super.key,
  });

  final List<FamilyMember> members;
  final WeddingOverview overview;

  @override
  Widget build(BuildContext context) {
    if (members.isEmpty) return const SizedBox.shrink();

    final groom = overview.groomName.trim();
    final bride = overview.brideName.trim();
    final buckets = <FamilySideGroup, List<FamilyMember>>{
      for (final group in FamilySideGroup.values) group: <FamilyMember>[],
    };
    for (final member in members) {
      buckets[classifyFamilySide(member.side, groom, bride)]!.add(member);
    }

    final groups = <({FamilySideGroup key, String eyebrow, String title})>[
      (
        key: FamilySideGroup.couple,
        eyebrow: tr('Where it begins'),
        title: tr('The Couple'),
      ),
      (
        key: FamilySideGroup.pet,
        eyebrow: tr('The best company'),
        title: tr('Our Pets'),
      ),
      (
        key: FamilySideGroup.groom,
        eyebrow: tr("Groom's side"),
        title: groom.isNotEmpty ? trArgs('{0} Family', [groom]) : tr("Groom's Family"),
      ),
      (
        key: FamilySideGroup.bride,
        eyebrow: tr("Bride's side"),
        title: bride.isNotEmpty ? trArgs('{0} Family', [bride]) : tr("Bride's Family"),
      ),
      (
        key: FamilySideGroup.other,
        eyebrow: tr('With love'),
        title: tr('Family & friends'),
      ),
    ];

    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: kGutter,
        vertical: kSectionGap,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeading(eyebrow: tr('Our people'), title: tr('Couple & family')),
          for (final group in groups)
            if (buckets[group.key]!.isNotEmpty) ...[
              Eyebrow(group.eyebrow),
              const SizedBox(height: 8),
              Text(
                group.title,
                style: WeddingType.cardTitle.copyWith(fontSize: 28),
              ),
              const SizedBox(height: 18),
              for (final member in buckets[group.key]!) ...[
                _FamilyCard(member: member),
                const SizedBox(height: 16),
              ],
              const SizedBox(height: 26),
            ],
        ],
      ),
    );
  }
}

/// `.family-card` — one photograph on warm paper, with the relation above the
/// name. The image is 340px tall in the single-column state.
class _FamilyCard extends StatelessWidget {
  const _FamilyCard({required this.member});

  final FamilyMember member;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: WeddingColors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: WeddingColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 340,
            width: double.infinity,
            child: MediaImage(source: member.imageAsset, fit: BoxFit.cover),
          ),
          const SizedBox(height: 18),
          if (member.relation.trim().isNotEmpty)
            Text(
              member.relation.toUpperCase(),
              style: TextStyle(
                fontFamily: WeddingType.sans,
                fontSize: 12,
                fontWeight: FontWeight.w700,
                letterSpacing: 2,
                color: WeddingColors.rose,
              ),
            ),
          const SizedBox(height: 7),
          Text(
            member.name,
            style: WeddingType.cardTitle.copyWith(fontSize: 28),
          ),
          if (member.side.trim().isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(member.side, style: WeddingType.body),
            ),
        ],
      ),
    );
  }
}

/// `.location-strip` — the venue, on a full-bleed rose band.
class WeddingLocationStrip extends StatelessWidget {
  const WeddingLocationStrip({
    required this.overview,
    required this.onDirections,
    super.key,
  });

  final WeddingOverview overview;
  final VoidCallback onDirections;

  @override
  Widget build(BuildContext context) {
    if (overview.venueName.trim().isEmpty &&
        overview.venueAddress.trim().isEmpty) {
      return const SizedBox.shrink();
    }
    return Container(
      width: double.infinity,
      color: WeddingColors.rose,
      padding: const EdgeInsets.symmetric(
        horizontal: kGutter,
        vertical: kSectionGap,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.place_outlined,
            size: 32,
            color: WeddingColors.white,
          ),
          const SizedBox(height: 10),
          Eyebrow(
            tr('The destination'),
            color: WeddingColors.white.withValues(alpha: 0.72),
          ),
          const SizedBox(height: 8),
          Text(
            overview.venueName,
            style: WeddingType.cardTitle.copyWith(
              fontSize: 34,
              color: WeddingColors.white,
            ),
          ),
          if (overview.venueAddress.trim().isNotEmpty)
            Text(
              overview.venueAddress,
              style: TextStyle(
                fontFamily: WeddingType.sans,
                fontSize: 14,
                height: 1.6,
                color: WeddingColors.white,
              ),
            ),
          const SizedBox(height: 26),
          if (overview.mapUrl.trim().isNotEmpty)
            GestureDetector(
              onTap: onDirections,
              child: Container(
                padding: const EdgeInsets.only(bottom: 7),
                decoration: const BoxDecoration(
                  border: Border(
                    bottom: BorderSide(color: WeddingColors.white),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      tr('Open directions'),
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: WeddingColors.white,
                      ),
                    ),
                    SizedBox(width: 9),
                    Icon(
                      Icons.open_in_new,
                      size: 18,
                      color: WeddingColors.white,
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// `footer` — the page's last word, on `#2A2422`.
class WeddingFooter extends StatelessWidget {
  const WeddingFooter({required this.overview, this.onLegal, super.key});

  final WeddingOverview overview;
  final void Function(String page)? onLegal;

  @override
  Widget build(BuildContext context) {
    final initials = [overview.brideName, overview.groomName]
        .map((name) => name.trim().isEmpty ? '' : name.trim()[0].toUpperCase())
        .where((initial) => initial.isNotEmpty)
        .join(' & ');

    return Container(
      width: double.infinity,
      color: WeddingColors.footer,
      padding: const EdgeInsets.symmetric(horizontal: kGutter, vertical: 50),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.flight, size: 20, color: WeddingColors.rose),
              const SizedBox(width: 10),
              Text(
                initials.isNotEmpty ? initials : tr('A & A'),
                style: TextStyle(
                  fontFamily: WeddingType.serif,
                  fontSize: 21,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 2.1,
                  color: WeddingColors.white,
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Text(
            tr('Made for the couple and everyone travelling to the wedding venue, '
            'and for those joining virtually.'),
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 14.5,
              height: 1.6,
              color: WeddingColors.white.withValues(alpha: 0.62),
            ),
          ),
          const SizedBox(height: 22),
          if (onLegal != null) ...[
            _FooterLink(
              label: tr('Privacy Policy'),
              onTap: () => onLegal!('privacy'),
            ),
            const SizedBox(height: 10),
            _FooterLink(
              label: tr('Terms and Conditions'),
              onTap: () => onLegal!('terms'),
            ),
            const SizedBox(height: 10),
            _FooterLink(
              label: tr('Community Guidelines and Acceptable Use Policy'),
              onTap: () => onLegal!('guidelines'),
            ),
            const SizedBox(height: 22),
          ],
          if (overview.weddingDate.trim().isNotEmpty)
            Row(
              children: [
                const Icon(
                  Icons.calendar_today_outlined,
                  size: 16,
                  color: WeddingColors.rose,
                ),
                const SizedBox(width: 10),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tr('WEDDING DAY'),
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.4,
                        color: WeddingColors.white,
                      ),
                    ),
                    Text(
                      overview.weddingDate,
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14.5,
                        color: WeddingColors.white.withValues(alpha: 0.82),
                      ),
                    ),
                  ],
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _FooterLink extends StatelessWidget {
  const _FooterLink({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Text(
        label,
        style: TextStyle(
          fontFamily: WeddingType.sans,
          fontSize: 13.5,
          color: WeddingColors.white.withValues(alpha: 0.82),
        ),
      ),
    );
  }
}
