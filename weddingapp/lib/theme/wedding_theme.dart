import 'package:flutter/material.dart';

/// The wedding site's palette, carried over from the website.
///
/// These are the values in `web/src/app/globals.css`'s `:root` — the tokens
/// every page a guest sees is painted from. They are copied rather than
/// approximated: a guest is handed one invitation, follows it to the site on
/// their laptop and to this app on their phone, and the two must not look like
/// two different weddings.
///
/// This replaces the old gold-on-paper-blue "passport" identity (`--gold:
/// #C79D47` on `#DDECF1`). The website left that behind in the redesign; the
/// app had not, which is why the two stopped matching.
///
/// The numbers are deliberately the same as [StudioColors] in
/// `studio_theme.dart`. That is not duplication to be folded away — the web
/// keeps `globals.css` and `studio-tokens.css` as two files for the same
/// reason: the storefront and the wedding sites are separately re-skinnable,
/// and today they simply agree.
class WeddingColors {
  const WeddingColors._();

  /// `--paper`: the ground the whole site sits on.
  static const paper = Color(0xFFFDF7F5);

  /// `--paper-deep`: the warmer blush used for wells and second surfaces.
  static const paperDeep = Color(0xFFF7E4E5);

  static const white = Color(0xFFFFFFFF);

  /// `--ink` / `--muted`: body copy and its quieter second voice.
  static const ink = Color(0xFF23201F);
  static const muted = Color(0xFF837977);

  /// `--gold`: the accent. Named for the token it replaces on the web, where
  /// the variable kept its name through the rose redesign; it is a rose.
  static const rose = Color(0xFFC1526A);
  static const roseDeep = Color(0xFFA8425A);

  /// `--gold-soft`: the accent at rest — hairlines, inactive pills.
  static const roseSoft = Color(0xFFE9A9B4);

  static const green = Color(0xFF4E8A6B);
  static const red = Color(0xFFC0453F);

  /// `--line`: `rgba(193,82,106,.16)`, the hairline between everything.
  static const line = Color(0x29C1526A);

  /// The three grounds that are not paper, from `globals.css`: the action band
  /// and admin sidebar sit on ink, the gallery on a deep mauve, the footer on
  /// near-black brown.
  static const gallery = Color(0xFF6B4A50);
  static const footer = Color(0xFF2A2422);

  /// The hero's ground in `wedding-home.css` — two blush washes over warm
  /// paper. Painted as a gradient stack rather than a flat fill so the top of
  /// the app has the same light in it as the top of the page.
  static const heroBase = Color(0xFFFDF8F4);
  static const heroWashTop = Color(0xFFFFF6F2);
  static const heroWashBottom = Color(0xFFFCEDEC);
}

/// The memories feed's own tokens, from `web/src/styles/tokens.css`.
///
/// Scoped to the feed exactly as the CSS scopes them to `.mem-page`: the feed
/// is the one surface with card radii and lifted shadows, while the rest of
/// the site is squared-off and flat. Keeping them apart here means a change to
/// the feed cannot quietly repaint the itinerary.
class FeedTokens {
  const FeedTokens._();

  static const bg = Color(0xFFFDF7F5);
  static const card = Color(0xFFFFFFFF);
  static const txt = Color(0xFF23201F);
  static const txt2 = Color(0xFF837977);
  static const line = Color(0xFFEFE1E2);

  /// `--hov`: the wash under a pressed row.
  static const hover = Color(0xFFFBEFF0);

  static const accent = Color(0xFFC1526A);
  static const accentDeep = Color(0xFFA8425A);
  static const like = Color(0xFFC0453F);
  static const sage = Color(0xFF4E8A6B);

  static const radiusSmall = 12.0;
  static const radiusMedium = 18.0;
  static const radiusLarge = 26.0;

  /// `--sh`: a resting card.
  static List<BoxShadow> get shadow => const [
    BoxShadow(color: Color(0x14C1526A), blurRadius: 30, offset: Offset(0, 10)),
    BoxShadow(color: Color(0x0F23201F), blurRadius: 3, offset: Offset(0, 1)),
  ];

  /// `--sh-lg`: the lightbox and anything lifted off the page.
  static List<BoxShadow> get shadowLarge => const [
    BoxShadow(color: Color(0x29C1526A), blurRadius: 70, offset: Offset(0, 24)),
  ];

  /// The feed sets its own two faces (`--font-mem-display` / `--font-mem-body`
  /// in `web/src/app/memories/page.tsx`), not the site's.
  static const String display = 'Fraunces';
  static const String body = 'Plus Jakarta Sans';
}

/// Type and shape for the wedding pages.
///
/// `--font-serif` is Cormorant Garamond and `--font-sans` is Montserrat, as
/// loaded in `web/src/app/layout.tsx`; both are bundled in `assets/fonts` so
/// the first paint is already right.
///
/// Sizes are the small end of the page's own `clamp()`. A phone is not a
/// different design from the website — it is the narrow end of the same
/// responsive range — so the numbers here are the ones the site itself uses at
/// this width rather than a separate mobile scale invented for the app.
class WeddingType {
  const WeddingType._();

  static const String serif = 'Cormorant Garamond';
  static const String sans = 'Montserrat';

  /// `.hero-title`: lowercase Cormorant at the small end of
  /// `clamp(52px, 8.4vw, 104px)`, tight leading, negative tracking.
  static const TextStyle heroTitle = TextStyle(
    fontFamily: serif,
    fontSize: 52,
    fontWeight: FontWeight.w500,
    height: 0.94,
    letterSpacing: -1.56,
    color: WeddingColors.ink,
  );

  /// The couple's second name in the hero — `.hero-title em`, rose and italic.
  static const TextStyle heroTitleAccent = TextStyle(
    fontFamily: serif,
    fontSize: 52,
    fontWeight: FontWeight.w400,
    fontStyle: FontStyle.italic,
    height: 0.94,
    letterSpacing: -1.56,
    color: WeddingColors.rose,
  );

  /// `.hero-eyebrow` / `.eyebrow`: the small tracked-out capitals that label
  /// every section.
  static const TextStyle eyebrow = TextStyle(
    fontFamily: sans,
    fontSize: 11.5,
    fontWeight: FontWeight.w700,
    letterSpacing: 2.3,
    color: WeddingColors.rose,
  );

  /// `.section-heading h2`, at the small end of `clamp(45px, 6vw, 72px)`.
  static const TextStyle sectionHeading = TextStyle(
    fontFamily: serif,
    fontSize: 45,
    fontWeight: FontWeight.w500,
    height: 1.02,
    color: WeddingColors.ink,
  );

  /// `.event-row h3`, `.family-card h3`, `.gallery-item h3` — the serif that
  /// titles a card or a row.
  static const TextStyle cardTitle = TextStyle(
    fontFamily: serif,
    fontSize: 30,
    fontWeight: FontWeight.w500,
    height: 1.1,
    color: WeddingColors.ink,
  );

  /// `.event-time`: the rose serif clock down the left of the timeline.
  static const TextStyle eventTime = TextStyle(
    fontFamily: serif,
    fontSize: 24,
    fontWeight: FontWeight.w600,
    color: WeddingColors.rose,
  );

  /// `.hero-content p`: the serif lede under a heading.
  static const TextStyle lede = TextStyle(
    fontFamily: serif,
    fontSize: 20,
    height: 1.5,
    color: WeddingColors.ink,
  );

  static const TextStyle body = TextStyle(
    fontFamily: sans,
    fontSize: 14,
    height: 1.6,
    color: WeddingColors.muted,
  );

  /// `.event-row span`: the uppercase label above a row's title.
  static const TextStyle label = TextStyle(
    fontFamily: sans,
    fontSize: 12,
    fontWeight: FontWeight.w700,
    letterSpacing: 2.16,
    color: WeddingColors.ink,
  );

  static const TextStyle small = TextStyle(
    fontFamily: sans,
    fontSize: 11,
    height: 1.5,
    color: WeddingColors.muted,
  );

  /// `.primary-button`'s label.
  static const TextStyle button = TextStyle(
    fontFamily: sans,
    fontSize: 13,
    fontWeight: FontWeight.w700,
  );
}

/// The Material theme the wedding screens run on.
///
/// Squared-off on purpose. Every surface on the site — buttons, inputs, cards,
/// the gallery tiles — has no border radius at all; the rounding lives only in
/// the memories feed ([FeedTokens]) and on pills. Rounding these would be the
/// single most visible way the app could stop looking like the site.
class WeddingTheme {
  const WeddingTheme._();

  static ThemeData get light {
    final scheme = ColorScheme.fromSeed(
      seedColor: WeddingColors.rose,
      primary: WeddingColors.rose,
      secondary: WeddingColors.roseDeep,
      surface: WeddingColors.white,
      error: WeddingColors.red,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: WeddingColors.paper,
      fontFamily: WeddingType.sans,
      textTheme: const TextTheme(
        displayLarge: WeddingType.heroTitle,
        headlineLarge: WeddingType.sectionHeading,
        headlineMedium: WeddingType.cardTitle,
        titleLarge: TextStyle(
          fontFamily: WeddingType.serif,
          fontSize: 24,
          fontWeight: FontWeight.w600,
          color: WeddingColors.ink,
        ),
        titleMedium: WeddingType.label,
        bodyLarge: TextStyle(
          fontFamily: WeddingType.sans,
          fontSize: 15,
          height: 1.6,
          color: WeddingColors.ink,
        ),
        bodyMedium: WeddingType.body,
        labelLarge: WeddingType.button,
      ),
      appBarTheme: const AppBarTheme(
        centerTitle: false,
        elevation: 0,
        scrolledUnderElevation: 0,
        backgroundColor: WeddingColors.paper,
        foregroundColor: WeddingColors.ink,
        titleTextStyle: TextStyle(
          fontFamily: WeddingType.serif,
          fontSize: 26,
          fontWeight: FontWeight.w500,
          color: WeddingColors.ink,
        ),
      ),
      cardTheme: const CardThemeData(
        color: WeddingColors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.zero,
          side: BorderSide(color: WeddingColors.line),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: WeddingColors.line,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: WeddingColors.white,
        contentPadding: EdgeInsets.all(13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.zero,
          borderSide: BorderSide(color: WeddingColors.line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.zero,
          borderSide: BorderSide(color: WeddingColors.line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.zero,
          borderSide: BorderSide(color: WeddingColors.rose, width: 1.4),
        ),
      ),
      // `.primary-button`: rose, white label, square, 14px/20px padding.
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: WeddingColors.rose,
          foregroundColor: WeddingColors.white,
          disabledBackgroundColor: WeddingColors.roseSoft,
          disabledForegroundColor: WeddingColors.white,
          elevation: 0,
          minimumSize: const Size.fromHeight(48),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: const RoundedRectangleBorder(borderRadius: BorderRadius.zero),
          textStyle: WeddingType.button,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: WeddingColors.ink,
          side: const BorderSide(color: WeddingColors.ink),
          minimumSize: const Size.fromHeight(48),
          shape: const RoundedRectangleBorder(borderRadius: BorderRadius.zero),
          textStyle: WeddingType.button,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: WeddingColors.rose,
          textStyle: WeddingType.button,
        ),
      ),
      snackBarTheme: const SnackBarThemeData(
        backgroundColor: WeddingColors.ink,
        contentTextStyle: TextStyle(
          fontFamily: WeddingType.sans,
          fontSize: 13,
          color: WeddingColors.white,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.zero),
      ),
    );
  }
}
