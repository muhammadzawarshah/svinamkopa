import 'package:flutter/material.dart';

import '../../config/app_config.dart';
import '../../services/platform_api.dart';
import '../../theme/studio_theme.dart';
import '../animated_emoji.dart';
import '../../l10n/i18n.dart';

/// Where the storefront's photographs come from.
///
/// Each slot has a file bundled with the app under the same name the website
/// serves from `public/marketing`, and the platform owner can replace any of
/// them from their console. A replacement wins; anything they have not
/// replaced — and anything that fails to load over the network — falls back to
/// the bundled copy, so the shop window is never missing a picture.
class MarketingPhotos {
  const MarketingPhotos(this.overrides);

  const MarketingPhotos.bundled() : overrides = const {};

  final Map<String, String> overrides;

  /// The override URL for [key], or null to use the bundled file.
  String? remote(String key) {
    final path = overrides[key];
    if (path == null || path.trim().isEmpty) return null;
    return AppConfig.resolveMedia(path);
  }

  /// Keys the website re-shot for the Western Sage redesign
  /// (`web/public/marketing/western-sage`, `landing/hero-sage-hd.webp`).
  static const _sage = {
    'hero',
    'detail',
    'venue',
    'ribbon-1',
    'ribbon-2',
    'ribbon-3',
    'ribbon-4',
    'ribbon-5',
  };

  static String asset(String key) =>
      'assets/marketing/$key.${_sage.contains(key) ? 'webp' : 'jpg'}';
}

/// One storefront photograph, filling its box.
class StudioPhoto extends StatelessWidget {
  const StudioPhoto({
    super.key,
    required this.photos,
    required this.slot,
    this.fit = BoxFit.cover,
    this.alignment = Alignment.center,
  });

  final MarketingPhotos photos;
  final String slot;
  final BoxFit fit;
  final Alignment alignment;

  @override
  Widget build(BuildContext context) {
    final bundled = Image.asset(
      MarketingPhotos.asset(slot),
      fit: fit,
      alignment: alignment,
    );
    final url = photos.remote(slot);
    if (url == null) return bundled;
    return Image.network(
      url,
      fit: fit,
      alignment: alignment,
      // A replaced image that will not load must not leave a hole in the page.
      errorBuilder: (_, _, _) => bundled,
      frameBuilder: (_, child, frame, wasSynchronous) {
        if (wasSynchronous || frame != null) return child;
        return bundled;
      },
    );
  }
}

/// The platform's logo, which every brand lockup is built around: the
/// Svinamkopa circular emblem, the same file the website serves from
/// `web/public/brand/svinamkopa-logo.jpeg`.
class StudioSeal extends StatelessWidget {
  const StudioSeal({super.key, this.size = 44});

  /// The mark's height; its width follows from [aspect].
  final double size;

  /// The Svinamkopa circular emblem.
  static const asset = 'assets/images/svinamkopa_logo.jpeg';

  /// Width over height of [asset].
  static const aspect = 1.0;

  @override
  Widget build(BuildContext context) {
    return ClipOval(
      child: Image.asset(
        asset,
        height: size,
        width: size * aspect,
        fit: BoxFit.cover,
        filterQuality: FilterQuality.medium,
      ),
    );
  }
}

/// The brand lockup: seal, product name, tagline.
class StudioBrand extends StatelessWidget {
  const StudioBrand({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        StudioSeal(size: compact ? 36 : 44),
        const SizedBox(width: 11),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Svinamkopa',
              style: TextStyle(
                fontFamily: StudioTheme.display,
                fontSize: compact ? 18 : 20,
                fontWeight: FontWeight.w700,
                color: StudioColors.ink,
                height: 1.15,
              ),
            ),
            Text(
              tr('Your Moments, Forever'),
              style: TextStyle(
                fontSize: 12,
                color: StudioColors.muted,
                letterSpacing: 0.4,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// A display heading whose closing phrase is set in the rose italic — the
/// shape every heading on the marketing page takes.
class StudioHeading extends StatelessWidget {
  const StudioHeading(
    this.lead, {
    super.key,
    this.accent,
    this.size = 32,
    this.align = TextAlign.left,
    this.color,
  });

  final String lead;
  final String? accent;
  final double size;
  final TextAlign align;

  /// Overrides the ink, for the one heading that sits on a photograph.
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final base = StudioTheme.heading(size);
    return Text.rich(
      TextSpan(
        style: color == null ? base : base.copyWith(color: color),
        children: [
          TextSpan(text: lead),
          if (accent != null)
            TextSpan(
              text: accent,
              style: StudioTheme.headingAccent(size).copyWith(
                // On the closing photograph the whole heading is white; the
                // accent keeps its italic, but rose would disappear there.
                color: color ?? StudioColors.rose,
              ),
            ),
        ],
      ),
      textAlign: align,
    );
  }
}

/// The pill button every action on the marketing page is painted in.
class StudioButton extends StatelessWidget {
  const StudioButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.ghost = false,
    this.busy = false,
    this.expand = false,
    this.onPhoto = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;

  /// The white-on-rose outline variant (`.lp-btn-ghost`).
  final bool ghost;
  final bool busy;
  final bool expand;

  /// A ghost button standing on the closing photograph, where the page ground
  /// is dark and a white fill would be too loud.
  final bool onPhoto;

  @override
  Widget build(BuildContext context) {
    final disabled = onPressed == null || busy;
    final background = ghost
        ? (onPhoto ? Colors.white.withValues(alpha: 0.14) : StudioColors.paper)
        : StudioColors.rose;
    final foreground = ghost
        ? (onPhoto ? Colors.white : StudioColors.rose)
        : Colors.white;
    final border = ghost
        ? (onPhoto
              ? Colors.white.withValues(alpha: 0.7)
              : StudioColors.roseSoft)
        : StudioColors.rose;

    final child = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (busy)
          SizedBox(
            width: 16,
            height: 16,
            child: CircularProgressIndicator(strokeWidth: 2, color: foreground),
          )
        else if (icon != null)
          Icon(icon, size: 17, color: foreground),
        if (busy || icon != null) const SizedBox(width: 9),
        Flexible(
          child: Text(
            label,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w700,
              color: foreground,
            ),
          ),
        ),
      ],
    );

    return Opacity(
      opacity: disabled ? 0.55 : 1,
      child: Material(
        color: background,
        shape: StadiumBorder(side: BorderSide(color: border)),
        elevation: 0,
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: disabled ? null : onPressed,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// A section's rose eyebrow.
class StudioEyebrow extends StatelessWidget {
  const StudioEyebrow(this.text, {super.key, this.align = TextAlign.left});

  final String text;
  final TextAlign align;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: StudioTheme.eyebrow,
      textAlign: align,
    );
  }
}

/// The centred heading with a short rose rule under it (`.lp-rule-title`).
class StudioRuleTitle extends StatelessWidget {
  const StudioRuleTitle(this.title, {super.key, this.subtitle});

  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        StudioHeading(title, size: 30, align: TextAlign.center),
        const SizedBox(height: 14),
        Container(
          width: 54,
          height: 2,
          decoration: BoxDecoration(
            color: StudioColors.rose,
            borderRadius: BorderRadius.circular(2),
          ),
        ),
        if (subtitle != null) ...[
          const SizedBox(height: 14),
          EmojiText(
            subtitle!,
            textAlign: TextAlign.center,
            style: StudioTheme.lede,
          ),
        ],
      ],
    );
  }
}

/// The monthly / yearly / one-off switch.
class StudioCycleToggle extends StatelessWidget {
  const StudioCycleToggle({
    super.key,
    required this.cycle,
    required this.onChanged,
  });

  final String cycle;
  final ValueChanged<String> onChanged;

  /// A getter, not a field, so the labels follow a language switch.
  static List<(String, String, String)> get cycles => [
    ('monthly', tr('Monthly'), tr('/month')),
    ('yearly', tr('Yearly'), tr('/year')),
    ('lifetime', tr('One-off'), tr('once')),
  ];

  /// The suffix printed beside a price on [key]'s cycle.
  static String suffixFor(String key) =>
      cycles.firstWhere((row) => row.$1 == key, orElse: () => cycles[1]).$3;

  static String labelFor(String key) =>
      cycles.firstWhere((row) => row.$1 == key, orElse: () => cycles[1]).$2;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: StudioColors.blush,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: StudioColors.line),
      ),
      child: Wrap(
        alignment: WrapAlignment.center,
        runSpacing: 4,
        children: cycles.map((option) {
          final selected = option.$1 == cycle;
          return Material(
            color: selected ? StudioColors.paper : Colors.transparent,
            shape: const StadiumBorder(),
            elevation: 0,
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: () => onChanged(option.$1),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 9,
                ),
                child: Text(
                  option.$2,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: selected ? StudioColors.rose : StudioColors.ink2,
                  ),
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}

/// One package, priced on the chosen cycle.
///
/// Same card as the website's, top to bottom: the "Most chosen" pill on the
/// featured plan, the price with its cycle suffix, the saving line, the
/// highlights, and one action.
class StudioPlanCard extends StatelessWidget {
  const StudioPlanCard({
    super.key,
    required this.plan,
    required this.cycle,
    required this.onChoose,
    this.ctaLabel = 'Choose this package',
    this.owned = false,
    this.busy = false,
  });

  final Plan plan;
  final String cycle;
  final VoidCallback onChoose;
  final String ctaLabel;

  /// The package this account already has, so its card says so rather than
  /// selling the same thing twice.
  final bool owned;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final price = plan.priceFor(cycle);
    final available = price > 0;
    final saving = cycle == 'yearly' ? plan.yearlySaving : null;

    return Container(
      padding: const EdgeInsets.fromLTRB(22, 24, 22, 22),
      decoration: BoxDecoration(
        color: StudioColors.paper,
        borderRadius: BorderRadius.circular(StudioTheme.radius),
        border: Border.all(
          color: plan.featured ? StudioColors.roseSoft : StudioColors.line,
          width: plan.featured ? 1.6 : 1,
        ),
        boxShadow: plan.featured
            ? StudioTheme.shadowMedium
            : StudioTheme.shadowSmall,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (plan.featured) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
              decoration: BoxDecoration(
                color: StudioColors.rose,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                tr('Most chosen'),
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.6,
                  color: Colors.white,
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],
          Text(
            plan.name,
            style: TextStyle(
              fontFamily: StudioTheme.display,
              fontSize: 23,
              fontWeight: FontWeight.w700,
              color: StudioColors.ink,
            ),
          ),
          if (plan.tagline.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(plan.tagline, style: StudioTheme.small),
          ],
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                // A zero means the package is not sold on this cycle — "€0"
                // would read as free rather than as unavailable.
                available ? formatMoney(price, plan.currency) : '—',
                style: TextStyle(
                  fontFamily: StudioTheme.display,
                  fontSize: 36,
                  fontWeight: FontWeight.w700,
                  color: StudioColors.ink,
                ),
              ),
              if (available) ...[
                const SizedBox(width: 6),
                Text(
                  StudioCycleToggle.suffixFor(cycle),
                  style: const TextStyle(
                    fontSize: 14,
                    color: StudioColors.muted,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 4),
          Text(
            available
                ? (saving ?? ' ')
                : trArgs('Not available as a {0} plan', [StudioCycleToggle.labelFor(cycle).toLowerCase()]),
            style: TextStyle(
              fontSize: 14,
              color: saving != null ? StudioColors.green : StudioColors.muted,
              fontWeight: saving != null ? FontWeight.w700 : FontWeight.w400,
            ),
          ),
          const SizedBox(height: 16),
          ...[
            tr('Unlimited events'),
            plan.storageLabel,
            tr('2 days free'),
            ...plan.highlights,
          ].map(
            (highlight) => Padding(
              padding: const EdgeInsets.only(bottom: 9),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icon(
                      Icons.check_rounded,
                      size: 17,
                      color: StudioColors.rose,
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(child: Text(highlight, style: StudioTheme.body)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          StudioButton(
            label: owned
                ? tr('Your current package')
                : available
                ? tr(ctaLabel)
                : tr('Not available'),
            ghost: !plan.featured,
            expand: true,
            busy: busy,
            onPressed: available && !owned ? onChoose : null,
          ),
        ],
      ),
    );
  }
}

/// A short error line in the product's red, used wherever a form or a fetch
/// has something the customer needs to read.
class StudioError extends StatelessWidget {
  const StudioError(this.message, {super.key, this.center = false});

  final String message;
  final bool center;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      decoration: BoxDecoration(
        color: StudioColors.red.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(StudioTheme.radiusSmall),
        border: Border.all(color: StudioColors.red.withValues(alpha: 0.3)),
      ),
      child: Text(
        message,
        textAlign: center ? TextAlign.center : TextAlign.start,
        style: const TextStyle(
          fontSize: 15,
          height: 1.5,
          color: StudioColors.red,
        ),
      ),
    );
  }
}

/// The page gutter every studio screen shares — one value, so nothing drifts
/// a few pixels off the column the rest of the page is set in.
const EdgeInsets studioGutter = EdgeInsets.symmetric(horizontal: 22);
