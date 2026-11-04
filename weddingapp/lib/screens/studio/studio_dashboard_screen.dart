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
import '../login_screen.dart';
import 'notifications_screen.dart';
import 'team_messages_screen.dart';
import 'studio_checkout_screen.dart';
import 'studio_landing_screen.dart';
import '../../widgets/animated_emoji.dart';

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
  String _cycle = 'yearly';

  /// A paid customer's package list stays folded until they ask to change.
  bool _showPlans = false;
  String? _error;
  bool _loading = true;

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
      final plans = await PlatformApi.instance.plans();
      final weddings = account.user.isOrganizer
          ? await PlatformApi.instance.weddings()
          : const <Wedding>[];
      // Receipts are a nicety, not a reason to fail the whole screen.
      final payments = await PlatformApi.instance.payments().catchError(
        (_) => const <Payment>[],
      );

      PushService.instance.refreshUnread();

      if (!mounted) return;
      setState(() {
        _account = account;
        _plans = plans;
        _weddings = weddings;
        _payments = payments;
        _cycle = account.entitlement?.billingCycle ?? 'yearly';
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = error is StudioException
            ? error.message
            : 'Your account could not be loaded. Pull down to try again.';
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
        ? 'Your wedding, its website, guest photos, videos and comments, and all guest logins will be deleted with it.'
        : 'Your login and personal details will be deleted. Weddings you helped build stay available to their couples.';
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
      const SnackBar(content: Text('Your account has been deleted.')),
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

  /// Steps across into the wedding this account owns.
  ///
  /// Joining by slug rather than by asking for the code again: the account has
  /// already proved it owns this wedding, and making the couple type their own
  /// guest code to look at their own site would be theatre. The code itself is
  /// still shown above — it is what they pass on to their guests.
  Future<void> _openWeddingApp(
    String slug,
    String name,
    List<String> features,
  ) async {
    await AppConfig.setTenant(slug, name: name, features: features);
    if (!mounted) return;
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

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
        title: const Text('Cancel this package?'),
        content: const Text(
          'Your package keeps working until the period you have already paid for '
          'runs out. Nothing is deleted.',
          style: HomeTheme.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Keep it'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: HomeColors.red),
            child: const Text('Cancel package'),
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
            : 'The package could not be cancelled.';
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
          drawer: const WorkspaceDrawer(),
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
                  const Column(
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
                        'YOUR MOMENTS, FOREVER',
                        style: TextStyle(
                          fontSize: 6.5,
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
                  tooltip: 'Team messages',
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
                      ? 'Notifications, $unread unread'
                      : 'Notifications',
                  onPressed: _openNotifications,
                  icon: Badge(
                    isLabelVisible: unread > 0,
                    label: Text(unread > 99 ? '99+' : '$unread'),
                    backgroundColor: HomeColors.red,
                    child: const Icon(Icons.notifications_none_rounded),
                  ),
                ),
              ),
              PopupMenuButton<String>(
                tooltip: 'Account menu',
                icon: const Icon(Icons.more_horiz_rounded),
                onSelected: (value) => switch (value) {
                  'privacy' => openLegalPage(context, LegalPage.privacy),
                  'terms' => openLegalPage(context, LegalPage.terms),
                  'delete' => _confirmDeleteAccount(),
                  _ => _signOut(),
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(
                    value: 'privacy',
                    child: Text('Privacy Policy'),
                  ),
                  PopupMenuItem(
                    value: 'terms',
                    child: Text('Terms and Conditions'),
                  ),
                  PopupMenuDivider(),
                  PopupMenuItem(value: 'sign-out', child: Text('Sign out')),
                  PopupMenuItem(
                    value: 'delete',
                    child: Text(
                      'Delete account',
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
                            const SizedBox(height: 20),
                            const Row(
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
                                    'Your memories. Your private space. 💕',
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
                const Text(
                  'WELCOME HOME',
                  style: TextStyle(
                    fontFamily: 'Karla',
                    fontSize: 9,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 2,
                    color: HomeColors.roseSoft,
                  ),
                ),
                const SizedBox(height: 22),
                HomeHeading(
                  name.isEmpty ? 'Your day.\n' : 'Hello 👋\n',
                  accent: name.isEmpty ? 'Your space.' : '$name.',
                  color: Colors.white,
                  size: 34,
                ),
                const SizedBox(height: 14),
                EmojiText(
                  _isOrganizer
                      ? 'Beautiful celebrations begin here. ✨'
                      : 'A little space for your biggest day. 💕',
                  style: HomeTheme.body.copyWith(
                    color: const Color(0xFFE8E5DC),
                    fontSize: 12,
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
          label: 'Open our wedding app',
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
      if (!hasPaidPackage) ...[
        const SizedBox(height: 30),
        _plansSection(title: 'Choose your package', currentPlan: null),
      ],
      if (hasPaidPackage) ...[
        const SizedBox(height: 18),
        HomeButton(
          label: _showPlans ? 'Hide packages' : 'Change package',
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
            title: 'Change your package',
            // Same package on another cycle (monthly → yearly) is a valid switch.
            currentPlan: _cycle == entitlement.billingCycle
                ? entitlement.planKey
                : null,
            ctaLabel: 'Switch to this package',
          ),
        ],
      ],
      if (hasPaidPackage && entitlement.status == 'active') ...[
        const SizedBox(height: 18),
        Center(
          child: TextButton(
            onPressed: _cancel,
            style: TextButton.styleFrom(foregroundColor: HomeColors.muted),
            child: const Text(
              'Cancel my package',
              style: TextStyle(fontSize: 13.5),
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
              const Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.workspace_premium_outlined,
                    size: 17,
                    color: HomeColors.rose,
                  ),
                  SizedBox(width: 8),
                  Text(
                    'Your package',
                    style: TextStyle(
                      fontFamily: 'Karla',
                      fontSize: 12,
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
                    fontSize: 11,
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
        'No package',
        HomeColors.muted,
        'Pick a package below to switch your wedding on. 👇',
      );
    }
    final days = entitlement.daysRemaining;
    if (entitlement.isTrial) {
      return (
        'Free trial',
        HomeColors.amber,
        days == null
            ? 'Everything is switched on while you try it out. 🎉'
            : 'Everything is switched on for another $days ${days == 1 ? 'day' : 'days'}. 🎉',
      );
    }
    return switch (entitlement.status) {
      'active' => (
        'Active',
        HomeColors.green,
        days == null
            ? 'Yours for good — there is nothing more to pay. 💖'
            : 'Renews in $days ${days == 1 ? 'day' : 'days'}.',
      ),
      'cancelled' => (
        'Cancelled',
        HomeColors.amber,
        days == null
            ? 'Cancelled. Everything keeps working until the paid period ends.'
            : 'Cancelled — everything keeps working for another $days '
                  '${days == 1 ? 'day' : 'days'}.',
      ),
      'pending' => (
        'Awaiting payment',
        HomeColors.amber,
        'A payment is still being confirmed by your bank or PayPal.',
      ),
      _ => (
        'Expired',
        HomeColors.red,
        'Your package has run out. Choose one below to switch everything back on.',
      ),
    };
  }

  String _planName(String? key) {
    if (key == null || key.isEmpty) return 'Not selected yet';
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
                const Text(
                  'Your guest code',
                  style: TextStyle(
                    fontSize: 13,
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
                const EmojiText(
                  'Print it on your invitations. 💌',
                  style: HomeTheme.small,
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Copy',
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: code));
              if (!mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  backgroundColor: HomeColors.ink,
                  content: Text('Guest code copied'),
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
            title: const Text(
              'Team messages',
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
            subtitle: const Text(
              'Plan the details with your organizer and team.',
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
              _isOrganizerOwner ? 'Team tasks' : 'My tasks',
              style: const TextStyle(
                fontWeight: FontWeight.w600,
                color: HomeColors.ink,
              ),
            ),
            subtitle: Text(
              _isOrganizerOwner
                  ? 'Assign wedding tasks and follow their progress.'
                  : 'View your wedding tasks and mark them Done.',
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
              _account?.user.organizationName ?? 'Your weddings',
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
                        ? 'No weddings yet. Create one, then buy its package.'
                        : 'Your organizer has not assigned you a wedding yet.')
                  : '${_weddings.length} ${_weddings.length == 1 ? 'wedding' : 'weddings'}, '
                        'each with its own site, code and package.',
              style: HomeTheme.body,
            ),
            const SizedBox(height: 16),
            ..._weddings.map(_organizerWeddingRow),
            if (_isOrganizerOwner)
              HomeButton(
                label: 'Add a wedding',
                icon: Icons.add_rounded,
                ghost: true,
                expand: true,
                onPressed: _createWedding,
              ),
          ],
        ),
      ),
      if (_isOrganizerOwner) ...[
        const SizedBox(height: 20),
        HomeButton(
          label: 'Credits & packages',
          icon: Icons.credit_card_outlined,
          expand: true,
          onPressed: () => openWorkspace(context, 'credits'),
        ),
        const SizedBox(height: 20),
        _plansSection(
          title: 'Wedding packages',
          currentPlan: null,
          ctaLabel: 'Buy for a wedding',
        ),
      ],
    ];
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
                    if (wedding.guestCode != null) 'Code ${wedding.guestCode}',
                    if (wedding.planKey != null)
                      wedding.isTrial ? 'Trial' : _planName(wedding.planKey),
                  ].join('  ·  '),
                  style: HomeTheme.small.copyWith(fontSize: 12),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Wedding plan and access',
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
            tooltip: 'Wedding data and storage',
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
              tooltip: 'Open',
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
        title: const Text('New wedding'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: bride,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Bride'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: groom,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Groom'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: HomeColors.rose),
            child: const Text('Create'),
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
            : 'The wedding could not be created.';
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
        const Text(
          'Choose the way you want to remember it.',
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
        const HomeHeading('Receipts', size: 24),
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
                            style: HomeTheme.small.copyWith(fontSize: 12),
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
      title: const Text('Delete your account?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('This cannot be undone. ${widget.consequence}'),
          const SizedBox(height: 16),
          TextField(
            controller: _password,
            obscureText: true,
            autofocus: true,
            decoration: const InputDecoration(labelText: 'Your password'),
            onChanged: (_) => setState(() {}),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: _password.text.isEmpty
              ? null
              : () => Navigator.pop(context, _password.text),
          style: TextButton.styleFrom(foregroundColor: HomeColors.red),
          child: const Text('Delete account'),
        ),
      ],
    );
  }
}
