import 'package:flutter/material.dart';

import '../theme/wedding_theme.dart';

/// The ground every wedding screen sits on.
///
/// The page is paper, not a photograph. That is the whole idea of the
/// redesign, stated at the top of `web/src/styles/wedding-home.css`, which
/// deletes the old full-bleed hero photograph and its dark scrim outright:
///
///     .hero > .hero-image, .hero > .hero-shade { display: none; }
///
/// The app was still painting exactly that — a photo under a 45–55% black
/// wash, with cream cards floating on it — so every screen read as a different
/// product from the site it was sent from. What replaces it is the hero's own
/// ground: two blush washes over warm paper, from the same rule.
///
/// The washes are sized and placed as the CSS places them — a wide one at the
/// top right, a second at the bottom left — so the light falls the same way
/// down a phone as it does down the page.
class PaperBackground extends StatelessWidget {
  const PaperBackground({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(color: WeddingColors.heroBase),
      child: Stack(
        children: [
          // radial-gradient(1200px 700px at 82% 6%, #FFF6F2 0%, transparent 58%)
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment(0.64, -0.88),
                  radius: 1.15,
                  colors: [WeddingColors.heroWashTop, Color(0x00FFF6F2)],
                  stops: [0, 0.58],
                ),
              ),
            ),
          ),
          // radial-gradient(900px 600px at 4% 92%, #FCEDEC 0%, transparent 62%)
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment(-0.92, 0.84),
                  radius: 0.95,
                  colors: [WeddingColors.heroWashBottom, Color(0x00FCEDEC)],
                  stops: [0, 0.62],
                ),
              ),
            ),
          ),
          child,
        ],
      ),
    );
  }
}
