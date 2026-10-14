import 'package:flutter/material.dart';

/// The Wedding Studio palette, carried over from the website.
///
/// These are the same values as `web/src/styles/studio-tokens.css` — the one
/// definition every studio surface on the web shares. The storefront in this
/// app is the same shop window as the marketing page, so it is painted from
/// the same numbers rather than from an approximation: a customer who saw the
/// site and then installed the app must not feel they arrived somewhere else.
///
/// Deliberately separate from [WeddingColors] in `wedding_theme.dart`. That is the
/// identity of the wedding sites guests see, and the two must
/// not bleed into each other — exactly as the CSS keeps these tokens off
/// `:root` for the same reason.
class StudioColors {
  const StudioColors._();

  static const rose = Color(0xFFC1526A);
  static const roseDeep = Color(0xFFA8425A);
  static const roseSoft = Color(0xFFE9A9B4);

  static const blush = Color(0xFFFBEFF0);
  static const blush2 = Color(0xFFFDF7F5);
  static const blush3 = Color(0xFFF7E4E5);

  static const paper = Color(0xFFFFFFFF);
  static const surface2 = Color(0xFFFBF7F6);

  static const ink = Color(0xFF23201F);
  static const ink2 = Color(0xFF4A4341);
  static const muted = Color(0xFF837977);

  static const line = Color(0xFFEFE1E2);
  static const lineSoft = Color(0xFFF6EBEC);

  static const green = Color(0xFF4E8A6B);
  static const red = Color(0xFFC0453F);
  static const amber = Color(0xFFA6741C);

  /// `--rose-wash`: the tint behind a selected control.
  static const roseWash = Color(0x14C1526A);
}

/// Type and shape for the studio surfaces.
///
/// The web sets headings in Playfair Display and body copy in Karla. Neither
/// ships with Flutter, and fetching a font at runtime would leave the first
/// paint of a fresh install unstyled — so the display face falls back to
/// Georgia, which is the next name in the CSS stack itself, and body copy to
/// the platform's own UI face, which is what `system-ui` resolves to there.
class StudioTheme {
  const StudioTheme._();

  static const String display = 'Georgia';

  /// The card and button curvature from `--radius` / `--radius-sm`.
  static const double radius = 14;
  static const double radiusSmall = 10;

  /// `--shadow-sm`: what a resting card sits on.
  static List<BoxShadow> get shadowSmall => const [
    BoxShadow(color: Color(0x0D23201F), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x12C1526A), blurRadius: 18, offset: Offset(0, 6)),
  ];

  /// `--shadow-md`: a raised card, and the featured package.
  static List<BoxShadow> get shadowMedium => const [
    BoxShadow(color: Color(0x0F23201F), blurRadius: 6, offset: Offset(0, 2)),
    BoxShadow(color: Color(0x1FC1526A), blurRadius: 44, offset: Offset(0, 18)),
  ];

  static TextStyle get eyebrow => const TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w700,
    letterSpacing: 2.6,
    color: StudioColors.rose,
  );

  /// The display heading. `size` mirrors the page's `clamp()` — a phone is at
  /// the small end of it, so the defaults here are that end.
  static TextStyle heading(double size) => TextStyle(
    fontFamily: display,
    fontSize: size,
    height: 1.14,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.2,
    color: StudioColors.ink,
  );

  /// The rose italic the last phrase of every heading is set in.
  static TextStyle headingAccent(double size) => heading(size).copyWith(
    fontStyle: FontStyle.italic,
    fontWeight: FontWeight.w600,
    color: StudioColors.rose,
  );

  static const TextStyle lede = TextStyle(
    fontSize: 15.5,
    height: 1.7,
    color: StudioColors.ink2,
  );

  static const TextStyle body = TextStyle(
    fontSize: 14.5,
    height: 1.65,
    color: StudioColors.ink2,
  );

  static const TextStyle small = TextStyle(
    fontSize: 13,
    height: 1.55,
    color: StudioColors.muted,
  );

  /// The whole storefront runs on its own theme rather than the wedding
  /// passport one, so a screen cannot half-inherit the gold identity.
  static ThemeData get themeData {
    final scheme = ColorScheme.fromSeed(
      seedColor: StudioColors.rose,
      primary: StudioColors.rose,
      secondary: StudioColors.roseDeep,
      surface: StudioColors.paper,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: StudioColors.paper,
      textTheme: const TextTheme(
        bodyLarge: lede,
        bodyMedium: body,
        bodySmall: small,
      ).apply(bodyColor: StudioColors.ink, displayColor: StudioColors.ink),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: StudioColors.surface2,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        hintStyle: const TextStyle(color: StudioColors.muted, fontSize: 14.5),
        labelStyle: const TextStyle(color: StudioColors.ink2, fontSize: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusSmall),
          borderSide: const BorderSide(color: StudioColors.line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusSmall),
          borderSide: const BorderSide(color: StudioColors.line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusSmall),
          borderSide: const BorderSide(color: StudioColors.rose, width: 1.4),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusSmall),
          borderSide: const BorderSide(color: StudioColors.red),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusSmall),
          borderSide: const BorderSide(color: StudioColors.red, width: 1.4),
        ),
      ),
    );
  }
}
