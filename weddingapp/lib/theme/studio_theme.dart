import 'package:flutter/material.dart';
import '../widgets/studio/studio_home_widgets.dart';

class StudioColors {
  const StudioColors._();

  static const rose = Color(0xFFC41340);
  static const roseDeep = Color(0xFF980D35);
  static const roseSoft = Color(0xFFFFB8CE);

  static const blush = Color(0xFFFFF0F5);
  static const blush2 = Color(0xFFFFFAFB);
  static const blush3 = Color(0xFFFFF0F5);

  static const paper = Color(0xFFFFFFFF);
  static const surface2 = Color(0xFFFFFAFB);

  static const ink = Color(0xFF361324);
  static const ink2 = Color(0xFF5A3949);
  static const muted = Color(0xFF69505E);

  static const line = Color(0xFFEDCBD7);
  static const lineSoft = Color(0xFFF5DCE5);

  static const green = Color(0xFF367859);
  static const red = Color(0xFFB52B43);
  static const amber = Color(0xFFA6741C);
  static const roseWash = Color(0x14C41340);
}

class StudioTheme {
  const StudioTheme._();

  static const String display = 'Playfair Display';
  static const double radius = 20;
  static const double radiusSmall = 14;
  static List<BoxShadow> get shadowSmall => const [
    BoxShadow(color: Color(0x0D23201F), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x12C1526A), blurRadius: 18, offset: Offset(0, 6)),
  ];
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
    fontSize: 13,
    height: 1.55,
    color: StudioColors.muted,
  );
  static ThemeData get themeData => HomeTheme.themeData;
}
