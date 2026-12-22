import 'package:flutter/material.dart';
import '../../services/platform_api.dart';
import '../animated_emoji.dart';
import '../../l10n/i18n.dart';

/// The account home uses the same visual language as onboarding and auth.
class HomeColors {
  const HomeColors._();
  static const rose = Color(0xFF7C8069);
  static const roseDeep = Color(0xFF60664F);
  static const roseSoft = Color(0xFFBFC4AE);
  static const blush = Color(0xFFF3F1EB);
  static const paper = Colors.white;
  static const surface2 = Color(0xFFFCFAF6);
  static const ink = Color(0xFF555C4C);
  static const ink2 = Color(0xFF606853);
  static const muted = Color(0xFF5C5F55);
  static const line = Color(0xFFE5E1D8);
  static const lineSoft = Color(0xFFEFECE4);
  static const green = Color(0xFF4E8A6B);
  static const red = Color(0xFFB84A44);
  static const amber = Color(0xFF956721);
  static const wine = Color(0xFF3E4832);
}

class HomeTheme {
  const HomeTheme._();
  static const display = 'Cormorant Garamond';
  static const radius = 20.0;
  static const radiusSmall = 14.0;
  static const body = TextStyle(
    fontFamily: 'Karla',
    fontSize: 14.5,
    height: 1.65,
    color: HomeColors.ink2,
  );
  static const small = TextStyle(
    fontFamily: 'Karla',
    fontSize: 13.5,
    height: 1.55,
    color: HomeColors.muted,
  );
  static List<BoxShadow> get shadowSmall => const [
    BoxShadow(color: Color(0x063E4832), blurRadius: 20, offset: Offset(0, 6)),
  ];
  static ThemeData get themeData => ThemeData(
    useMaterial3: true,
    fontFamily: 'Karla',
    scaffoldBackgroundColor: HomeColors.surface2,
    colorScheme: ColorScheme.fromSeed(
      seedColor: HomeColors.rose,
      primary: HomeColors.rose,
      surface: HomeColors.surface2,
      onSurface: HomeColors.ink,
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: HomeColors.rose,
        minimumSize: const Size(48, 48),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: HomeColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: HomeColors.rose, width: 1.5),
      ),
    ),
  );
}

class HomeHeading extends StatelessWidget {
  const HomeHeading(
    this.lead, {
    super.key,
    this.accent,
    this.size = 26,
    this.color,
  });
  final String lead;
  final String? accent;
  final double size;
  final Color? color;
  @override
  Widget build(BuildContext context) => Text.rich(
    TextSpan(
      children: [
        ...EmojiText.spans(lead, size),
        if (accent != null)
          TextSpan(
            text: accent,
            style: TextStyle(
              color: color ?? HomeColors.rose,
              fontStyle: FontStyle.italic,
            ),
          ),
      ],
    ),
    style: TextStyle(
      fontFamily: HomeTheme.display,
      fontSize: size,
      fontWeight: FontWeight.w700,
      fontVariations: const [FontVariation('wght', 700)],
      height: 1.15,
      letterSpacing: -.6,
      color: color ?? HomeColors.ink,
    ),
  );
}

class HomeButton extends StatelessWidget {
  const HomeButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.ghost = false,
    this.expand = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool ghost, expand;
  @override
  Widget build(BuildContext context) {
    final button = FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: ghost ? Colors.white : HomeColors.rose,
        foregroundColor: ghost ? HomeColors.rose : Colors.white,
        disabledBackgroundColor: HomeColors.blush,
        disabledForegroundColor: HomeColors.muted,
        minimumSize: const Size(48, 50),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        textStyle: const TextStyle(
          fontFamily: 'Karla',
          fontSize: 13.5,
          fontWeight: FontWeight.w600,
        ),
        shape: StadiumBorder(
          side: ghost
              ? const BorderSide(color: HomeColors.line)
              : BorderSide.none,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (icon != null) ...[Icon(icon, size: 17), const SizedBox(width: 8)],
          Flexible(child: Text(label, textAlign: TextAlign.center)),
        ],
      ),
    );
    return expand ? SizedBox(width: double.infinity, child: button) : button;
  }
}

class HomeCycleToggle extends StatelessWidget {
  const HomeCycleToggle({
    super.key,
    required this.cycle,
    required this.onChanged,
    this.options,
  });
  final String cycle;
  final ValueChanged<String> onChanged;

  /// The cycles to offer (e.g. only monthly and yearly); all when null.
  final List<String>? options;

  /// A getter, not a field, so the labels follow a language switch.
  static List<(String, String, String)> get cycles => [
    ('monthly', tr('Monthly'), tr('/month')),
    ('yearly', tr('Yearly'), tr('/year')),
    ('lifetime', tr('One-off'), tr('once')),
  ];
  static String suffixFor(String key) =>
      cycles.firstWhere((c) => c.$1 == key, orElse: () => cycles[1]).$3;
  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: cycles
        .where((c) => options == null || options!.contains(c.$1))
        .map(
          (option) => ChoiceChip(
            label: Text(option.$2),
            selected: option.$1 == cycle,
            showCheckmark: false,
            onSelected: (_) => onChanged(option.$1),
            selectedColor: HomeColors.rose,
            backgroundColor: Colors.white,
            side: BorderSide(
              color: option.$1 == cycle ? HomeColors.rose : HomeColors.line,
            ),
            shape: const StadiumBorder(),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            labelStyle: TextStyle(
              fontFamily: 'Karla',
              fontSize: 13.5,
              fontWeight: FontWeight.w600,
              color: option.$1 == cycle ? Colors.white : HomeColors.muted,
            ),
          ),
        )
        .toList(),
  );
}

class HomePlanCard extends StatelessWidget {
  const HomePlanCard({
    super.key,
    required this.plan,
    required this.cycle,
    required this.onChoose,
    this.ctaLabel = 'Choose this package',
    this.owned = false,
  });
  final Plan plan;
  final String cycle, ctaLabel;
  final VoidCallback onChoose;
  final bool owned;

  @override
  Widget build(BuildContext context) {
    final price = plan.priceFor(cycle);
    final available = price > 0;
    final featured = plan.featured;
    final ink = featured ? Colors.white : HomeColors.ink;
    final muted = featured ? const Color(0xFFE5E1D8) : HomeColors.muted;
    final accent = featured ? HomeColors.roseSoft : HomeColors.rose;
    final icon = plan.features.length > 1
        ? Icons.auto_awesome_outlined
        : plan.features.contains('memories')
        ? Icons.photo_library_outlined
        : Icons.language_rounded;

    Widget benefit(String text) => Padding(
      padding: const EdgeInsets.only(bottom: 11),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Icon(Icons.check_rounded, color: accent, size: 16),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: HomeTheme.small.copyWith(
                fontSize: 13.5,
                color: muted,
                height: 1.55,
              ),
            ),
          ),
        ],
      ),
    );

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: featured ? HomeColors.wine : Colors.white,
        gradient: featured
            ? const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF44483B), Color(0xFF3E4832)],
              )
            : null,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: featured ? HomeColors.wine : HomeColors.lineSoft,
        ),
        boxShadow: [
          BoxShadow(
            color: HomeColors.wine.withValues(alpha: featured ? .10 : .035),
            blurRadius: 24,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (featured || owned) ...[
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 11,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: featured
                      ? Colors.white.withValues(alpha: .1)
                      : HomeColors.blush,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      owned
                          ? Icons.check_circle_outline_rounded
                          : Icons.auto_awesome_outlined,
                      size: 12,
                      color: accent,
                    ),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        owned ? tr('YOUR CURRENT PACKAGE') : tr('MOST CHOSEN'),
                        style: TextStyle(
                          fontFamily: 'Karla',
                          fontSize: 11,
                          letterSpacing: 1.1,
                          fontWeight: FontWeight.w600,
                          color: accent,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
            ],
            Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: featured
                        ? Colors.white.withValues(alpha: .09)
                        : HomeColors.blush,
                    borderRadius: BorderRadius.circular(13),
                  ),
                  child: Icon(icon, color: accent, size: 21),
                ),
                const SizedBox(width: 13),
                Expanded(child: HomeHeading(plan.name, size: 24, color: ink)),
              ],
            ),
            if (plan.tagline.isNotEmpty) ...[
              const SizedBox(height: 13),
              Text(
                plan.tagline,
                style: HomeTheme.small.copyWith(color: muted, fontSize: 13.5),
              ),
            ],
            const SizedBox(height: 22),
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.end,
              spacing: 7,
              runSpacing: 4,
              children: [
                Text(
                  available ? formatMoney(price, plan.currency) : tr('Unavailable'),
                  style: TextStyle(
                    fontFamily: 'Karla',
                    fontSize: available ? 36 : 21,
                    letterSpacing: available ? -1.5 : 0,
                    height: 1.05,
                    fontWeight: FontWeight.w700,
                    color: ink,
                  ),
                ),
                if (available)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 3),
                    child: Text(
                      HomeCycleToggle.suffixFor(cycle),
                      style: HomeTheme.small.copyWith(color: muted),
                    ),
                  ),
              ],
            ),
            if (cycle == 'yearly' && plan.yearlySaving != null) ...[
              const SizedBox(height: 10),
              Text(
                plan.yearlySaving!,
                style: HomeTheme.small.copyWith(
                  color: accent,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 20),
              child: Divider(
                height: 1,
                color: featured
                    ? Colors.white.withValues(alpha: .15)
                    : HomeColors.lineSoft,
              ),
            ),
            benefit(tr('Unlimited events')),
            benefit(plan.storageLabel),
            benefit(tr('2 days free')),
            ...plan.highlights.take(3).map(benefit),
            if (plan.highlights.length > 3)
              Theme(
                data: Theme.of(
                  context,
                ).copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  key: PageStorageKey('home-plan-details-${plan.key}'),
                  title: Text(
                    tr('See all features'),
                    style: TextStyle(
                      fontFamily: 'Karla',
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  tilePadding: EdgeInsets.zero,
                  childrenPadding: const EdgeInsets.only(bottom: 4),
                  textColor: accent,
                  iconColor: accent,
                  collapsedTextColor: accent,
                  collapsedIconColor: accent,
                  dense: true,
                  visualDensity: VisualDensity.compact,
                  shape: const Border(),
                  collapsedShape: const Border(),
                  children: plan.highlights.skip(3).map(benefit).toList(),
                ),
              ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: available && !owned ? onChoose : null,
                style: FilledButton.styleFrom(
                  backgroundColor: featured ? Colors.white : HomeColors.rose,
                  foregroundColor: featured ? HomeColors.rose : Colors.white,
                  disabledBackgroundColor: featured
                      ? Colors.white.withValues(alpha: .12)
                      : HomeColors.blush,
                  disabledForegroundColor: muted,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 16,
                  ),
                  minimumSize: const Size(48, 52),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                  textStyle: const TextStyle(
                    fontFamily: 'Karla',
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        owned
                            ? tr('Your current package')
                            : available
                            ? tr(ctaLabel)
                            : tr('Not available'),
                        textAlign: TextAlign.center,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Icon(
                      owned ? Icons.check_rounded : Icons.arrow_forward_rounded,
                      size: 17,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class HomeError extends StatelessWidget {
  const HomeError(this.message, {super.key, this.onRetry});
  final String message;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: HomeColors.blush,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: HomeColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(message, style: HomeTheme.body),
          if (onRetry != null)
            TextButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh_rounded, size: 16),
              label: Text(tr('Try again')),
            ),
        ],
      ),
    ),
  );
}
