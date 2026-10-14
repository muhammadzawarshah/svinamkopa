import 'dart:async';

import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/paper_background.dart';
import 'studio/studio_landing_screen.dart';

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
    _scale = Tween<double>(begin: 0.85, end: 1.0).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeOutBack),
    );
    _controller.forward();

    Timer(const Duration(milliseconds: 2400), _openNextScreen);
  }

  /// Where a launch lands.
  ///
  /// The same place every launch of the website lands: the Wedding Studio home
  /// page. On the web `/` shows it to everyone — a couple who has never heard
  /// of this, an owner between visits to their dashboard, a guest who has
  /// already been to a wedding — and the wedding itself lives at its own
  /// address, reached from an invitation. The app used to do the opposite:
  /// once a phone had joined a wedding the home page was gone for good, and
  /// with it any way to read what this product is or buy it.
  ///
  /// A guest is not made to hunt for their wedding because of that. The
  /// storefront's band under the hero names the wedding this phone has joined
  /// and opens it in one tap, which is the invitation link's job on the web.
  ///
  /// The package is still refreshed first, so the band knows whether the
  /// wedding is live, and a wedding that has been archived or deleted is
  /// forgotten rather than offered.
  Future<void> _openNextScreen() async {
    if (AppConfig.hasTenant) {
      final stillLive = await ApiService.instance.refreshEntitlement();
      if (!stillLive) await AppConfig.clearTenant();
    }
    _go(const StudioLandingScreen());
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
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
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
                      Container(
                        width: 160,
                        height: 160,
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: WeddingColors.white.withValues(alpha: 0.92),
                          borderRadius: BorderRadius.circular(34),
                          border: Border.all(
                            color: WeddingColors.rose,
                            width: 2,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.35),
                              blurRadius: 30,
                              offset: const Offset(0, 14),
                            ),
                          ],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(26),
                          child: Image.asset(
                            'assets/images/app_logo.png',
                            fit: BoxFit.cover,
                          ),
                        ),
                      ),
                      const SizedBox(height: 30),
                      Text(
                        // One app serves every wedding. Before a code has been
                        // entered there is no couple to name, so the product
                        // is what a fresh install is greeted by.
                        AppConfig.tenantName.isNotEmpty
                            ? AppConfig.tenantName
                            : 'Wedding Studio',
                        textAlign: TextAlign.center,
                        // The site sets its display type in Cormorant on
                        // paper: no italic, and no drop shadow — both were
                        // there to lift white lettering off a photograph.
                        style: Theme.of(context).textTheme.displayLarge
                            ?.copyWith(fontSize: 44),
                      ),
                      const SizedBox(height: 14),
                      // The accent rule under the name.
                      Container(
                        width: 60,
                        height: 2,
                        decoration: BoxDecoration(
                          color: WeddingColors.rose,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                      const SizedBox(height: 14),
                      Text(
                        AppConfig.hasTenant
                            ? 'WEDDING PASSPORT'
                            : 'YOUR MOMENTS, FOREVER',
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: WeddingColors.rose,
                          letterSpacing: 8,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 40),
                      const SizedBox(
                        width: 26,
                        height: 26,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.4,
                          valueColor: AlwaysStoppedAnimation<Color>(
                            WeddingColors.rose,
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
    );
  }
}
