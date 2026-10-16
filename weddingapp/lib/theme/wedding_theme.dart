import 'package:flutter/material.dart';

class WeddingColors {
  const WeddingColors._();
  static const paper = Color(0xFFFFFAFB);
  static const paperDeep = Color(0xFFFFF0F5);

  static const white = Color(0xFFFFFFFF);
  static const ink = Color(0xFF361324);
  static const muted = Color(0xFF69505E);
  static const rose = Color(0xFFC41340);
  static const roseDeep = Color(0xFF980D35);
  static const roseSoft = Color(0xFFFFB8CE);

  static const green = Color(0xFF367859);
  static const red = Color(0xFFB52B43);
  static const line = Color(0xFFEDCBD7);
  static const gallery = Color(0xFF440E26);
  static const footer = Color(0xFF2B0B1A);
  static const heroBase = Color(0xFFFFFAFB);
  static const heroWashTop = Color(0xFFFFF0F5);
  static const heroWashBottom = Color(0xFFF7E4ED);
}

class FeedTokens {
  const FeedTokens._();

  static const bg = Color(0xFFFFFAFB);
  static const card = Color(0xFFFFFFFF);
  static const txt = Color(0xFF361324);
  static const txt2 = Color(0xFF69505E);
  static const line = Color(0xFFEDCBD7);
  static const hover = Color(0xFFFFF0F5);

  static const accent = Color(0xFFC41340);
  static const accentDeep = Color(0xFF980D35);
  static const like = Color(0xFFB52B43);
  static const sage = Color(0xFF367859);

  static const radiusSmall = 12.0;
  static const radiusMedium = 18.0;
  static const radiusLarge = 26.0;
  static List<BoxShadow> get shadow => const [
    BoxShadow(color: Color(0x14C1526A), blurRadius: 30, offset: Offset(0, 10)),
    BoxShadow(color: Color(0x0F23201F), blurRadius: 3, offset: Offset(0, 1)),
  ];
  static List<BoxShadow> get shadowLarge => const [
    BoxShadow(color: Color(0x29440E26), blurRadius: 70, offset: Offset(0, 24)),
  ];
  static const String display = 'Playfair Display';
  static const String body = 'DM Sans';
}

class WeddingType {
  const WeddingType._();

  static const String serif = 'Playfair Display';
  static const String sans = 'DM Sans';
  static const TextStyle heroTitle = TextStyle(
    fontFamily: serif,
    fontSize: 52,
    fontWeight: FontWeight.w700,
    height: 1.08,
    letterSpacing: -1,
    color: WeddingColors.ink,
  );
  static const TextStyle heroTitleAccent = TextStyle(
    fontFamily: serif,
    fontSize: 52,
    fontWeight: FontWeight.w400,
    fontStyle: FontStyle.italic,
    height: 1.08,
    letterSpacing: -1,
    color: WeddingColors.rose,
  );
  static const TextStyle eyebrow = TextStyle(
    fontFamily: sans,
    fontSize: 11.5,
    fontWeight: FontWeight.w700,
    letterSpacing: 2.3,
    color: WeddingColors.rose,
  );
  static const TextStyle sectionHeading = TextStyle(
    fontFamily: serif,
    fontSize: 34,
    fontWeight: FontWeight.w700,
    height: 1.02,
    color: WeddingColors.ink,
  );
  static const TextStyle cardTitle = TextStyle(
    fontFamily: serif,
    fontSize: 26,
    fontWeight: FontWeight.w700,
    height: 1.1,
    color: WeddingColors.ink,
  );
  static const TextStyle eventTime = TextStyle(
    fontFamily: serif,
    fontSize: 24,
    fontWeight: FontWeight.w600,
    color: WeddingColors.rose,
  );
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
  static const TextStyle button = TextStyle(
    fontFamily: sans,
    fontSize: 13,
    fontWeight: FontWeight.w700,
  );
}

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
        backgroundColor: WeddingColors.gallery,
        foregroundColor: WeddingColors.white,
        toolbarHeight: 64,
        titleTextStyle: TextStyle(
          fontFamily: WeddingType.sans,
          fontSize: 17,
          fontWeight: FontWeight.w600,
          color: WeddingColors.white,
        ),
      ),
      cardTheme: const CardThemeData(
        color: WeddingColors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(16)),
          side: BorderSide(color: WeddingColors.line),
        ),
      ),
      tabBarTheme: const TabBarThemeData(
        labelColor: WeddingColors.roseSoft,
        unselectedLabelColor: Colors.white70,
        indicatorColor: WeddingColors.roseSoft,
        dividerColor: Colors.transparent,
        labelStyle: TextStyle(
          fontFamily: WeddingType.sans,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
        tabAlignment: TabAlignment.start,
      ),
      dialogTheme: const DialogThemeData(
        backgroundColor: WeddingColors.paper,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(24)),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: WeddingColors.paper,
        showDragHandle: true,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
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
          borderRadius: BorderRadius.all(Radius.circular(16)),
          borderSide: BorderSide(color: WeddingColors.line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.all(Radius.circular(16)),
          borderSide: BorderSide(color: WeddingColors.line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.all(Radius.circular(16)),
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
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(16)),
          ),
          textStyle: WeddingType.button,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: WeddingColors.ink,
          side: const BorderSide(color: WeddingColors.ink),
          minimumSize: const Size.fromHeight(48),
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(16)),
          ),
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
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(16)),
        ),
      ),
    );
  }
}
