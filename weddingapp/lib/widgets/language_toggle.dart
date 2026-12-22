import 'package:flutter/material.dart';

import '../l10n/i18n.dart';

/// A compact "EN | LV" switch for the top of public screens (welcome, sign
/// in, guest entry), so a visitor can change language before signing in.
class LanguageToggle extends StatelessWidget {
  const LanguageToggle({super.key, this.light = false});

  /// White text on a photo or dark background.
  final bool light;

  @override
  Widget build(BuildContext context) {
    final fg = light ? Colors.white : const Color(0xFF2F3A30);
    // Two-letter codes stay readable at any text size, and a growing pill
    // would push the screen's own header buttons off a small phone.
    return MediaQuery.withNoTextScaling(
      child: ValueListenableBuilder<String>(
        valueListenable: AppLanguage.instance,
        builder: (context, current, _) => Semantics(
          label: tr('Language'),
          child: Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
              color: light
                  ? Colors.black.withValues(alpha: 0.22)
                  : Colors.white.withValues(alpha: 0.85),
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: light
                    ? Colors.white.withValues(alpha: 0.45)
                    : const Color(0xFFE2E3DA),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final code in supportedLanguages)
                  _Chip(
                    code: code,
                    selected: code == current,
                    fg: fg,
                    light: light,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.code,
    required this.selected,
    required this.fg,
    required this.light,
  });

  final String code;
  final bool selected;
  final Color fg;
  final bool light;

  @override
  Widget build(BuildContext context) {
    final bg = selected
        ? (light ? Colors.white : const Color(0xFF455C48))
        : Colors.transparent;
    final color = selected
        ? (light ? const Color(0xFF2F3A30) : Colors.white)
        : fg;
    return Semantics(
      button: true,
      selected: selected,
      label: languageNames[code],
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: () => AppLanguage.instance.set(code),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            code.toUpperCase(),
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.6,
              color: color,
            ),
          ),
        ),
      ),
    );
  }
}

/// The full-width language choice for profile and settings screens.
class LanguageSelector extends StatelessWidget {
  const LanguageSelector({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: AppLanguage.instance,
      builder: (context, current, _) => SegmentedButton<String>(
        showSelectedIcon: false,
        style: SegmentedButton.styleFrom(
          selectedBackgroundColor: const Color(0xFF455C48),
          selectedForegroundColor: Colors.white,
        ),
        segments: [
          for (final code in supportedLanguages)
            ButtonSegment(value: code, label: Text(languageNames[code]!)),
        ],
        selected: {current},
        onSelectionChanged: (s) => AppLanguage.instance.set(s.first),
      ),
    );
  }
}

/// A globe button for dashboard app bars that opens English / Latviešu.
class LanguageMenuButton extends StatelessWidget {
  const LanguageMenuButton({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: AppLanguage.instance,
      builder: (context, current, _) => PopupMenuButton<String>(
        key: const ValueKey('language-menu'),
        tooltip: tr('Language'),
        icon: const Icon(Icons.language_rounded),
        initialValue: current,
        onSelected: AppLanguage.instance.set,
        itemBuilder: (_) => [
          for (final code in supportedLanguages)
            CheckedPopupMenuItem(
              value: code,
              checked: code == current,
              child: Text(languageNames[code]!),
            ),
        ],
      ),
    );
  }
}
