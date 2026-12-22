import '../../widgets/studio/organizer_pricing.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../config/studio_session.dart';
import '../../services/platform_api.dart';
import '../../theme/studio_theme.dart';
import '../../widgets/server_settings_dialog.dart';
import '../../widgets/studio/studio_widgets.dart';
import '../../config/app_config.dart';
import '../../config/guest_session.dart';
import '../../models/wedding_models.dart';
import '../admin_dashboard_screen.dart';
import '../home_screen.dart';
import '../join_wedding_screen.dart';
import '../login_screen.dart';
import 'studio_auth_screen.dart';
import 'studio_checkout_screen.dart';
import 'studio_dashboard_screen.dart';
import '../../widgets/animated_emoji.dart';
import '../../l10n/i18n.dart';

/// The shop window — the first thing a fresh install opens onto.
///
/// This is the app's copy of the website's landing page, and it exists so that
/// somebody who never visits the website is not a second-class customer: they
/// can read what the product is, see what it costs, sign up and pay without
/// leaving the app. Same sections in the same order, same words, same palette;
/// laid out in one column because a phone is the small end of the page's own
/// responsive range rather than a different design.
///
/// The guest route out of here matters as much as the selling: most people who
/// install this app were handed a wedding code, not a sales pitch, and the
/// band under the hero is how they get to their wedding in one tap.
class StudioLandingScreen extends StatefulWidget {
  const StudioLandingScreen({super.key, this.pricingOnly = false, this.api});
  final PlatformApi? api;
  final bool pricingOnly;

  @override
  State<StudioLandingScreen> createState() => _StudioLandingScreenState();
}

class _StudioLandingScreenState extends State<StudioLandingScreen> {
  final ScrollController _scroll = ScrollController();
  final GlobalKey _packagesKey = GlobalKey();

  PlatformApi get _api => widget.api ?? PlatformApi.instance;

  MarketingPhotos _photos = const MarketingPhotos.bundled();
  List<Plan> _plans = const [];
  String _cycle = 'monthly';
  String _audience = 'couples';
  String? _plansError;
  bool _loadingPlans = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    // The pictures and the prices are asked for together; neither blocks the
    // page, which is already painted from the bundled copies by now.
    final overrides = await _api.marketingImages();
    if (mounted && overrides.isNotEmpty) {
      setState(() => _photos = MarketingPhotos(overrides));
    }
    try {
      final plans = await _api.plans();
      if (!mounted) return;
      setState(() {
        _plans = plans;
        _loadingPlans = false;
        _plansError = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingPlans = false;
        _plansError = error is StudioException
            ? error.message
            : tr('Packages could not be loaded. Pull down to try again.');
      });
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _scrollToPackages() {
    final context = _packagesKey.currentContext;
    if (context == null) {
      Navigator.push(
        this.context,
        MaterialPageRoute(
          builder: (_) => const StudioLandingScreen(pricingOnly: true),
        ),
      );
      return;
    }
    Scrollable.ensureVisible(
      context,
      duration: const Duration(milliseconds: 480),
      curve: Curves.easeOutCubic,
      alignment: 0.02,
    );
  }

  /// Where the "get started" actions go.
  ///
  /// Signed in, straight to the dashboard; signed out, to create an account.
  /// Same rule as the website, so a customer who did half of this in a browser
  /// is not made to start again.
  void _getStarted() {
    if (StudioSession.isSignedIn) {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const StudioDashboardScreen()),
      );
      return;
    }
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => const StudioAuthScreen(mode: StudioAuthMode.signup),
      ),
    );
  }

  void _openSignIn() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => const StudioAuthScreen(mode: StudioAuthMode.login),
      ),
    );
  }

  /// Picking a package. An account has to exist before there is anything to
  /// bill, so a signed-out buyer creates one first and is carried straight on
  /// to the same checkout rather than dropped back at the price list.
  Future<void> _choose(Plan plan) async {
    if (!StudioSession.isSignedIn) {
      final signedIn = await Navigator.push<bool>(
        context,
        MaterialPageRoute(
          builder: (_) => StudioAuthScreen(
            mode: StudioAuthMode.signup,
            reason: trArgs('Create your account to continue with {0}.', [plan.name]),
          ),
        ),
      );
      if (signedIn != true || !mounted) return;
    }
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => StudioCheckoutScreen(plan: plan, cycle: _cycle),
      ),
    );
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: StudioTheme.themeData,
      child: Scaffold(
        backgroundColor: StudioColors.paper,
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              _header(),
              Expanded(
                child: RefreshIndicator(
                  color: StudioColors.rose,
                  onRefresh: _load,
                  child: ListView(
                    controller: _scroll,
                    padding: EdgeInsets.zero,
                    children: [
                      if (!widget.pricingOnly) ...[
                        _hero(),
                        _guestBand(),
                        _howItWorks(),
                        _gallery(),
                      ],
                      if (AppConfig.externalPurchasesEnabled) _packages(),
                      if (!widget.pricingOnly) ...[
                        _testimonial(),
                        _faq(),
                        _closingCta(),
                      ],
                      _footer(),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- header --

  Widget _header() => Padding(
    padding: const EdgeInsets.fromLTRB(8, 8, 12, 8),
    child: Row(
      children: [
        if (widget.pricingOnly)
          IconButton(
            tooltip: tr('Back'),
            onPressed: () => Navigator.pop(context),
            icon: const Icon(Icons.arrow_back),
          ),
        Expanded(
          child: Tooltip(
            message: tr('Home'),
            child: InkWell(
              key: const ValueKey('pricing-home'),
              onTap: () => widget.pricingOnly
                  ? Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (_) => StudioLandingScreen(api: widget.api),
                      ),
                    )
                  : _scroll.animateTo(
                      0,
                      duration: const Duration(milliseconds: 300),
                      curve: Curves.easeOut,
                    ),
              child: const FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: StudioBrand(compact: true),
              ),
            ),
          ),
        ),
        ValueListenableBuilder<StudioUser?>(
          valueListenable: StudioSession.account,
          builder: (context, user, _) => IconButton(
            tooltip: user == null ? tr('Sign in') : tr('Your dashboard'),
            onPressed: user == null ? _openSignIn : _getStarted,
            icon: const Icon(Icons.account_circle_outlined),
          ),
        ),
      ],
    ),
  );

  // ------------------------------------------------------------------ hero --

  Widget _hero() {
    return Container(
      color: StudioColors.paper,
      padding: const EdgeInsets.only(top: 26, bottom: 34),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: studioGutter,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                StudioEyebrow(tr('For couples, families and friends')),
                const SizedBox(height: 14),
                StudioHeading(
                  tr('Turn Your\nSpecial Day into\n'),
                  accent: tr('Lasting Memories'),
                  size: 34,
                ),
                const SizedBox(height: 16),
                EmojiText(
                  tr('A simple and beautiful way to collect all your wedding moments from '
                  'your guests — photos, videos and messages, all in one private place. '
                  'No app, no hassle, just a code. ✨'),
                  style: StudioTheme.lede,
                ),
                const SizedBox(height: 22),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    ValueListenableBuilder<StudioUser?>(
                      valueListenable: StudioSession.account,
                      builder: (context, account, _) => StudioButton(
                        label: account == null
                            ? tr('Start free trial')
                            : tr('Go to my dashboard'),
                        icon: Icons.arrow_forward_rounded,
                        onPressed: _getStarted,
                      ),
                    ),
                    StudioButton(
                      label: tr('See packages'),
                      ghost: true,
                      onPressed: _scrollToPackages,
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 26),
          _heroArt(),
          const SizedBox(height: 26),
          Padding(padding: studioGutter, child: _promises()),
        ],
      ),
    );
  }

  Widget _heroArt() {
    return Padding(
      padding: studioGutter,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(StudioTheme.radius + 6),
        child: AspectRatio(
          aspectRatio: 4 / 3,
          child: Stack(
            fit: StackFit.expand,
            children: [
              StudioPhoto(photos: _photos, slot: 'hero'),
              // The script line sits over the photograph on the web too; the
              // scrim is what keeps it readable over a bright frame.
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomLeft,
                    end: Alignment.topRight,
                    colors: [Color(0x73000000), Color(0x00000000)],
                  ),
                ),
              ),
              Positioned(
                left: 18,
                bottom: 16,
                right: 18,
                child: Text(
                  tr('Real People\nReal Moments\nForever  ♥'),
                  style: TextStyle(
                    fontFamily: StudioTheme.display,
                    fontStyle: FontStyle.italic,
                    fontSize: 21,
                    height: 1.25,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                    shadows: [
                      Shadow(
                        color: Colors.black.withValues(alpha: 0.45),
                        blurRadius: 12,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _promises() {
    final promises = [
      (Icons.photo_camera_outlined, tr('Collect'), tr('Photos & Videos')),
      (Icons.verified_user_outlined, tr('Private'), tr('& Secure')),
      (Icons.group_outlined, tr('Easy for Guests'), tr('No App Needed')),
    ];
    return Column(
      children: promises.map((promise) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: StudioColors.blush,
                  shape: BoxShape.circle,
                ),
                child: Icon(promise.$1, size: 20, color: StudioColors.rose),
              ),
              const SizedBox(width: 13),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      promise.$2,
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                        color: StudioColors.ink,
                      ),
                    ),
                    Text(promise.$3, style: StudioTheme.small),
                  ],
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  // ------------------------------------------------------------ guest band --

  /// The way in for the people this app is mostly installed by.
  ///
  /// A guest with a code on their invitation has no interest in packages, and
  /// making them scroll a sales page to find the door would be the one way to
  /// get this wrong. It sits directly under the hero for that reason.
  ///
  /// Once this phone has joined a wedding the band becomes that wedding's
  /// front door — one tap, no code — which is what the invitation link does on
  /// the web. That is what lets the app open on the home page the way the
  /// website does without putting a sales page between a guest and the
  /// wedding they installed this for.
  Widget _guestBand() {
    final joined = AppConfig.hasTenant;
    final name = AppConfig.tenantName.trim();

    return Container(
      color: StudioColors.blush,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 20),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: StudioColors.paper,
              shape: BoxShape.circle,
            ),
            child: Icon(
              joined
                  ? Icons.favorite_border_rounded
                  : Icons.confirmation_number_outlined,
              size: 21,
              color: StudioColors.rose,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  joined
                      ? (name.isNotEmpty ? name : 'Your wedding')
                      : tr('Invited to a wedding?'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: StudioColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  joined
                      ? tr('You have joined this wedding on this phone.')
                      : tr('Enter the code from your invitation.'),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: StudioTheme.small,
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          StudioButton(
            label: joined ? tr('Open') : tr('Enter code'),
            ghost: !joined,
            onPressed: joined ? _openJoinedWedding : _openJoinWedding,
          ),
        ],
      ),
    );
  }

  void _openJoinWedding() {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const JoinWeddingScreen()),
    );
  }

  /// Straight into the wedding, and past the code screen when this phone has
  /// already been through it — the same promise the website's cookie makes.
  void _openJoinedWedding() {
    final guest = GuestSession.user;
    final Widget screen;
    if (guest == null) {
      screen = const LoginScreen();
    } else if (guest.role == UserRole.guest) {
      screen = const HomeScreen();
    } else {
      screen = AdminDashboardScreen(admin: guest);
    }
    Navigator.push(context, MaterialPageRoute(builder: (_) => screen));
  }

  // ----------------------------------------------------------- how it works --

  Widget _howItWorks() {
    final steps = [
      (
        '01',
        Icons.link_rounded,
        tr('Choose a Package'),
        tr('Pick the plan that fits your celebration.'),
      ),
      (
        '02',
        Icons.qr_code_2_rounded,
        tr('Get Your Guest Code'),
        tr('Share the unique code with your guests.'),
      ),
      (
        '03',
        Icons.image_outlined,
        tr('Guests Share Moments'),
        tr('They upload photos, videos and messages.'),
      ),
      (
        '04',
        Icons.favorite_border_rounded,
        tr('Relive Forever'),
        tr('View, download and cherish all your memories.'),
      ),
    ];

    return Container(
      width: double.infinity,
      color: StudioColors.blush2,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 44),
      child: Column(
        children: [
          StudioRuleTitle(
            tr('How It Works'),
            subtitle: tr('Get started in just a few simple steps. 👇'),
          ),
          const SizedBox(height: 30),
          ...steps.map(
            (step) => Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: StudioColors.paper,
                borderRadius: BorderRadius.circular(StudioTheme.radius),
                border: Border.all(color: StudioColors.line),
                boxShadow: StudioTheme.shadowSmall,
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Container(
                        width: 46,
                        height: 46,
                        alignment: Alignment.center,
                        decoration: const BoxDecoration(
                          color: StudioColors.blush,
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          step.$2,
                          size: 21,
                          color: StudioColors.rose,
                        ),
                      ),
                      Positioned(
                        top: -6,
                        left: -6,
                        child: Text(
                          step.$1,
                          style: TextStyle(
                            fontFamily: StudioTheme.display,
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: StudioColors.roseSoft,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          step.$3,
                          style: TextStyle(
                            fontFamily: StudioTheme.display,
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: StudioColors.ink,
                          ),
                        ),
                        const SizedBox(height: 5),
                        Text(step.$4, style: StudioTheme.body),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  // --------------------------------------------------------------- gallery --

  Widget _gallery() {
    // The same seven slots the page lists, in the same order.
    const tiles = [
      'ribbon-1',
      'ribbon-2',
      'detail',
      'ribbon-3',
      'ribbon-4',
      'ribbon-5',
      'venue',
    ];
    return Container(
      color: StudioColors.paper,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 44),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StudioHeading(tr('A Gallery\nFull of '), accent: tr('Love'), size: 32),
          const SizedBox(height: 14),
          EmojiText(
            tr('Every smile, every moment, every guest — all in one beautiful place. 📸'),
            style: StudioTheme.lede,
          ),
          const SizedBox(height: 14),
          // `.lp-textlink` — it goes where the page's does: to signing up.
          GestureDetector(
            onTap: _getStarted,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  tr('See example gallery'),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: StudioColors.rose,
                  ),
                ),
                SizedBox(width: 7),
                Icon(
                  Icons.arrow_forward_rounded,
                  size: 17,
                  color: StudioColors.rose,
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            children: tiles
                .map(
                  (slot) => ClipRRect(
                    borderRadius: BorderRadius.circular(
                      StudioTheme.radiusSmall,
                    ),
                    child: StudioPhoto(photos: _photos, slot: slot),
                  ),
                )
                .toList(),
          ),
        ],
      ),
    );
  }

  // -------------------------------------------------------------- packages --

  Widget _packages() {
    return Container(
      key: _packagesKey,
      width: double.infinity,
      color: StudioColors.surface2,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 44),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StudioEyebrow(tr('Packages')),
          const SizedBox(height: 12),
          StudioHeading(
            tr('Pick what you need. '),
            accent: tr('Change it whenever.'),
            size: 30,
          ),
          const SizedBox(height: 24),
          Wrap(
            spacing: 10,
            runSpacing: 8,
            children: [
              ChoiceChip(
                key: const ValueKey('pricing-couples'),
                label: Text(tr('For couples')),
                selected: _audience == 'couples',
                onSelected: (_) => setState(() => _audience = 'couples'),
              ),
              ChoiceChip(
                key: const ValueKey('pricing-organizers'),
                label: Text(tr('For organizers')),
                selected: _audience == 'organizers',
                onSelected: (_) => setState(() => _audience = 'organizers'),
              ),
            ],
          ),
          const SizedBox(height: 22),
          if (_audience == 'organizers')
            OrganizerPricing(api: widget.api)
          else ...[
            Center(
              child: StudioCycleToggle(
                cycle: _cycle,
                onChanged: (cycle) => setState(() => _cycle = cycle),
              ),
            ),
            const SizedBox(height: 26),
            if (_loadingPlans)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(
                  child: CircularProgressIndicator(
                    color: StudioColors.rose,
                    strokeWidth: 2.4,
                  ),
                ),
              )
            else if (_plansError != null) ...[
              StudioError(_plansError!, center: true),
              const SizedBox(height: 14),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  StudioButton(
                    label: tr('Try again'),
                    ghost: true,
                    onPressed: _load,
                  ),
                  // The usual cause of an unreachable backend on a test phone is
                  // a build pointed at the wrong host; release builds always use
                  // the live server, so only debug builds offer to change it.
                  if (kDebugMode) ...[
                    const SizedBox(width: 10),
                    StudioButton(
                      label: tr('Server settings'),
                      ghost: true,
                      onPressed: () => showServerSettingsDialog(context),
                    ),
                  ],
                ],
              ),
            ] else
              ..._plans.map(
                (plan) => Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: StudioPlanCard(
                    plan: plan,
                    cycle: _cycle,
                    onChoose: () => _choose(plan),
                  ),
                ),
              ),
            const SizedBox(height: 6),
            EmojiText(
              tr('Two days with everything switched on, and no card asked for. 🎁'),
              textAlign: TextAlign.center,
              style: StudioTheme.small,
            ),
          ],
        ],
      ),
    );
  }

  // ----------------------------------------------------------- testimonial --

  Widget _testimonial() {
    return Container(
      width: double.infinity,
      color: StudioColors.blush,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 44),
      child: Column(
        children: [
          ClipOval(
            child: SizedBox(
              width: 78,
              height: 78,
              child: StudioPhoto(photos: _photos, slot: 'ribbon-2'),
            ),
          ),
          const SizedBox(height: 16),
          const Icon(
            Icons.format_quote_rounded,
            size: 30,
            color: StudioColors.roseSoft,
          ),
          const SizedBox(height: 8),
          EmojiText(
            tr('It was so easy to use! All our guests shared amazing photos and videos. '
            'We’ll cherish these memories forever! 🥹💖'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: StudioTheme.display,
              fontSize: 19,
              height: 1.5,
              fontStyle: FontStyle.italic,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 16),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: tr('— Sara & Ali'),
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: StudioColors.ink,
                  ),
                ),
                TextSpan(
                  text: tr('  |  Married June 2026'),
                  style: TextStyle(color: StudioColors.muted),
                ),
              ],
            ),
            style: TextStyle(fontSize: 15),
          ),
        ],
      ),
    );
  }

  // ------------------------------------------------------------------- faq --

  Widget _faq() {
    final faqs = [
      (
        tr('Do guests need to install anything?'),
        tr('No. They open the link, type the four-digit code from your invitation, and they '
            'are in — on any phone, in any browser. This app works the same way.'),
      ),
      (
        tr('Who can see our photos?'),
        tr('Only people with your code. Nothing is public, nothing is indexed by search '
            'engines, and the code never opens your dashboard.'),
      ),
      (
        tr('Can we download everything afterwards?'),
        tr('Yes — every photo and video at full quality, whenever you like. The memories '
            'outlast the wedding and they stay yours.'),
      ),
      (
        tr('What if we change our minds about a package?'),
        tr('Change or cancel at any time from your dashboard. You are charged the new rate '
            'from the moment it starts.'),
      ),
      (
        tr('We organise weddings for a living — can we run several?'),
        tr('Yes. An organiser account keeps every client’s wedding in one console, each with '
            'its own site, code and package.'),
      ),
      (
        tr('Is there a free trial?'),
        tr('Two days with everything switched on, and no card asked for. Build the whole '
            'site before you decide.'),
      ),
    ];

    return Container(
      color: StudioColors.paper,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 44),
      child: Column(
        children: [
          StudioRuleTitle(
            tr('Questions'),
            subtitle: tr('The things couples ask us before they start. 💬'),
          ),
          const SizedBox(height: 22),
          ...faqs.map(
            (faq) => Theme(
              // The default divider would draw a line through a list that the
              // card borders already separate.
              data: StudioTheme.themeData.copyWith(
                dividerColor: Colors.transparent,
              ),
              child: Container(
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: StudioColors.blush2,
                  borderRadius: BorderRadius.circular(StudioTheme.radius),
                  border: Border.all(color: StudioColors.lineSoft),
                ),
                child: ExpansionTile(
                  iconColor: StudioColors.rose,
                  collapsedIconColor: StudioColors.muted,
                  tilePadding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 2,
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(18, 0, 18, 16),
                  expandedCrossAxisAlignment: CrossAxisAlignment.start,
                  title: Text(
                    faq.$1,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      height: 1.35,
                      color: StudioColors.ink,
                    ),
                  ),
                  children: [Text(faq.$2, style: StudioTheme.body)],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ------------------------------------------------------------------- cta --

  Widget _closingCta() {
    final points = [
      (Icons.photo_camera_outlined, tr('Photos & Videos')),
      (Icons.lock_outline_rounded, tr('Private & Secure')),
      (Icons.all_inclusive_rounded, tr('Yours Forever')),
    ];

    return SizedBox(
      width: double.infinity,
      child: Stack(
        children: [
          Positioned.fill(
            child: StudioPhoto(photos: _photos, slot: 'closing'),
          ),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xD920261E), Color(0xF220261E)],
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 46),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                StudioHeading(
                  tr('Ready to Collect Your\nWedding Memories?'),
                  size: 29,
                  color: Colors.white,
                ),
                const SizedBox(height: 14),
                EmojiText(
                  tr('Join thousands of couples who are keeping their special day alive forever. 💍'),
                  style: StudioTheme.lede.copyWith(
                    color: Colors.white.withValues(alpha: 0.86),
                  ),
                ),
                const SizedBox(height: 22),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    ValueListenableBuilder<StudioUser?>(
                      valueListenable: StudioSession.account,
                      builder: (context, account, _) => StudioButton(
                        label: account == null
                            ? tr('Start free trial')
                            : tr('Go to my dashboard'),
                        icon: Icons.arrow_forward_rounded,
                        onPressed: _getStarted,
                      ),
                    ),
                    StudioButton(
                      label: tr('View packages'),
                      ghost: true,
                      onPhoto: true,
                      onPressed: _scrollToPackages,
                    ),
                  ],
                ),
                const SizedBox(height: 26),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 16,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(StudioTheme.radius),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.22),
                    ),
                  ),
                  child: Column(
                    children: points.map((point) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 7),
                        child: Row(
                          children: [
                            Icon(
                              point.$1,
                              size: 19,
                              color: StudioColors.roseSoft,
                            ),
                            const SizedBox(width: 12),
                            Text(
                              point.$2,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w600,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ---------------------------------------------------------------- footer --

  Widget _footer() {
    return Container(
      width: double.infinity,
      color: StudioColors.paper,
      padding: const EdgeInsets.fromLTRB(22, 32, 22, 34),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          const FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: StudioBrand(),
          ),
          const SizedBox(height: 18),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 18,
            children: const [
              Icon(
                Icons.camera_alt_outlined,
                size: 19,
                color: StudioColors.roseSoft,
              ),
              Icon(
                Icons.facebook_outlined,
                size: 19,
                color: StudioColors.roseSoft,
              ),
              Icon(
                Icons.play_circle_outline,
                size: 19,
                color: StudioColors.roseSoft,
              ),
            ],
          ),
          const SizedBox(height: 18),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: tr('Made with ')),
                TextSpan(
                  text: '♥',
                  style: TextStyle(
                    color: StudioColors.rose,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                TextSpan(text: tr('\nfor beautiful stories')),
              ],
            ),
            textAlign: TextAlign.center,
            style: StudioTheme.small,
          ),
        ],
      ),
    );
  }
}
