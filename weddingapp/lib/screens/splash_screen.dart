import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../config/app_config.dart';
import '../services/api_service.dart';
import '../widgets/studio/splash_brand.dart';
import 'studio/swinamkopa_onboarding_screen.dart';
import '../l10n/i18n.dart';

/// The same cream, sage and botanical opening as the website's page loader.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key, this.initialize});
  final Future<void> Function()? initialize;
  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _intro;
  late final AnimationController _ambient;
  late final Listenable _animation;
  Timer? _next;
  final _ready = Completer<void>();
  bool _started = false;

  @override
  void initState() {
    super.initState();
    _intro = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    );
    _ambient = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 3600),
    );
    _animation = Listenable.merge([_intro, _ambient]);
    _next = Timer(const Duration(milliseconds: 1250), _openNextScreen);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_prepare());
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _intro.value = 1;
      _ambient.stop();
    } else {
      if (!_started) {
        _intro.forward();
        _started = true;
      }
      if (!_ambient.isAnimating) _ambient.repeat();
    }
  }

  Future<void> _prepare() async {
    try {
      await widget.initialize?.call();
      if (!mounted) return;
      if (AppConfig.hasTenant) {
        final stillLive = await ApiService.instance.refreshEntitlement();
        if (mounted && !stillLive) await AppConfig.clearTenant();
      }
    } catch (error, stack) {
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: error,
          stack: stack,
          library: tr('app startup'),
        ),
      );
    } finally {
      _ready.complete();
    }
  }

  Future<void> _openNextScreen() async {
    await _ready.future;
    if (!mounted) return;
    final reduced = MediaQuery.disableAnimationsOf(context);
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        pageBuilder: (context, animation, secondaryAnimation) =>
            const SwinamkopaOnboardingScreen(),
        transitionDuration: Duration(milliseconds: reduced ? 0 : 300),
        transitionsBuilder: (context, animation, secondaryAnimation, child) =>
            FadeTransition(
              opacity: CurvedAnimation(
                parent: animation,
                curve: Curves.easeInOut,
              ),
              child: child,
            ),
      ),
    );
  }

  @override
  void dispose() {
    _next?.cancel();
    _intro.dispose();
    _ambient.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: SystemUiOverlayStyle.dark.copyWith(
      statusBarColor: Colors.transparent,
      systemNavigationBarColor: splashPaper,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
    child: Scaffold(
      backgroundColor: splashPaper,
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, -.16),
            radius: 1,
            colors: [Color(0xFFFFFDF8), splashPaper, Color(0xFFEEE9DD)],
            stops: [0, .68, 1],
          ),
        ),
        child: SafeArea(
          child: Semantics(
            label: tr('Svinamkopa. Loading your wedding space.'),
            liveRegion: true,
            child: ExcludeSemantics(
              child: AnimatedBuilder(
                animation: _animation,
                builder: (context, child) => SplashBrand(
                  intro: _intro.value,
                  motion: _ambient.value,
                  name: AppConfig.tenantName.trim(),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
