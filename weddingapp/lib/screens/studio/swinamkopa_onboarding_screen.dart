import 'package:flutter/foundation.dart'
    show LicenseRegistry, LicenseEntryWithLineBreaks;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'studio_auth_screen.dart';
import '../guest_entry_screen.dart';
import 'studio_dashboard_screen.dart';
import '../../config/studio_session.dart';

const _wine = Color(0xFF440E26);
const _cherry = Color(0xFFC41340);
const _pink = Color(0xFFFFB8CE);
const _ivory = Color(0xFFFFFAFB);
const _ink = Color(0xFF361324);
const _muted = Color(0xFF69505E);

const _slides = [
  (
    image: 'assets/marketing/onboarding-day.webp',
    alignment: Alignment(.65, 0),
    label: 'A SPACE THAT IS YOURS',
    title: 'Your day.',
    accent: 'Your own space.',
    description:
        'Bring your wedding details and favourite memories together in one beautiful, private place.',
    note: 'One celebration. One beautiful place.',
    icon: Icons.favorite_border_rounded,
  ),
  (
    image: 'assets/marketing/onboarding-guests.webp',
    alignment: Alignment.center,
    label: 'TOGETHER IS MORE BEAUTIFUL',
    title: 'Every guest.',
    accent: 'Every perspective.',
    description:
        'Share a link or wedding code. Let the people you love add their photos, videos and wishes.',
    note: 'An invitation to be part of your story.',
    icon: Icons.people_outline_rounded,
  ),
  (
    image: 'assets/marketing/onboarding-memories.webp',
    alignment: Alignment.center,
    label: 'MADE TO BE REMEMBERED',
    title: 'Little moments.',
    accent: 'Lasting memories.',
    description:
        'The happy tears. The dance-floor chaos. Keep the moments you saw, and all the ones you missed.',
    note: 'Your favourite day, always close.',
    icon: Icons.photo_library_outlined,
  ),
  (
    image: 'assets/marketing/onboarding-day.webp',
    alignment: Alignment(.85, 0),
    label: 'YOUR MOMENTS, FOREVER',
    title: 'Your story',
    accent: 'starts here.',
    description:
        'A beautiful home for your wedding memories. Made for you and the people who matter most.',
    note: 'Wedding Studio',
    icon: Icons.auto_awesome_outlined,
  ),
];

/// Marketing typography and colour stay local to onboarding; the wedding and
/// signed-in parts of the app keep their existing themes.
class SwinamkopaOnboardingScreen extends StatefulWidget {
  const SwinamkopaOnboardingScreen({super.key, this.welcome = false});
  final bool welcome;

  @override
  State<SwinamkopaOnboardingScreen> createState() => _OnboardingState();
}

class _OnboardingState extends State<SwinamkopaOnboardingScreen> {
  late int _page = widget.welcome ? 3 : 0;
  late final PageController _controller = PageController(initialPage: _page);
  bool _moving = false;
  bool _ready = false;
  static bool _licensesAdded = false;

  @override
  void initState() {
    super.initState();
    if (!_licensesAdded) {
      _licensesAdded = true;
      LicenseRegistry.addLicense(() async* {
        for (final family in ['Italiana', 'DMSans', 'PlayfairDisplay']) {
          yield LicenseEntryWithLineBreaks([
            family,
          ], await rootBundle.loadString('assets/fonts/$family-OFL.txt'));
        }
      });
    }
    _restore();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    if (prefs.getBool('swinamkopa_onboarded') == true) {
      _page = 3;
      if (_controller.hasClients) _controller.jumpToPage(3);
    }
    setState(() => _ready = true);
  }

  Future<void> _remember() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('swinamkopa_onboarded', true);
  }

  Future<void> _go(int page) async {
    if (_moving || !_ready) return;
    _moving = true;
    try {
      if (MediaQuery.disableAnimationsOf(context)) {
        _controller.jumpToPage(page);
      } else {
        await _controller.animateToPage(
          page,
          duration: const Duration(milliseconds: 520),
          curve: Curves.easeInOutCubic,
        );
      }
    } finally {
      _moving = false;
    }
  }

  void _auth(StudioAuthMode mode) => Navigator.push(
    context,
    MaterialPageRoute(builder: (_) => StudioAuthScreen(mode: mode)),
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.disableAnimationsOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: _ivory,
        systemNavigationBarIconBrightness: Brightness.dark,
      ),
      child: Theme(
        data: ThemeData(
          useMaterial3: true,
          fontFamily: 'DM Sans',
          scaffoldBackgroundColor: _ivory,
          colorScheme: ColorScheme.fromSeed(
            seedColor: _cherry,
            primary: _cherry,
            onPrimary: Colors.white,
            surface: _ivory,
            onSurface: _ink,
          ),
          textButtonTheme: TextButtonThemeData(
            style: TextButton.styleFrom(
              foregroundColor: _cherry,
              minimumSize: const Size(48, 48),
              textStyle: const TextStyle(
                fontFamily: 'DM Sans',
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
        child: Scaffold(
          backgroundColor: _wine,
          body: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: ColoredBox(
                color: _ivory,
                child: SafeArea(
                  top: false,
                  child: Column(
                    children: [
                      Expanded(
                        child: PageView.builder(
                          key: const ValueKey('onboarding-pages'),
                          controller: _controller,
                          itemCount: _slides.length,
                          onPageChanged: (page) {
                            setState(() => _page = page);
                            if (page == 3) _remember();
                          },
                          itemBuilder: (context, index) => _IntroPage(
                            index: index,
                            reduced: reduced,
                            onSkip: _ready ? () => _go(3) : null,
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(24, 6, 24, 14),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (_page < 3) ...[
                              Row(
                                children: [
                                  SizedBox(
                                    width: 88,
                                    child: _page > 0
                                        ? TextButton.icon(
                                            key: const ValueKey(
                                              'onboarding-back',
                                            ),
                                            onPressed: () => _go(_page - 1),
                                            icon: const Icon(
                                              Icons.arrow_back_rounded,
                                              size: 16,
                                            ),
                                            label: const Text('Back'),
                                            style: TextButton.styleFrom(
                                              padding: EdgeInsets.zero,
                                              alignment: Alignment.centerLeft,
                                            ),
                                          )
                                        : const SizedBox(height: 48),
                                  ),
                                  Expanded(
                                    child: Semantics(
                                      label: 'Step ${_page + 1} of 3',
                                      child: Row(
                                        mainAxisAlignment:
                                            MainAxisAlignment.center,
                                        children: List.generate(
                                          3,
                                          (index) => AnimatedContainer(
                                            duration: reduced
                                                ? Duration.zero
                                                : const Duration(
                                                    milliseconds: 350,
                                                  ),
                                            curve: Curves.easeOutCubic,
                                            width: index == _page ? 32 : 8,
                                            height: 5,
                                            margin: const EdgeInsets.symmetric(
                                              horizontal: 3,
                                            ),
                                            decoration: BoxDecoration(
                                              color: index == _page
                                                  ? _cherry
                                                  : const Color(0xFFE8CCD6),
                                              borderRadius:
                                                  BorderRadius.circular(6),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  SizedBox(
                                    width: 88,
                                    child: Text(
                                      '0${_page + 1} / 03',
                                      textAlign: TextAlign.right,
                                      style: const TextStyle(
                                        color: _muted,
                                        fontSize: 11,
                                        letterSpacing: 1.5,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              _PrimaryButton(
                                label: _page == 2 ? "Let's begin" : 'Next',
                                onPressed: _ready ? () => _go(_page + 1) : null,
                              ),
                            ] else ...[
                              _PrimaryButton(
                                label: StudioSession.isSignedIn
                                    ? 'Open my home'
                                    : 'Create an account',
                                onPressed: StudioSession.isSignedIn
                                    ? () => Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const StudioDashboardScreen(),
                                        ),
                                      )
                                    : () => _auth(StudioAuthMode.signup),
                              ),
                              const SizedBox(height: 10),
                              OutlinedButton.icon(
                                onPressed: () => Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => const GuestEntryScreen(),
                                  ),
                                ),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: _cherry,
                                  side: const BorderSide(
                                    color: Color(0xFFEDCBD7),
                                  ),
                                  minimumSize: const Size(double.infinity, 52),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(30),
                                  ),
                                ),
                                icon: const Icon(
                                  Icons.people_outline_rounded,
                                  size: 20,
                                ),
                                label: const Text(
                                  'Guest',
                                  style: TextStyle(fontWeight: FontWeight.w600),
                                ),
                              ),
                              const SizedBox(height: 8),
                              TextButton(
                                onPressed: StudioSession.isSignedIn
                                    ? () => _go(0)
                                    : () => _auth(StudioAuthMode.login),
                                child: Text(
                                  StudioSession.isSignedIn
                                      ? 'View introduction'
                                      : 'Already have an account? Sign in',
                                ),
                              ),
                            ],
                          ],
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

class _IntroPage extends StatelessWidget {
  const _IntroPage({
    required this.index,
    required this.reduced,
    required this.onSkip,
  });
  final int index;
  final bool reduced;
  final VoidCallback? onSkip;

  @override
  Widget build(BuildContext context) {
    final slide = _slides[index];
    return LayoutBuilder(
      builder: (context, constraints) {
        final photoHeight = (constraints.maxHeight * .61).clamp(270.0, 510.0);
        final horizontal = constraints.maxWidth < 350 ? 24.0 : 30.0;
        final titleSize = constraints.maxWidth < 350 ? 34.0 : 40.0;
        return SingleChildScrollView(
          key: PageStorageKey('onboarding-slide-$index'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                height: photoHeight,
                child: ClipRect(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      TweenAnimationBuilder<double>(
                        tween: Tween(begin: reduced ? 1 : 1.055, end: 1),
                        duration: reduced
                            ? Duration.zero
                            : const Duration(milliseconds: 1600),
                        curve: Curves.easeOutCubic,
                        builder: (context, scale, child) =>
                            Transform.scale(scale: scale, child: child),
                        child: Image.asset(
                          slide.image,
                          fit: BoxFit.cover,
                          alignment: slide.alignment,
                          excludeFromSemantics: true,
                          errorBuilder: (_, _, _) =>
                              const ColoredBox(color: _wine),
                        ),
                      ),
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [
                              Color(0xC9440E26),
                              Color(0x08440E26),
                              Color(0xB3440E26),
                            ],
                            stops: [0, .46, 1],
                          ),
                        ),
                      ),
                      Positioned(
                        top: MediaQuery.paddingOf(context).top + 14,
                        left: 24,
                        right: 16,
                        child: Row(
                          children: [
                            const Expanded(
                              child: Align(
                                alignment: Alignment.centerLeft,
                                child: FittedBox(
                                  fit: BoxFit.scaleDown,
                                  child: _Brand(),
                                ),
                              ),
                            ),
                            if (index < 3)
                              TextButton(
                                key: ValueKey('onboarding-skip-$index'),
                                onPressed: onSkip,
                                style: TextButton.styleFrom(
                                  foregroundColor: Colors.white,
                                  backgroundColor: Colors.white.withValues(
                                    alpha: .1,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 18,
                                  ),
                                ),
                                child: const Text('Skip'),
                              ),
                          ],
                        ),
                      ),
                      Positioned(
                        left: horizontal,
                        right: horizontal,
                        bottom: 38,
                        child: Row(
                          children: [
                            Icon(slide.icon, color: _pink, size: 18),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                slide.note,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11,
                                  height: 1.5,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Positioned(
                        left: 0,
                        right: 0,
                        bottom: -1,
                        height: 20,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            color: _ivory,
                            borderRadius: BorderRadius.vertical(
                              top: Radius.circular(24),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: EdgeInsets.fromLTRB(horizontal, 20, horizontal, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      slide.label,
                      style: const TextStyle(
                        color: _cherry,
                        fontSize: 9,
                        letterSpacing: 2.1,
                        fontWeight: FontWeight.w600,
                        height: 1.6,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Semantics(
                      header: true,
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(text: '${slide.title}\n'),
                            TextSpan(
                              text: slide.accent,
                              style: const TextStyle(
                                color: _cherry,
                                fontStyle: FontStyle.italic,
                              ),
                            ),
                          ],
                        ),
                        style: TextStyle(
                          fontFamily: 'Playfair Display',
                          fontSize: titleSize,
                          fontWeight: FontWeight.w700,
                          fontVariations: const [FontVariation('wght', 700)],
                          height: 1.08,
                          letterSpacing: -.85,
                          color: _ink,
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      slide.description,
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.75,
                        color: _muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Wedding Studio. Your moments, forever.',
    excludeSemantics: true,
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 36,
          height: 36,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            color: _ivory,
            shape: BoxShape.circle,
          ),
          child: const Text(
            'W',
            style: TextStyle(
              fontFamily: 'Italiana',
              color: _cherry,
              fontSize: 25,
            ),
          ),
        ),
        const SizedBox(width: 10),
        const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Wedding Studio',
              style: TextStyle(
                fontFamily: 'Italiana',
                color: Colors.white,
                fontSize: 21,
                height: 1.1,
              ),
            ),
            SizedBox(height: 3),
            Text(
              'YOUR MOMENTS, FOREVER',
              style: TextStyle(
                color: _pink,
                fontSize: 6.5,
                letterSpacing: 1.05,
              ),
            ),
          ],
        ),
      ],
    ),
  );
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton({required this.label, required this.onPressed});
  final String label;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    child: FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: _cherry,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(54),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(
          fontFamily: 'DM Sans',
          fontWeight: FontWeight.w600,
          fontSize: 14,
        ),
      ),
      child: Row(
        children: [
          const SizedBox(width: 28),
          Expanded(child: Text(label, textAlign: TextAlign.center)),
          const SizedBox(width: 10),
          const Icon(Icons.arrow_forward_rounded, size: 18),
        ],
      ),
    ),
  );
}
