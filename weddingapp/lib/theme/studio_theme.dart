import 'package:flutter/material.dart';
import '../widgets/studio/studio_home_widgets.dart';

class StudioColors {
  const StudioColors._();

  static const rose = Color(0xFF7C8069);
  static const roseDeep = Color(0xFF60664F);
  static const roseSoft = Color(0xFFBFC4AE);

  static const blush = Color(0xFFF3F1EB);
  static const blush2 = Color(0xFFFCFAF6);
  static const blush3 = Color(0xFFF3F1EB);

  static const paper = Color(0xFFFFFFFF);
  static const surface2 = Color(0xFFFCFAF6);

  static const ink = Color(0xFF555C4C);
  static const ink2 = Color(0xFF606853);
  static const muted = Color(0xFF5C5F55);

  static const line = Color(0xFFE5E1D8);
  static const lineSoft = Color(0xFFEFECE4);

  static const green = Color(0xFF4E8A6B);
  static const red = Color(0xFFB84A44);
  static const amber = Color(0xFFA6741C);
  static const roseWash = Color(0x147C8069);
}

class StudioTheme {
  const StudioTheme._();

  static const String display = 'Cormorant Garamond';
  static const double radius = 20;
  static const double radiusSmall = 14;
  static List<BoxShadow> get shadowSmall => const [
    BoxShadow(color: Color(0x0D20261E), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x127C8069), blurRadius: 18, offset: Offset(0, 6)),
  ];
  static List<BoxShadow> get shadowMedium => const [
    BoxShadow(color: Color(0x0F20261E), blurRadius: 6, offset: Offset(0, 2)),
    BoxShadow(color: Color(0x1F7C8069), blurRadius: 44, offset: Offset(0, 18)),
  ];

  static TextStyle get eyebrow => const TextStyle(
    fontSize: 13.5,
    fontWeight: FontWeight.w700,
    letterSpacing: 2.6,
    color: StudioColors.rose,
  );
  static TextStyle heading(double size) => TextStyle(
    fontFamily: display,
    fontSize: size,
    height: 1.14,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.2,
    color: StudioColors.ink,
  );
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
    fontSize: 14.5,
    height: 1.55,
    color: StudioColors.muted,
  );
  static ThemeData get themeData => HomeTheme.themeData;
}
