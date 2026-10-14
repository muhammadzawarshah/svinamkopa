import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../config/app_config.dart';
import '../../config/studio_session.dart';
import '../../services/platform_api.dart';
import '../../theme/studio_theme.dart';
import '../../widgets/studio/studio_widgets.dart';
import '../login_screen.dart';
import 'studio_checkout_screen.dart';
import 'studio_landing_screen.dart';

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
  String? _error;
  bool _loading = true;

  bool get _isOrganizer => _account?.user.isOrganizer ?? StudioSession.user?.isOrganizer ?? false;

  @override
  void initState() {
    super.initState();
    _load();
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
      final payments = await PlatformApi.instance
          .payments()
          .catchError((_) => const <Payment>[]);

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
    await StudioSession.clear();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const StudioLandingScreen()),
      (route) => false,
    );
  }

  /// Steps across into the wedding this account owns.
  ///
  /// Joining by slug rather than by asking for the code again: the account has
  /// already proved it owns this wedding, and making the couple type their own
  /// guest code to look at their own site would be theatre. The code itself is
  /// still shown above — it is what they pass on to their guests.
  Future<void> _openWeddingApp(String slug, String name, List<String> features) async {
    await AppConfig.setTenant(slug, name: name, features: features);
    if (!mounted) return;
    Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen()));
  }

  Future<void> _choose(Plan plan) async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => StudioCheckoutScreen(plan: plan, cycle: _cycle)),
    );
    if (mounted) _load();
  }

  Future<void> _cancel() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: StudioColors.paper,
        title: const Text('Cancel this package?'),
        content: const Text(
          'Your package keeps working until the period you have already paid for '
          'runs out. Nothing is deleted.',
          style: StudioTheme.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Keep it'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: TextButton.styleFrom(foregroundColor: StudioColors.red),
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
        _error = error is StudioException ? error.message : 'The package could not be cancelled.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: StudioTheme.themeData,
      child: Scaffold(
        backgroundColor: StudioColors.surface2,
        appBar: AppBar(
          backgroundColor: StudioColors.surface2,
          surfaceTintColor: StudioColors.surface2,
          elevation: 0,
          foregroundColor: StudioColors.ink,
          title: const StudioBrand(compact: true),
          actions: [
            TextButton(
              onPressed: _signOut,
              style: TextButton.styleFrom(foregroundColor: StudioColors.muted),
              child: const Text('Sign out', style: TextStyle(fontSize: 13.5)),
            ),
          ],
        ),
        body: SafeArea(
          child: _loading
              ? const Center(
                  child: CircularProgressIndicator(color: StudioColors.rose, strokeWidth: 2.4),
                )
              : RefreshIndicator(
                  color: StudioColors.rose,
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(22, 8, 22, 36),
                    children: [
                      if (_error != null) ...[StudioError(_error!), const SizedBox(height: 18)],
                      _greeting(),
                      const SizedBox(height: 20),
                      if (_isOrganizer) ..._organizerBody() else ..._coupleBody(),
                      if (_payments.isNotEmpty) ...[
                        const SizedBox(height: 28),
                        _receipts(),
                      ],
                    ],
                  ),
                ),
        ),
      ),
    );
  }

  Widget _greeting() {
    final user = _account?.user ?? StudioSession.user;
    final name = (user?.fullName ?? '').split(' ').first;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        StudioHeading(
          name.isEmpty ? 'Your ' : 'Hello, ',
          accent: name.isEmpty ? 'dashboard' : name,
          size: 30,
        ),
        const SizedBox(height: 8),
        Text(user?.email ?? '', style: StudioTheme.small),
      ],
    );
  }

  // ------------------------------------------------------------ the couple --

  List<Widget> _coupleBody() {
    final account = _account;
    final entitlement = account?.entitlement;
    final user = account?.user;

    return [
      _packageCard(entitlement),
      const SizedBox(height: 16),
      if (account?.guestCode != null) _guestCodeCard(account!.guestCode!),
      if (user?.tenantSlug != null) ...[
        const SizedBox(height: 16),
        StudioButton(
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
      const SizedBox(height: 30),
      _plansSection(
        title: entitlement?.isTrial ?? true ? 'Choose your package' : 'Change your package',
        currentPlan: (entitlement?.isTrial ?? true) ? null : entitlement?.planKey,
      ),
      if (entitlement != null && entitlement.isActive && !entitlement.isTrial) ...[
        const SizedBox(height: 18),
        Center(
          child: TextButton(
            onPressed: _cancel,
            style: TextButton.styleFrom(foregroundColor: StudioColors.muted),
            child: const Text('Cancel my package', style: TextStyle(fontSize: 13.5)),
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
        color: StudioColors.paper,
        borderRadius: BorderRadius.circular(StudioTheme.radius),
        border: Border.all(color: StudioColors.line),
        boxShadow: StudioTheme.shadowSmall,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Your package',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1.4,
                    color: StudioColors.muted,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  label,
                  style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: tone),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            _planName(entitlement?.planKey),
            style: TextStyle(
              fontFamily: StudioTheme.display,
              fontSize: 26,
              fontWeight: FontWeight.w700,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(detail, style: StudioTheme.body),
        ],
      ),
    );
  }

  /// The badge, its colour and the line under it, for one entitlement.
  (String, Color, String) _packageState(Entitlement? entitlement) {
    if (entitlement == null || entitlement.status == 'none') {
      return (
        'No package',
        StudioColors.muted,
        'Pick a package below to switch your wedding on.',
      );
    }
    final days = entitlement.daysRemaining;
    if (entitlement.isTrial) {
      return (
        'Free trial',
        StudioColors.amber,
        days == null
            ? 'Everything is switched on while you try it out.'
            : 'Everything is switched on for another $days ${days == 1 ? 'day' : 'days'}.',
      );
    }
    return switch (entitlement.status) {
      'active' => (
        'Active',
        StudioColors.green,
        days == null
            ? 'Yours for good — there is nothing more to pay.'
            : 'Renews in $days ${days == 1 ? 'day' : 'days'}.',
      ),
      'cancelled' => (
        'Cancelled',
        StudioColors.amber,
        days == null
            ? 'Cancelled. Everything keeps working until the paid period ends.'
            : 'Cancelled — everything keeps working for another $days '
                  '${days == 1 ? 'day' : 'days'}.',
      ),
      'pending' => (
        'Awaiting payment',
        StudioColors.amber,
        'A payment is still being confirmed by your bank or PayPal.',
      ),
      _ => (
        'Expired',
        StudioColors.red,
        'Your package has run out. Choose one below to switch everything back on.',
      ),
    };
  }

  String _planName(String? key) {
    if (key == null) return 'Nothing yet';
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
        color: StudioColors.blush,
        borderRadius: BorderRadius.circular(StudioTheme.radius),
        border: Border.all(color: StudioColors.roseSoft.withValues(alpha: 0.5)),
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
                    color: StudioColors.muted,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  code,
                  style: TextStyle(
                    fontFamily: StudioTheme.display,
                    fontSize: 34,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 6,
                    color: StudioColors.rose,
                  ),
                ),
                const SizedBox(height: 4),
                const Text('Print it on your invitations.', style: StudioTheme.small),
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
                  backgroundColor: StudioColors.ink,
                  content: Text('Guest code copied'),
                ),
              );
            },
            icon: const Icon(Icons.copy_rounded, color: StudioColors.rose),
          ),
        ],
      ),
    );
  }

  // --------------------------------------------------------- the organiser --

  List<Widget> _organizerBody() {
    return [
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: StudioColors.paper,
          borderRadius: BorderRadius.circular(StudioTheme.radius),
          border: Border.all(color: StudioColors.line),
          boxShadow: StudioTheme.shadowSmall,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              _account?.user.organizationName ?? 'Your weddings',
              style: TextStyle(
                fontFamily: StudioTheme.display,
                fontSize: 21,
                fontWeight: FontWeight.w700,
                color: StudioColors.ink,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              _weddings.isEmpty
                  ? 'No weddings yet. Create one, then buy its package.'
                  : '${_weddings.length} ${_weddings.length == 1 ? 'wedding' : 'weddings'}, '
                        'each with its own site, code and package.',
              style: StudioTheme.body,
            ),
            const SizedBox(height: 16),
            ..._weddings.map(_organizerWeddingRow),
            StudioButton(
              label: 'Add a wedding',
              icon: Icons.add_rounded,
              ghost: true,
              expand: true,
              onPressed: _createWedding,
            ),
          ],
        ),
      ),
      const SizedBox(height: 30),
      _plansSection(title: 'Packages', currentPlan: null, ctaLabel: 'Buy this package'),
    ];
  }

  Widget _organizerWeddingRow(Wedding wedding) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: StudioColors.surface2,
        borderRadius: BorderRadius.circular(StudioTheme.radiusSmall),
        border: Border.all(color: StudioColors.lineSoft),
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
                    color: StudioColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  [
                    if (wedding.guestCode != null) 'Code ${wedding.guestCode}',
                    if (wedding.planKey != null)
                      wedding.isTrial ? 'Trial' : _planName(wedding.planKey),
                  ].join('  ·  '),
                  style: StudioTheme.small.copyWith(fontSize: 12),
                ),
              ],
            ),
          ),
          if (wedding.slug.isNotEmpty)
            IconButton(
              tooltip: 'Open',
              onPressed: () => _openWeddingApp(wedding.slug, wedding.name, const []),
              icon: const Icon(Icons.arrow_forward_rounded, size: 19, color: StudioColors.rose),
            ),
        ],
      ),
    );
  }

  Future<void> _createWedding() async {
    final bride = TextEditingController();
    final groom = TextEditingController();

    final created = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: StudioColors.paper,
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
            style: TextButton.styleFrom(foregroundColor: StudioColors.rose),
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
        _error = error is StudioException ? error.message : 'The wedding could not be created.';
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
        StudioHeading(title, size: 26),
        const SizedBox(height: 18),
        Center(
          child: StudioCycleToggle(
            cycle: _cycle,
            onChanged: (cycle) => setState(() => _cycle = cycle),
          ),
        ),
        const SizedBox(height: 20),
        ..._plans.map(
          (plan) => Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: StudioPlanCard(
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
        const StudioHeading('Receipts', size: 24),
        const SizedBox(height: 14),
        ..._payments.take(10).map(
          (payment) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
            decoration: BoxDecoration(
              color: StudioColors.paper,
              borderRadius: BorderRadius.circular(StudioTheme.radiusSmall),
              border: Border.all(color: StudioColors.lineSoft),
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
                          color: StudioColors.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${payment.status} · ${payment.provider}',
                        style: StudioTheme.small.copyWith(fontSize: 12),
                      ),
                    ],
                  ),
                ),
                Text(
                  formatMoney(payment.amount, payment.currency),
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                    color: StudioColors.ink,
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
