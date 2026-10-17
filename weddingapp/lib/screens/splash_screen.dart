import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/studio/studio_widgets.dart';
import 'studio/swinamkopa_onboarding_screen.dart';
import '../widgets/animated_emoji.dart';

/// The landing page's wine and blush — the same ground the native launch
/// screen paints, so the hand-over from it is seamless.
const _wine = Color(0xFF440E26);
const _wineDeep = Color(0xFF2D0A19);
const _blush = Color(0xFFFFB8CE);

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _fade;
  late final Animation<double> _scale;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    );
    _fade = CurvedAnimation(parent: _controller, curve: Curves.easeOut);
    _scale = Tween<double>(
      begin: 0.85,
      end: 1.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutBack));
    _controller.forward();

    Timer(const Duration(milliseconds: 2000), _openNextScreen);
  }

  /// Where a launch lands: the welcome screen, as it always has.
  ///
  /// The splash only adds the brand moment in front of it. While it shows, the
  /// joined wedding's package is refreshed, and a wedding that has been
  /// archived or deleted is forgotten. Offline, the cached wedding is kept.
  Future<void> _openNextScreen() async {
    if (AppConfig.hasTenant) {
      final stillLive = await ApiService.instance.refreshEntitlement();
      if (!stillLive) await AppConfig.clearTenant();
    }
    _go(const SwinamkopaOnboardingScreen());
  }

  void _go(Widget screen) {
    if (!mounted) return;
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => screen),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final name = AppConfig.tenantName.isNotEmpty
        ? AppConfig.tenantName
        : 'Wedding Studio';
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: Scaffold(
        backgroundColor: _wineDeep,
        body: DecoratedBox(
          // The launch screen's wine, warming toward the logo.
          decoration: const BoxDecoration(
            gradient: RadialGradient(
              center: Alignment(0, -0.18),
              radius: 1.05,
              colors: [Color(0xFF5A1630), _wine, _wineDeep],
              stops: [0, 0.45, 1],
            ),
          ),
          child: SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: FadeTransition(
                  opacity: _fade,
                  child: ScaleTransition(
                    scale: _scale,
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        // The platform logo on its own, no ring or tile.
                        Image.asset(
                          StudioSeal.asset,
                          width: 230,
                          height: 230 / StudioSeal.aspect,
                          fit: BoxFit.contain,
                          filterQuality: FilterQuality.high,
                        ),
                        const SizedBox(height: 36),
                        Text(
                          // One app serves every wedding. Before a code has
                          // been entered there is no couple to name, so the
                          // product is what a fresh install is greeted by.
                          name,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontFamily: WeddingType.serif,
                            fontSize: 38,
                            fontWeight: FontWeight.w500,
                            height: 1.1,
                            letterSpacing: -0.5,
                            color: Colors.white,
                          ),
                        ),
                        const SizedBox(height: 16),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(width: 34, height: 1, color: _blush),
                            const SizedBox(width: 10),
                            const Icon(Icons.favorite, size: 12, color: _blush),
                            const SizedBox(width: 10),
                            Container(width: 34, height: 1, color: _blush),
                          ],
                        ),
                        const SizedBox(height: 16),
                        EmojiText(
                          AppConfig.hasTenant
                              ? 'WEDDING PASSPORT ✈️'
                              : 'YOUR MOMENTS, FOREVER 💕',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontFamily: WeddingType.sans,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 4.2,
                            color: _blush,
                          ),
                        ),
                        const SizedBox(height: 48),
                        SizedBox(
                          width: 24,
                          height: 24,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.2,
                            valueColor: const AlwaysStoppedAnimation<Color>(
                              _blush,
                            ),
                            backgroundColor: Colors.white.withValues(
                              alpha: 0.12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
