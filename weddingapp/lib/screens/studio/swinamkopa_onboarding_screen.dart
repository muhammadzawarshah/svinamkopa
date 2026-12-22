import 'studio_landing_screen.dart';
import 'package:flutter/foundation.dart'
    show LicenseRegistry, LicenseEntryWithLineBreaks;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'studio_auth_screen.dart';
import '../guest_entry_screen.dart';
import 'studio_dashboard_screen.dart';
import '../../config/app_config.dart';
import '../../config/studio_session.dart';
import '../../widgets/studio/studio_widgets.dart';
import '../../l10n/i18n.dart';
import '../../widgets/language_toggle.dart';

const _wine = Color(0xFF3E4832);
const _cherry = Color(0xFF60664F);
const _ivory = Color(0xFFFCFAF6);
const _ink = Color(0xFF34463A);
const _muted = Color(0xFF5C5F55);

// A getter, not a field, so the text follows a language switch.
List<
  ({
    String image,
    Alignment alignment,
    String label,
    String title,
    String accent,
    String description,
  })
>
get _slides => [
  (
    image: 'assets/marketing/onboarding-day.webp',
    alignment: Alignment(.65, 0),
    label: tr('MADE FOR YOUR DAY'),
    title: tr('Your day.'),
    accent: tr('Your own space.'),
    description:
        tr('Plan your celebration and keep every detail in one beautiful place.'),
  ),
  (
    image: 'assets/marketing/onboarding-guests.webp',
    alignment: Alignment.center,
    label: tr('EVERYONE, TOGETHER'),
    title: tr('Every guest.'),
    accent: tr('Every perspective.'),
    description:
        tr('Invite the people you love to share the moments you might otherwise miss.'),
  ),
  (
    image: 'assets/marketing/onboarding-memories.webp',
    alignment: Alignment.center,
    label: tr('MEMORIES THAT STAY'),
    title: tr('Little moments.'),
    accent: tr('Lasting memories.'),
    description:
        tr('Keep your favourite photos, videos and wishes together, long after the day.'),
  ),
  (
    image: 'assets/marketing/onboarding-day.webp',
    alignment: Alignment(.75, 0),
    label: tr('WELCOME TO SVINAMKOPA'),
    title: tr('Your story'),
    accent: tr('starts here.'),
    description:
        tr('A beautiful home for your wedding and everyone celebrating with you.'),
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

  Widget _footer(bool reduced) => Container(
    color: _ivory,
    padding: EdgeInsets.fromLTRB(
      28,
      4,
      28,
      16 + MediaQuery.paddingOf(context).bottom,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (_page < 3) ...[
          Row(
            children: [
              SizedBox(
                width: 48,
                height: 44,
                child: _page > 0
                    ? IconButton(
                        key: const ValueKey('onboarding-back'),
                        tooltip: tr('Back'),
                        onPressed: () => _go(_page - 1),
                        alignment: Alignment.centerLeft,
                        padding: EdgeInsets.zero,
                        icon: const Icon(Icons.arrow_back_rounded, size: 21),
                        color: _ink,
                      )
                    : null,
              ),
              Expanded(
                child: Semantics(
                  label: trArgs('Step {0} of 3', [_page + 1]),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(
                      3,
                      (index) => AnimatedContainer(
                        duration: reduced
                            ? Duration.zero
                            : const Duration(milliseconds: 240),
                        width: index == _page ? 26 : 6,
                        height: 6,
                        margin: const EdgeInsets.symmetric(horizontal: 4),
                        decoration: BoxDecoration(
                          color: index == _page
                              ? _wine
                              : const Color(0xFFD9DDD2),
                          borderRadius: BorderRadius.circular(6),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              SizedBox(
                width: 64,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerRight,
                  child: Text(
                    '0${_page + 1} / 03',
                    style: const TextStyle(
                      fontSize: 12.5,
                      letterSpacing: 1.5,
                      color: _muted,
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _PrimaryButton(
            label: _page == 2 ? tr("Let's begin") : tr('Next'),
            onPressed: _ready ? () => _go(_page + 1) : null,
          ),
        ] else ...[
          _PrimaryButton(
            label: StudioSession.isSignedIn
                ? tr('Open my home')
                : tr('Create an account'),
            onPressed: !_ready
                ? null
                : StudioSession.isSignedIn
                ? () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const StudioDashboardScreen(),
                    ),
                  )
                : () => _auth(StudioAuthMode.signup),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const GuestEntryScreen()),
              ),
              style: OutlinedButton.styleFrom(
                foregroundColor: _wine,
                minimumSize: const Size(double.infinity, 52),
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 13,
                ),
                side: const BorderSide(color: Color(0xFFD9DDD2)),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
              icon: const Icon(Icons.people_outline_rounded, size: 20),
              label: Text(
                tr('Guest'),
                style: TextStyle(fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 4),
          TextButton(
            onPressed: StudioSession.isSignedIn
                ? () => _go(0)
                : () => _auth(StudioAuthMode.login),
            child: Text(
              StudioSession.isSignedIn
                  ? tr('View introduction')
                  : tr('Already have an account? Sign in'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, height: 1.4),
            ),
          ),
        ],
      ],
    ),
  );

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
          fontFamily: 'Karla',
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
              foregroundColor: _ivory,
              minimumSize: const Size(48, 44),
              textStyle: const TextStyle(
                fontFamily: 'Karla',
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
        child: Scaffold(
          backgroundColor: _wine,
          body: Stack(
            fit: StackFit.expand,
            children: [
              _PhotoBackdrop(index: _page, reduced: reduced),
              SafeArea(
                bottom: false,
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 560),
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final content = Column(
                          children: [
                            Padding(
                              padding: const EdgeInsets.fromLTRB(
                                24,
                                10,
                                18,
                                10,
                              ),
                              child: SizedBox(
                                height: 44,
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: RepaintBoundary(
                                        key: ValueKey('intro-brand-$_page'),
                                        child: const _Brand(),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    // The language switch and Skip/Packages
                                    // shrink together on a small phone with
                                    // large text instead of overflowing.
                                    Flexible(
                                      child: FittedBox(
                                        fit: BoxFit.scaleDown,
                                        alignment: Alignment.centerRight,
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                    const LanguageToggle(light: true),
                                    if (_page < 3) ...[
                                      const SizedBox(width: 14),
                                      TextButton(
                                        key: ValueKey('onboarding-skip-$_page'),
                                        onPressed: _ready ? () => _go(3) : null,
                                        child: Text(
                                          tr('Skip'),
                                          style: TextStyle(fontSize: 14.5),
                                        ),
                                      ),
                                      ] else if (AppConfig
                                          .externalPurchasesEnabled)
                                        TextButton(
                                        key: const ValueKey(
                                          'onboarding-packages',
                                        ),
                                        onPressed: () => Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                const StudioLandingScreen(
                                                  pricingOnly: true,
                                                ),
                                          ),
                                        ),
                                        child: Text(
                                          tr('Packages'),
                                          style: TextStyle(fontSize: 14.5),
                                        ),
                                      ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            Expanded(
                              child: PageView.builder(
                                key: const ValueKey('onboarding-pages'),
                                controller: _controller,
                                itemCount: _slides.length,
                                onPageChanged: (page) {
                                  setState(() => _page = page);
                                  if (page == 3) _remember();
                                },
                                itemBuilder: (context, index) =>
                                    _IntroPage(index: index, reduced: reduced),
                              ),
                            ),
                            Theme(
                              data: Theme.of(context).copyWith(
                                textButtonTheme: TextButtonThemeData(
                                  style: TextButton.styleFrom(
                                    foregroundColor: _wine,
                                  ),
                                ),
                              ),
                              child: _footer(reduced),
                            ),
                          ],
                        );
                        if (constraints.maxHeight < 420) {
                          return SingleChildScrollView(
                            child: SizedBox(height: 680, child: content),
                          );
                        }
                        return content;
                      },
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Photography stays behind the entire journey, including the safe areas.
class _PhotoBackdrop extends StatelessWidget {
  const _PhotoBackdrop({required this.index, required this.reduced});
  final int index;
  final bool reduced;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: Stack(
      fit: StackFit.expand,
      children: [
        AnimatedSwitcher(
          duration: reduced ? Duration.zero : const Duration(milliseconds: 650),
          child: SizedBox.expand(
            key: ValueKey(index),
            child: Image.asset(
              _slides[index].image,
              fit: BoxFit.cover,
              alignment: _slides[index].alignment,
              excludeFromSemantics: true,
              errorBuilder: (_, _, _) => const ColoredBox(color: _wine),
            ),
          ),
        ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Color(0x6618251F),
                Color(0x0518251F),
                Color(0x0518251F),
                Color(0x3318251F),
                Color(0x6618251F),
              ],
              stops: [0, .25, .42, .72, 1],
            ),
          ),
        ),
      ],
    ),
  );
}

class _IntroPage extends StatelessWidget {
  const _IntroPage({required this.index, required this.reduced});
  final int index;
  final bool reduced;
  @override
  Widget build(BuildContext context) {
    final slide = _slides[index];
    return LayoutBuilder(
      builder: (context, constraints) {
        final narrow = constraints.maxWidth < 350;
        return SingleChildScrollView(
          key: PageStorageKey('onboarding-slide-$index'),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.end,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  decoration: const BoxDecoration(
                    color: _ivory,
                    borderRadius: BorderRadius.vertical(
                      top: Radius.circular(32),
                    ),
                  ),
                  padding: const EdgeInsets.fromLTRB(28, 28, 28, 18),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          const SizedBox(
                            width: 26,
                            child: Divider(
                              color: Color(0xFFA3936C),
                              thickness: 1,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              slide.label,
                              style: const TextStyle(
                                fontSize: 11,
                                letterSpacing: 2.1,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF8C7F60),
                                height: 1.5,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 18),
                      Semantics(
                        header: true,
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(text: '${slide.title}\n'),
                              TextSpan(
                                text: slide.accent,
                                style: const TextStyle(
                                  fontStyle: FontStyle.italic,
                                  color: _cherry,
                                ),
                              ),
                            ],
                          ),
                          style: TextStyle(
                            fontFamily: 'Cormorant Garamond',
                            fontSize: narrow ? 34 : 42,
                            fontWeight: FontWeight.w500,
                            height: 1.04,
                            letterSpacing: -1,
                            color: _ink,
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      Text(
                        slide.description,
                        style: const TextStyle(
                          fontSize: 14,
                          height: 1.65,
                          color: _muted,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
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
    label: tr('Svinamkopa. Wedding Studio.'),
    excludeSemantics: true,
    child: Row(
      children: [
        const StudioSeal(size: 34),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            'Svinamkopa',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textScaler: MediaQuery.textScalerOf(
              context,
            ).clamp(maxScaleFactor: 1.3),
            style: const TextStyle(
              fontFamily: 'Cormorant Garamond',
              fontSize: 26,
              fontWeight: FontWeight.w600,
              color: _ivory,
              height: 1.1,
            ),
          ),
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
        backgroundColor: _wine,
        foregroundColor: _ivory,
        minimumSize: const Size(double.infinity, 56),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
      ),
      child: Row(
        children: [
          const SizedBox(width: 20),
          Expanded(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 15,
                height: 1.25,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          const Icon(Icons.arrow_forward_rounded, size: 20),
        ],
      ),
    ),
  );
}
