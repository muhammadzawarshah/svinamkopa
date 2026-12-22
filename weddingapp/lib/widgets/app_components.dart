import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../theme/wedding_theme.dart';
import 'server_settings_dialog.dart';
import 'animated_emoji.dart';
import '../l10n/i18n.dart';

class AppScaffold extends StatelessWidget {
  const AppScaffold({
    required this.title,
    required this.child,
    this.actions,
    super.key,
  });

  final String title;
  final Widget child;
  final List<Widget>? actions;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: Text(title), actions: actions),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            const OfflineBanner(),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 680),
                    child: child,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Shown at the top of every screen when the backend can't be reached, so it's
/// obvious the app is displaying bundled demo data instead of live content.
/// Tapping it opens the Server settings dialog to fix the API address.
class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<bool>(
      valueListenable: AppConfig.backendOnline,
      builder: (context, online, _) {
        if (online) return const SizedBox.shrink();
        return Material(
          color: WeddingColors.red,
          child: InkWell(
            // Only debug builds can repoint the app at another server.
            onTap: kDebugMode ? () => showServerSettingsDialog(context) : null,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                children: [
                  const Icon(
                    Icons.cloud_off,
                    color: WeddingColors.white,
                    size: 18,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      kDebugMode
                          ? tr('Offline — showing demo data. Tap to set the server address.')
                          : tr('Can\'t reach Svinamkopa. Check your internet connection.'),
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        color: WeddingColors.white,
                        fontSize: 14,
                      ),
                    ),
                  ),
                  if (kDebugMode)
                    const Icon(
                      Icons.settings,
                      color: WeddingColors.white,
                      size: 16,
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class SectionCard extends StatelessWidget {
  const SectionCard({
    required this.child,
    this.padding = const EdgeInsets.all(20),
    super.key,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(padding: padding, child: child),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle({
    required this.title,
    this.subtitle,
    this.light = false,
    super.key,
  });

  final String title;
  final String? subtitle;

  /// True only on the gallery's dark ground, which is the one surface the site
  /// sets a heading on in white. It used to default to true, because every
  /// screen sat on a darkened photograph; on paper that default made each of
  /// these headings invisible.
  final bool light;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: WeddingType.cardTitle.copyWith(
            color: light ? WeddingColors.white : WeddingColors.ink,
          ),
        ),
        if (subtitle != null) ...[
          const SizedBox(height: 6),
          Text(
            subtitle!,
            style: WeddingType.body.copyWith(
              color: light
                  ? WeddingColors.white.withValues(alpha: 0.8)
                  : WeddingColors.muted,
            ),
          ),
        ],
      ],
    );
  }
}

class LinkPanel extends StatelessWidget {
  const LinkPanel({
    required this.title,
    required this.description,
    required this.url,
    required this.icon,
    super.key,
  });

  final String title;
  final String description;
  final String url;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 54,
            height: 54,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: WeddingColors.paperDeep,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Icon(icon, color: WeddingColors.rose),
          ),
          const SizedBox(height: 16),
          Text(title, style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 8),
          EmojiText(description),
          const SizedBox(height: 16),
          SelectableText(
            url,
            style: const TextStyle(
              color: WeddingColors.ink,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            onPressed: () {
              ScaffoldMessenger.of(
                context,
              ).showSnackBar(SnackBar(content: Text(trArgs('Open this link: {0}', [url]))));
            },
            icon: const Icon(Icons.open_in_new),
            label: Text(tr('Open Link')),
          ),
        ],
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({required this.label, required this.color, super.key});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontFamily: WeddingType.sans,
          color: color,
          fontWeight: FontWeight.w700,
          fontSize: 12,
          letterSpacing: 1.2,
        ),
      ),
    );
  }
}

/// A compact introduction shared by secondary guest screens.
class WeddingPageIntro extends StatelessWidget {
  const WeddingPageIntro({
    super.key,
    required this.title,
    required this.description,
    required this.icon,
    this.eyebrow = 'THE CELEBRATION',
  });
  final String title, description, eyebrow;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(24),
    decoration: BoxDecoration(
      gradient: const LinearGradient(
        colors: [WeddingColors.paperDeep, WeddingColors.white],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ),
      borderRadius: BorderRadius.circular(24),
      border: Border.all(color: WeddingColors.line),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: WeddingColors.rose, size: 28),
        const SizedBox(height: 18),
        Text(
          tr(eyebrow),
          style: WeddingType.eyebrow.copyWith(fontSize: 12, letterSpacing: 1.8),
        ),
        const SizedBox(height: 10),
        EmojiText(title, style: WeddingType.sectionHeading),
        const SizedBox(height: 12),
        EmojiText(description, style: WeddingType.body),
      ],
    ),
  );
}

/// Empty content remains informative without looking like a broken page.
class WeddingEmptyState extends StatelessWidget {
  const WeddingEmptyState({
    super.key,
    required this.title,
    required this.message,
    required this.icon,
    this.emoji,
  });
  final String title, message;
  final IconData icon;

  /// A large animated emoji shown instead of [icon], when given.
  final String? emoji;
  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: SectionCard(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (emoji != null)
                AnimatedEmoji(emoji!, size: 84)
              else
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: const BoxDecoration(
                    color: WeddingColors.paperDeep,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, size: 32, color: WeddingColors.rose),
                ),
              const SizedBox(height: 22),
              Text(
                title,
                textAlign: TextAlign.center,
                style: WeddingType.cardTitle,
              ),
              const SizedBox(height: 12),
              EmojiText(
                message,
                textAlign: TextAlign.center,
                style: WeddingType.body,
              ),
              const SizedBox(height: 8),
            ],
          ),
        ),
      ),
    ),
  );
}
