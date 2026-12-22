import 'organizer_workspace.dart';
import '../../config/workspace_access.dart';
import 'workspace_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../config/app_config.dart';
import '../../config/legal_links.dart';
import '../../config/studio_session.dart';
import '../../services/platform_api.dart';
import '../../services/push_service.dart';
import '../../widgets/studio/customer_data_card.dart';
import '../../widgets/studio/admin_policy_panel.dart';
import '../../widgets/studio/studio_home_widgets.dart';
import '../../widgets/studio/studio_widgets.dart';
import '../admin_dashboard_screen.dart';
import '../home_screen.dart';
import '../login_screen.dart';
import '../../models/wedding_models.dart';
import '../../services/api_service.dart';
import 'notifications_screen.dart';
import 'team_messages_screen.dart';
import 'studio_checkout_screen.dart';
import 'studio_landing_screen.dart';
import '../../widgets/animated_emoji.dart';
import '../../l10n/i18n.dart';
import '../../widgets/language_toggle.dart';
import '../../widgets/studio/organizer_plans.dart';

/// What a customer owns: their wedding, its guest code, and its package.
///
/// The counterpart of the website's dashboard, and the reason the app can be
/// somebody's only way in. Everything a couple has to do after paying is here
/// — read the code they hand to their guests, change or cancel the package,
/// and step across into the wedding app itself.
class StudioDashboardScreen extends StatefulWidget {
  const StudioDashboardScreen({super.key});

  @override
  State<StudioDashboardScreen> createState() => _StudioDashboardScreenState();
}

class _StudioDashboardScreenState extends State<StudioDashboardScreen> {
  StudioAccount? _account;
  List<Plan> _plans = const [];
  List<Wedding> _weddings = const [];
  List<Payment> _payments = const [];
  String _cycle = 'monthly';

  /// A paid customer's package list stays folded until they ask to change.
  bool _showPlans = false;
  bool _welcomeShown = false;
  String? _error;
  bool _loading = true;

  bool get _trialLocked => _account?.dashboardAccess?.locked == true;

  bool get _isOrganizerOwner =>
      (_account?.user ?? StudioSession.user)?.role == 'organizer_owner';

  bool get _isOrganizer =>
      _account?.user.isOrganizer ?? StudioSession.user?.isOrganizer ?? false;

  @override
  void initState() {
    super.initState();
    if (!platformWorkspaceRoles.contains(StudioSession.user?.role)) _load();
    // Asks for notification permission once the customer is in, not on the
    // storefront — and registers this phone for their storage and package alerts.
    PushService.instance.start();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final account = await PlatformApi.instance.me();
      final locked = account.dashboardAccess?.locked == true;
      final plans = await PlatformApi.instance.plans();
      final weddings = account.user.isOrganizer && !locked
          ? await PlatformApi.instance.weddings()
          : const <Wedding>[];
      // Receipts are a nicety, not a reason to fail the whole screen.
      final payments = locked
          ? const <Payment>[]
          : await PlatformApi.instance.payments().catchError(
              (_) => const <Payment>[],
            );

      if (!locked) PushService.instance.refreshUnread();

      if (!mounted) return;
      setState(() {
        _account = account;
        _plans = plans;
        _weddings = weddings;
        _payments = payments;
        _cycle = account.entitlement?.billingCycle ?? 'monthly';
        _loading = false;
      });

      final access = account.dashboardAccess;
      if (access != null && access.showWelcome && !_welcomeShown) {
        _welcomeShown = true;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _showTrialWelcomeDialog(access);
        });
      }
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = error is StudioException
            ? error.message
            : tr('Your account could not be loaded. Pull down to try again.');
      });
    }
  }

  /// Signs out to the storefront, clearing the stack behind it.
  ///
  /// Not a pop: a customer who was already signed in when the app launched
  /// opened straight onto this screen, and popping the only route on the stack
  /// leaves them looking at nothing.
  Future<void> _signOut() async {
    await PushService.instance.stop();
    await StudioSession.clear();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const StudioLandingScreen()),
      (route) => false,
    );
  }

  /// Account deletion (App Store guideline 5.1.1(v)): explains what goes,
  /// asks for the password, and signs out once the server has deleted it.
  Future<void> _confirmDeleteAccount() async {
    final role = (_account?.user ?? StudioSession.user)?.role;
    final consequence = role == 'owner'
        ? tr('Your wedding, its website, guest photos, videos and comments, and all guest logins will be deleted with it.')
        : tr('Your login and personal details will be deleted. Weddings you helped build stay available to their couples.');
    final password = await showDialog<String>(
      context: context,
      builder: (_) => _DeleteAccountDialog(consequence: consequence),
    );
    if (password == null || !mounted) return;
    try {
      await PlatformApi.instance.deleteAccount(password);
    } on StudioException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message)));
      return;
    }
    if (!mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    await _signOut();
    messenger.showSnackBar(
      SnackBar(content: Text(tr('Your account has been deleted.'))),
    );
  }

  Future<void> _openNotifications() async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const NotificationsScreen()),
    );
    // A storage or expiry notice usually leads to a package change.
    if (mounted) _load();
  }

  /// Steps across into the wedding this account owns or organises.
  ///
  /// No code is asked for: the organiser or couple is already signed in and
  /// the server knows which weddings they may open, so their session is
  /// exchanged for the wedding's own (as the website does) and they land on
  /// the wedding settings. The code screen is only the fallback for when that
  /// exchange cannot be made (offline, or no login on this wedding).
  Future<void> _openWeddingApp(
    String slug,
    String name,
    List<String> features,
  ) async {
    if (_opening) return;
    setState(() => _opening = true);
    try {
      await AppConfig.setTenant(slug, name: name, features: features);
      final token = StudioSession.token;
      final admin = token == null
          ? null
          : await ApiService.instance.siteSession(token);
      if (!mounted) return;
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => admin == null
              ? const LoginScreen()
              : admin.role == UserRole.guest
              ? const HomeScreen()
              : AdminDashboardScreen(admin: admin),
        ),
      );
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  /// True while a wedding is being opened, so a double tap opens it once.
  bool _opening = false;

  Future<void> _choose(Plan plan) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => StudioCheckoutScreen(plan: plan, cycle: _cycle),
      ),
    );
    if (mounted) _load();
  }

  Future<void> _cancel() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: HomeColors.paper,
        title: Text(tr('Cancel this package?')),
        content: Text(
          tr('Your package keeps working until the period you have already paid for '
          'runs out. Nothing is deleted.'),
          style: HomeTheme.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(tr('Keep it')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: HomeColors.red),
            child: Text(tr('Cancel package')),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await PlatformApi.instance.cancelSubscription();
      if (!mounted) return;
      await _load();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error is StudioException
            ? error.message
            : tr('The package could not be cancelled.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (platformWorkspaceRoles.contains(StudioSession.user?.role)) {
      return const WorkspaceScreen();
    }
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(
        statusBarColor: HomeColors.surface2,
        systemNavigationBarColor: HomeColors.surface2,
        systemNavigationBarIconBrightness: Brightness.dark,
      ),
      child: Theme(
        data: HomeTheme.themeData,
        child: Scaffold(
          drawer: _trialLocked ? null : const WorkspaceDrawer(),
          backgroundColor: HomeColors.surface2,
          appBar: AppBar(
            backgroundColor: HomeColors.surface2,
            surfaceTintColor: Colors.transparent,
            foregroundColor: HomeColors.ink,
            elevation: 0,
            toolbarHeight: 76,
            titleSpacing: 8,
            title: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const StudioSeal(size: 34),
                  const SizedBox(width: 10),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Svinamkopa',
                        style: TextStyle(
                          fontFamily: 'Italiana',
                          fontSize: 22,
                          color: HomeColors.ink,
                        ),
                      ),
                      Text(
                        tr('YOUR MOMENTS, FOREVER'),
                        style: TextStyle(
                          fontSize: 8,
                          letterSpacing: 1.2,
                          color: HomeColors.muted,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            actions: [
              if (_isOrganizer)
                IconButton(
                  tooltip: tr('Team messages'),
                  icon: const Icon(Icons.chat_bubble_outline_rounded),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const TeamMessagesScreen(),
                    ),
                  ),
                ),
              ValueListenableBuilder<int>(
                valueListenable: PushService.instance.unread,
                builder: (context, unread, _) => IconButton(
                  tooltip: unread > 0
                      ? trArgs('Notifications, {0} unread', [unread])
                      : tr('Notifications'),
                  onPressed: _openNotifications,
                  icon: Badge(
                    isLabelVisible: unread > 0,
                    label: Text(unread > 99 ? '99+' : '$unread'),
                    backgroundColor: HomeColors.red,
                    child: const Icon(Icons.notifications_none_rounded),
                  ),
                ),
              ),
              const LanguageMenuButton(),
              PopupMenuButton<String>(
                tooltip: tr('Account menu'),
                icon: const Icon(Icons.more_horiz_rounded),
                onSelected: (value) => switch (value) {
                  'profile' => openWorkspace(context, 'profile'),
                  'privacy' => openLegalPage(context, LegalPage.privacy),
                  'terms' => openLegalPage(context, LegalPage.terms),
                  'delete' => _confirmDeleteAccount(),
                  _ => _signOut(),
                },
                itemBuilder: (_) => [
                  PopupMenuItem(
                    value: 'profile',
                    child: Text(tr('My profile')),
                  ),
                  PopupMenuDivider(),
                  PopupMenuItem(
                    value: 'privacy',
                    child: Text(tr('Privacy Policy')),
                  ),
                  PopupMenuItem(
                    value: 'terms',
                    child: Text(tr('Terms and Conditions')),
                  ),
                  PopupMenuDivider(),
                  PopupMenuItem(value: 'sign-out', child: Text(tr('Sign out'))),
                  PopupMenuItem(
                    value: 'delete',
                    child: Text(
                      tr('Delete account'),
                      style: TextStyle(color: HomeColors.red),
                    ),
                  ),
                ],
              ),
              const SizedBox(width: 10),
            ],
          ),
          body: SafeArea(
            top: false,
            child: _loading
                ? const Center(
                    child: CircularProgressIndicator(
                      color: HomeColors.rose,
                      strokeWidth: 2,
                    ),
                  )
                : RefreshIndicator(
                    color: HomeColors.rose,
                    onRefresh: _load,
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 680),
                        child: ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(20, 8, 20, 36),
                          children: [
                            if (_error != null) ...[
                              HomeError(_error!, onRetry: _load),
                              const SizedBox(height: 18),
                            ],
                            if (_trialLocked) ...[
                              ..._trialExpiredLockView(),
                            ] else ...[
                              if (_account?.dashboardAccess?.isTrial == true &&
                                  _account?.dashboardAccess?.hasPaidPackage != true) ...[
                                _trialActiveBanner(_account!.dashboardAccess!),
                                const SizedBox(height: 14),
                              ],
                              _greeting(),
                              const SizedBox(height: 24),
                              if (_isOrganizer)
                                ..._organizerBody()
                              else
                                ..._coupleBody(),
                              if (_payments.isNotEmpty) ...[
                                const SizedBox(height: 28),
                                _receipts(),
                              ],
                            ],
                            const SizedBox(height: 20),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.lock_outline_rounded,
                                  color: HomeColors.muted,
                                  size: 12,
                                ),
                                SizedBox(width: 7),
                                Flexible(
                                  child: EmojiText(
                                    tr('Your memories. Your private space. 💕'),
                                    style: HomeTheme.small,
                                  ),
                                ),
                              ],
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

  Future<void> _showTrialWelcomeDialog(DashboardAccess access) async {
    final user = _account?.user ?? StudioSession.user;
    final firstName = (user?.fullName ?? '').trim().split(RegExp(r'\s+')).first;
    final expiry = access.expiresAt?.toLocal();
    final expiryText = expiry == null
        ? null
        : '${expiry.day}/${expiry.month}/${expiry.year} ${expiry.hour.toString().padLeft(2, '0')}:${expiry.minute.toString().padLeft(2, '0')}';

    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: HomeColors.paper,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Column(
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: HomeColors.rose.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(14),
              ),
              child: const Icon(
                Icons.auto_awesome_rounded,
                color: HomeColors.rose,
                size: 28,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              firstName.isEmpty
                  ? tr('Welcome! Your 2-day free trial starts now')
                  : tr('Welcome, $firstName! Your 2-day free trial starts now'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontFamily: HomeTheme.display,
                fontSize: 20,
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              !AppConfig.externalPurchasesEnabled
                  ? (_isOrganizer
                      ? tr(
                          'Explore your organiser studio, manage weddings, team, and client sites free for 2 days.',
                        )
                      : tr(
                          'Explore your wedding dashboard, set up your wedding website, invite guests, and try all features free for 2 days.',
                        ))
                  : _isOrganizer
                  ? tr(
                      'Explore your organiser studio, manage weddings, team, and client sites free for 2 days. Once your free trial ends, you will need to buy a package to continue using the dashboard.',
                    )
                  : tr(
                      'Explore your wedding dashboard, set up your wedding website, invite guests, and try all features free for 2 days. Once your free trial ends, you will need to buy a package to continue using the dashboard.',
                    ),
              textAlign: TextAlign.center,
              style: HomeTheme.body,
            ),
            if (expiryText != null) ...[
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: HomeColors.surface2,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: HomeColors.lineSoft),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.schedule_rounded, size: 16, color: HomeColors.rose),
                    const SizedBox(width: 6),
                    Text(
                      '${tr('Free trial ends')} $expiryText',
                      style: HomeTheme.small.copyWith(fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          HomeButton(
            label: tr('Start exploring dashboard'),
            icon: Icons.arrow_forward_rounded,
            onPressed: () {
              Navigator.pop(dialogContext);
              PlatformApi.instance.markTrialWelcomeSeen().catchError((_) {});
            },
          ),
        ],
      ),
    );
  }

  Widget _trialActiveBanner(DashboardAccess access) {
    final hours = access.hoursRemaining;
    final days = access.daysRemaining ?? access.trialDays;
    final remaining = (hours != null && hours < 24)
        ? '$hours ${hours == 1 ? tr('hour') : tr('hours')} ${tr('left')}'
        : '$days ${days == 1 ? tr('day') : tr('days')} ${tr('left')}';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      decoration: BoxDecoration(
        color: HomeColors.paper,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: HomeColors.rose.withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          const Icon(Icons.schedule_rounded, size: 18, color: HomeColors.rose),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              '${tr('Free trial')} · $remaining',
              style: HomeTheme.body.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  List<Widget> _trialExpiredLockView() {
    final access = _account?.dashboardAccess;
    final canPurchase = access?.canPurchase ?? true;
    final cycle = _cycle == 'yearly' ? 'yearly' : 'monthly';

    return [
      Container(
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: HomeColors.paper,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: HomeColors.red.withValues(alpha: 0.3)),
        ),
        child: Column(
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: HomeColors.red.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(16),
              ),
              child: const Icon(
                Icons.lock_outline_rounded,
                color: HomeColors.red,
                size: 28,
              ),
            ),
            const SizedBox(height: 14),
            Text(
              tr('Your 2-day free trial has ended'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontFamily: HomeTheme.display,
                fontSize: 21,
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              !AppConfig.externalPurchasesEnabled
                  ? tr(
                      'Your 2-day free trial has ended. An active workspace subscription is required to continue using the dashboard.',
                    )
                  : canPurchase
                  ? (_isOrganizer
                      ? tr(
                          'Your 2-day free trial is over. Subscribe to an organiser package below to unlock your dashboard and continue managing your weddings.',
                        )
                      : tr(
                          'Your 2-day free trial is over. Buy a wedding package below to unlock your dashboard and restore full access.',
                        ))
                  : tr(
                      'This workspace’s 2-day free trial has ended. Please ask your account owner to purchase a package to restore dashboard access.',
                    ),
              textAlign: TextAlign.center,
              style: HomeTheme.body,
            ),
            const SizedBox(height: 16),
            HomeButton(
              label: tr('Sign out'),
              icon: Icons.logout_rounded,
              ghost: true,
              onPressed: _signOut,
            ),
          ],
        ),
      ),
      if (canPurchase && AppConfig.externalPurchasesEnabled) ...[
        const SizedBox(height: 24),
        if (_isOrganizer) ...[
          Center(
            child: HomeCycleToggle(
              key: const ValueKey('locked-organizer-cycle'),
              cycle: cycle,
              options: const ['monthly', 'yearly'],
              onChanged: (value) => setState(() => _cycle = value),
            ),
          ),
          const SizedBox(height: 16),
          OrganizerPlans(
            key: ValueKey('locked-plans-${_account?.user.id}'),
            cycle: cycle,
            showHeader: false,
            onPaid: _load,
          ),
        ] else
          _plansSection(title: tr('Buy a package to unlock'), currentPlan: null),
      ],
    ];
  }

  Widget _greeting() {
    final user = _account?.user ?? StudioSession.user;
    final name = (user?.fullName ?? '').trim().split(RegExp(r'\s+')).first;
    return Container(
      key: const ValueKey('home-welcome'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        color: HomeColors.wine,
      ),
      child: Stack(
        children: [
          Positioned.fill(
            child: Image.asset(
              'assets/marketing/onboarding-day.webp',
              fit: BoxFit.cover,
              alignment: const Alignment(.75, 0),
              excludeFromSemantics: true,
            ),
          ),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.centerLeft,
                  end: Alignment.centerRight,
                  colors: [
                    Color(0xF03E4832),
                    Color(0xA63E4832),
                    Color(0x333E4832),
                  ],
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  tr('WELCOME HOME'),
                  style: TextStyle(
                    fontFamily: 'Karla',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 2,
                    color: HomeColors.roseSoft,
                  ),
                ),
                const SizedBox(height: 22),
                HomeHeading(
                  name.isEmpty ? tr('Your day.\n') : tr('Hello 👋\n'),
                  accent: name.isEmpty ? tr('Your space.') : '$name.',
                  color: Colors.white,
                  size: 34,
                ),
                const SizedBox(height: 14),
                EmojiText(
                  _isOrganizer
                      ? tr('Beautiful celebrations begin here. ✨')
                      : tr('A little space for your biggest day. 💕'),
                  style: HomeTheme.body.copyWith(
                    color: const Color(0xFFE8E5DC),
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 8),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ------------------------------------------------------------ the couple --

  List<Widget> _coupleBody() {
    if (_account?.user.role == 'platform_super_admin') {
      return [const AdminPolicyPanel()];
    }
    final account = _account;
    final entitlement = account?.entitlement;
    final user = account?.user;
    final hasPaidPackage =
        entitlement != null && entitlement.isActive && !entitlement.isTrial;

    return [
      _packageCard(entitlement),
      if (user?.tenantId != null) CustomerDataCard(tenantId: user!.tenantId!),
      const SizedBox(height: 16),
      if (account?.guestCode != null) _guestCodeCard(account!.guestCode!),
      if (user?.tenantSlug != null) ...[
        const SizedBox(height: 16),
        HomeButton(
          label: tr('Open our wedding app'),
          icon: Icons.favorite_rounded,
          expand: true,
          onPressed: () => _openWeddingApp(
            user!.tenantSlug!,
            user.tenantName ?? '',
            entitlement?.features ?? const [],
          ),
        ),
      ],
      // A paid package is shown in the card above; the catalogue stays folded
      // away until the customer asks to change, and returns once it runs out.
      if (!hasPaidPackage && AppConfig.externalPurchasesEnabled) ...[
        const SizedBox(height: 30),
        _plansSection(title: tr('Choose your package'), currentPlan: null),
      ],
      if (hasPaidPackage && AppConfig.externalPurchasesEnabled) ...[
        const SizedBox(height: 18),
        HomeButton(
          label: _showPlans ? tr('Hide packages') : tr('Change package'),
          icon: _showPlans
              ? Icons.expand_less_rounded
              : Icons.swap_horiz_rounded,
          ghost: true,
          expand: true,
          onPressed: () => setState(() => _showPlans = !_showPlans),
        ),
        if (_showPlans) ...[
          const SizedBox(height: 24),
          _plansSection(
            title: tr('Change your package'),
            // Same package on another cycle (monthly → yearly) is a valid switch.
            currentPlan: _cycle == entitlement.billingCycle
                ? entitlement.planKey
                : null,
            ctaLabel: tr('Switch to this package'),
          ),
        ],
      ],
      if (hasPaidPackage && entitlement.status == 'active') ...[
        const SizedBox(height: 18),
        Center(
          child: TextButton(
            onPressed: _cancel,
            style: TextButton.styleFrom(foregroundColor: HomeColors.muted),
            child: Text(
              tr('Cancel my package'),
              style: TextStyle(fontSize: 15),
            ),
          ),
        ),
      ],
    ];
  }

  /// What this account has right now, said plainly.
  Widget _packageCard(Entitlement? entitlement) {
    final (label, tone, detail) = _packageState(entitlement);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: HomeColors.paper,
        borderRadius: BorderRadius.circular(HomeTheme.radius),
        border: Border.all(color: HomeColors.line),
        boxShadow: HomeTheme.shadowSmall,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 14,
            runSpacing: 10,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.workspace_premium_outlined,
                    size: 17,
                    color: HomeColors.rose,
                  ),
                  SizedBox(width: 8),
                  Text(
                    tr('Your package'),
                    style: TextStyle(
                      fontFamily: 'Karla',
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: HomeColors.muted,
                    ),
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 11,
                  vertical: 5,
                ),
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: .1),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: tone,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          HomeHeading(_planName(entitlement?.planKey), size: 26),
          const SizedBox(height: 8),
          EmojiText(detail, style: HomeTheme.body),
        ],
      ),
    );
  }

  /// The badge, its colour and the line under it, for one entitlement.
  (String, Color, String) _packageState(Entitlement? entitlement) {
    if (entitlement == null || entitlement.status == 'none') {
      return (
        tr('No package'),
        HomeColors.muted,
        tr('Pick a package below to switch your wedding on. 👇'),
      );
    }
    final days = entitlement.daysRemaining;
    if (entitlement.isTrial) {
      return (
        tr('Free trial'),
        HomeColors.amber,
        days == null
            ? tr('Everything is switched on while you try it out. 🎉')
            : trArgs('Everything is switched on for another {0} {1}. 🎉', [days, trPlural(days, 'day', 'days')]),
      );
    }
    return switch (entitlement.status) {
      'active' => (
        tr('Active'),
        HomeColors.green,
        days == null
            ? tr('Yours for good — there is nothing more to pay. 💖')
            : trArgs('Renews in {0} {1}.', [days, trPlural(days, 'day', 'days')]),
      ),
      'cancelled' => (
        tr('Cancelled'),
        HomeColors.amber,
        days == null
            ? tr('Cancelled. Everything keeps working until the paid period ends.')
            : trArgs('Cancelled — everything keeps working for another {0} {1}.', [days, trPlural(days, 'day', 'days')]),
      ),
      'pending' => (
        tr('Awaiting payment'),
        HomeColors.amber,
        tr('A payment is still being confirmed by your bank or PayPal.'),
      ),
      _ => (
        tr('Expired'),
        HomeColors.red,
        tr('Your package has run out. Choose one below to switch everything back on.'),
      ),
    };
  }

  String _planName(String? key) {
    if (key == null || key.isEmpty) return tr('Not selected yet');
    final match = _plans.where((plan) => plan.key == key);
    if (match.isNotEmpty) return match.first.name;
    return key[0].toUpperCase() + key.substring(1);
  }

  /// The four digits guests type. Big, and one tap to copy — this is the one
  /// thing on the screen a couple has to read out and pass on.
  Widget _guestCodeCard(String code) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: HomeColors.blush,
        borderRadius: BorderRadius.circular(HomeTheme.radius),
        border: Border.all(color: HomeColors.roseSoft.withValues(alpha: 0.5)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  tr('Your guest code'),
                  style: TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1.4,
                    color: HomeColors.muted,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  code,
                  style: TextStyle(
                    fontFamily: HomeTheme.display,
                    fontSize: 34,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 6,
                    color: HomeColors.rose,
                  ),
                ),
                const SizedBox(height: 4),
                EmojiText(
                  tr('Print it on your invitations. 💌'),
                  style: HomeTheme.small,
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: tr('Copy'),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: code));
              if (!mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  backgroundColor: HomeColors.ink,
                  content: Text(tr('Guest code copied')),
                ),
              );
            },
            icon: const Icon(Icons.copy_rounded, color: HomeColors.rose),
          ),
        ],
      ),
    );
  }

  // --------------------------------------------------------- the organiser --

  List<Widget> _organizerBody() {
    return [
      Container(
        margin: const EdgeInsets.only(bottom: 18),
        decoration: BoxDecoration(
          color: HomeColors.paper,
          border: Border.all(color: HomeColors.line),
          borderRadius: BorderRadius.circular(HomeTheme.radius),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 18,
              vertical: 10,
            ),
            leading: const Icon(
              Icons.forum_outlined,
              color: HomeColors.roseDeep,
            ),
            title: Text(
              tr('Team messages'),
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
            subtitle: Text(
              tr('Plan the details with your organizer and team.'),
              style: HomeTheme.small,
            ),
            trailing: const Icon(
              Icons.arrow_forward_rounded,
              size: 19,
              color: HomeColors.roseDeep,
            ),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => const TeamMessagesScreen(),
              ),
            ),
          ),
        ),
      ),
      Container(
        margin: const EdgeInsets.only(bottom: 18),
        decoration: BoxDecoration(
          color: HomeColors.paper,
          border: Border.all(color: HomeColors.line),
          borderRadius: BorderRadius.circular(HomeTheme.radius),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 18,
              vertical: 10,
            ),
            leading: const Icon(
              Icons.task_alt_rounded,
              color: HomeColors.roseDeep,
            ),
            title: Text(
              _isOrganizerOwner ? tr('Team tasks') : tr('My tasks'),
              style: const TextStyle(
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
            subtitle: Text(
              _isOrganizerOwner
                  ? tr('Assign wedding tasks and follow their progress.')
                  : tr('View your wedding tasks and mark them Done.'),
              style: HomeTheme.small,
            ),
            trailing: const Icon(
              Icons.arrow_forward_rounded,
              size: 19,
              color: HomeColors.roseDeep,
            ),
            onTap: () async {
              await Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const TeamMessagesScreen(openTasks: true),
                ),
              );
              if (mounted) _load();
            },
          ),
        ),
      ),
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: HomeColors.paper,
          borderRadius: BorderRadius.circular(HomeTheme.radius),
          border: Border.all(color: HomeColors.line),
          boxShadow: HomeTheme.shadowSmall,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              _account?.user.organizationName ?? tr('Your weddings'),
              style: TextStyle(
                fontFamily: HomeTheme.display,
                fontSize: 21,
                fontWeight: FontWeight.w700,
                color: HomeColors.ink,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              _weddings.isEmpty
                  ? (_isOrganizerOwner
                        ? tr('No weddings yet. Create one, then buy its package.')
                        : tr('Your organizer has not assigned you a wedding yet.'))
                  : trArgs('{0} {1}, each with its own site, code and package.', [_weddings.length, trPlural(_weddings.length, 'wedding', 'weddings')]),
              style: HomeTheme.body,
            ),
            const SizedBox(height: 16),
            ..._weddings.map(_organizerWeddingRow),
            if (_isOrganizerOwner)
              HomeButton(
                label: tr('Add a wedding'),
                icon: Icons.add_rounded,
                ghost: true,
                expand: true,
                onPressed: _createWedding,
              ),
          ],
        ),
      ),
      if (_isOrganizerOwner && AppConfig.externalPurchasesEnabled) ...[
        const SizedBox(height: 28),
        _organizerPackages(),
        const SizedBox(height: 8),
        HomeButton(
          label: tr('Credits & packages'),
          icon: Icons.credit_card_outlined,
          ghost: true,
          expand: true,
          onPressed: () => openWorkspace(context, 'credits'),
        ),
      ],
    ];
  }

  /// Which packages the organiser is looking at: their couples' wedding
  /// packages or their own organiser plans.
  String _packageAudience = 'organizer';

  /// One "Packages" section with two switches, as asked for the organiser
  /// dashboard: Wedding couple / Organizer, then Monthly / Yearly (shared by
  /// both, monthly first).
  Widget _organizerPackages() {
    final cycle = _cycle == 'yearly' ? 'yearly' : 'monthly';
    final couple = _packageAudience == 'couple';
    return Column(
      key: const ValueKey('organizer-packages'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        HomeHeading(tr('Packages'), size: 26),
        const SizedBox(height: 6),
        Text(
          couple
              ? tr('Packages your couples buy for their wedding.')
              : tr('Your own plan: more weddings every month and a bigger discount as your couples subscribe.'),
          style: HomeTheme.small,
        ),
        const SizedBox(height: 16),
        SegmentedButton<String>(
          key: const ValueKey('package-audience'),
          showSelectedIcon: false,
          style: SegmentedButton.styleFrom(
            selectedBackgroundColor: HomeColors.ink,
            selectedForegroundColor: Colors.white,
            backgroundColor: Colors.white,
            side: const BorderSide(color: HomeColors.line),
          ),
          segments: [
            ButtonSegment(
              value: 'couple',
              icon: const Icon(Icons.favorite_outline_rounded, size: 18),
              label: Text(tr('Wedding couple')),
            ),
            ButtonSegment(
              value: 'organizer',
              icon: const Icon(Icons.business_center_outlined, size: 18),
              label: Text(tr('Organizer')),
            ),
          ],
          selected: {_packageAudience},
          onSelectionChanged: (s) => setState(() => _packageAudience = s.first),
        ),
        const SizedBox(height: 12),
        Center(
          child: HomeCycleToggle(
            key: const ValueKey('package-cycle'),
            cycle: cycle,
            options: const ['monthly', 'yearly'],
            onChanged: (value) => setState(() => _cycle = value),
          ),
        ),
        const SizedBox(height: 18),
        if (couple)
          ..._plans.map(
            (plan) => Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: HomePlanCard(
                plan: plan,
                cycle: cycle,
                ctaLabel: tr('Buy for a wedding'),
                owned: false,
                onChoose: () => _choose(plan),
              ),
            ),
          )
        else
          OrganizerPlans(
            key: ValueKey('plans-${_account?.user.id}'),
            cycle: cycle,
            showHeader: false,
          ),
      ],
    );
  }

  Widget _organizerWeddingRow(Wedding wedding) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: HomeColors.surface2,
        borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
        border: Border.all(color: HomeColors.lineSoft),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  wedding.name,
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                    color: HomeColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  [
                    if (wedding.guestCode != null) trArgs('Code {0}', [wedding.guestCode]),
                    if (wedding.planKey != null)
                      wedding.isTrial ? tr('Trial') : _planName(wedding.planKey),
                  ].join('  ·  '),
                  style: HomeTheme.small.copyWith(fontSize: 13.5),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: tr('Wedding plan and access'),
            icon: const Icon(Icons.checklist_rounded),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) =>
                    OrganizerWeddingScreen(id: wedding.id, name: wedding.name),
              ),
            ),
          ),
          IconButton(
            tooltip: tr('Wedding data and storage'),
            icon: const Icon(Icons.folder_zip_outlined),
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              isScrollControlled: true,
              builder: (ctx) => SafeArea(
                child: SingleChildScrollView(
                  child: CustomerDataCard(tenantId: wedding.id),
                ),
              ),
            ),
          ),
          if (wedding.slug.isNotEmpty)
            IconButton(
              tooltip: tr('Open'),
              onPressed: () =>
                  _openWeddingApp(wedding.slug, wedding.name, const []),
              icon: const Icon(
                Icons.arrow_forward_rounded,
                size: 19,
                color: HomeColors.rose,
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _createWedding() async {
    if (!_isOrganizerOwner) return;
    final bride = TextEditingController();
    final groom = TextEditingController();

    final created = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: HomeColors.paper,
        title: Text(tr('New wedding')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: bride,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(labelText: tr('Bride')),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: groom,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(labelText: tr('Groom')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(tr('Cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: HomeColors.rose),
            child: Text(tr('Create')),
          ),
        ],
      ),
    );

    if (created != true) {
      bride.dispose();
      groom.dispose();
      return;
    }

    try {
      await PlatformApi.instance.createWedding(
        brideName: bride.text.trim(),
        groomName: groom.text.trim(),
      );
      if (!mounted) return;
      await _load();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error is StudioException
            ? error.message
            : tr('The wedding could not be created.');
      });
    } finally {
      bride.dispose();
      groom.dispose();
    }
  }

  // ------------------------------------------------------------- shared UI --

  Widget _plansSection({
    required String title,
    required String? currentPlan,
    String ctaLabel = 'Choose this package',
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        HomeHeading(title, size: 26),
        const SizedBox(height: 8),
        Text(
          tr('Choose the way you want to remember it.'),
          style: HomeTheme.small,
        ),
        const SizedBox(height: 18),
        Center(
          child: HomeCycleToggle(
            cycle: _cycle,
            onChanged: (cycle) => setState(() => _cycle = cycle),
          ),
        ),
        const SizedBox(height: 20),
        ..._plans.map(
          (plan) => Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: HomePlanCard(
              plan: plan,
              cycle: _cycle,
              ctaLabel: ctaLabel,
              owned: currentPlan == plan.key,
              onChoose: () => _choose(plan),
            ),
          ),
        ),
      ],
    );
  }

  Widget _receipts() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        HomeHeading(tr('Receipts'), size: 24),
        const SizedBox(height: 14),
        ..._payments
            .take(10)
            .map(
              (payment) => Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 13,
                ),
                decoration: BoxDecoration(
                  color: HomeColors.paper,
                  borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
                  border: Border.all(color: HomeColors.lineSoft),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${_planName(payment.planKey)} · ${payment.billingCycle}',
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: HomeColors.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${payment.status} · ${payment.provider}',
                            style: HomeTheme.small.copyWith(fontSize: 13.5),
                          ),
                        ],
                      ),
                    ),
                    Text(
                      formatMoney(payment.amount, payment.currency),
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                        color: HomeColors.ink,
                      ),
                    ),
                  ],
                ),
              ),
            ),
      ],
    );
  }
}

/// Asks for the password before deleting an account, and pops with it.
class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog({required this.consequence});

  final String consequence;

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(tr('Delete your account?')),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(trArgs('This cannot be undone. {0}', [widget.consequence])),
          const SizedBox(height: 16),
          TextField(
            controller: _password,
            obscureText: true,
            autofocus: true,
            decoration: InputDecoration(labelText: tr('Your password')),
            onChanged: (_) => setState(() {}),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(tr('Cancel')),
        ),
        TextButton(
          onPressed: _password.text.isEmpty
              ? null
              : () => Navigator.pop(context, _password.text),
          style: TextButton.styleFrom(foregroundColor: HomeColors.red),
          child: Text(tr('Delete account')),
        ),
      ],
    );
  }
}
