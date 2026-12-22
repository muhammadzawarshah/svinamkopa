import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/i18n.dart';
import '../../services/platform_api.dart';
import '../workspace_ui.dart';
import 'studio_home_widgets.dart';

/// Free weddings every new organiser account starts with (the API's
/// INITIAL_WEDDING_CREDITS), shown on the Free card like the website.
const freeOrganizerWeddings = 2;

/// The organiser's own plans, the app twin of the website's `/organizer/credits`
/// page: the running plan with its renewal, the partner discount, and the
/// Free / monthly plan cards. Monthly is the period shown first.
class OrganizerPlans extends StatefulWidget {
  const OrganizerPlans({
    super.key,
    this.api,
    this.cycle,
    this.showHeader = true,
    this.onPaid,
  });

  /// Injected in tests; the shared client otherwise.
  final PlatformApi? api;

  /// The billing period chosen by a toggle outside this widget (the
  /// dashboard's shared Monthly / Yearly switch). Null shows its own toggle.
  final String? cycle;

  /// The "Choose a monthly plan" heading and intro.
  final bool showHeader;

  /// Called after an organiser payment is confirmed so the parent dashboard unlocks immediately.
  final VoidCallback? onPaid;

  @override
  State<OrganizerPlans> createState() => _OrganizerPlansState();
}

class _OrganizerPlansState extends State<OrganizerPlans>
    with WidgetsBindingObserver {
  PlatformApi get _api => widget.api ?? PlatformApi.instance;

  List<Json> _packages = const [];
  Json _subscription = const {};
  String _cycle = 'monthly';
  String? _busy;
  String? _error;
  bool _loading = true;
  bool _awaitingPayment = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Back from the browser checkout: show the plan the payment switched on.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _awaitingPayment) {
      _awaitingPayment = false;
      _confirmAfterBrowser();
    }
  }

  Future<void> _confirmAfterBrowser() async {
    await _load();
    if (!mounted) return;
    if (_current != null) {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          backgroundColor: HomeColors.paper,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Column(
            children: [
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  color: HomeColors.rose.withValues(alpha: 0.14),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check_circle_rounded,
                  color: HomeColors.rose,
                  size: 32,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                tr('Payment Successful!'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          content: Text(
            tr('Your payment was successful and your organiser package is now active.'),
            textAlign: TextAlign.center,
            style: HomeTheme.body,
          ),
          actionsAlignment: MainAxisAlignment.center,
          actions: [
            FilledButton(
              onPressed: () {
                Navigator.pop(dialogContext);
                widget.onPaid?.call();
              },
              child: Text(tr('Open Dashboard')),
            ),
          ],
        ),
      );
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = _packages.isEmpty;
      _error = null;
    });
    try {
      final result = await Future.wait([
        _api.workspace('GET', '/organizer-packages'),
        _api.workspace('GET', '/organizer-packages/subscription'),
      ]);
      if (!mounted) return;
      setState(() {
        _packages = rows(result[0]);
        _subscription = object(result[1]);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e is StudioException
            ? e.message
            : tr('Packages could not be loaded. Pull down to try again.');
      });
    }
  }

  Json? get _current {
    final c = _subscription['current'];
    if (c is! Map) return null;
    final current = Map<String, dynamic>.from(c);
    return current['status'] == 'cancelled' ? null : current;
  }

  int get _discountPercent =>
      (object(_subscription['discount'])['percent'] as num?)?.round() ?? 0;

  String get _activeCycle => widget.cycle ?? _cycle;

  int? _price(Json pack) {
    final value = _activeCycle == 'yearly' ? pack['yearlyPrice'] : pack['price'];
    return (value as num?)?.round();
  }

  int _saving(Json pack) {
    final monthly = (pack['price'] as num?)?.toDouble();
    final yearly = (pack['yearlyPrice'] as num?)?.toDouble();
    if (monthly == null || yearly == null || monthly <= 0) return 0;
    return ((1 - yearly / (monthly * 12)) * 100).round();
  }

  Future<void> _subscribe(Json pack) async {
    setState(() {
      _busy = '${pack['id']}';
      _error = null;
    });
    try {
      final checkout = object(
        await _api.workspace(
          'POST',
          '/organizer-packages/checkout',
          body: {'packageId': pack['id'], 'cycle': _activeCycle},
        ),
      );
      final url = Uri.tryParse('${checkout['redirectUrl']}');
      if (url == null || url.scheme != 'https') {
        throw StudioException(tr('Secure checkout is unavailable.'));
      }
      _awaitingPayment = true;
      if (!await launchUrl(url, mode: LaunchMode.externalApplication)) {
        _awaitingPayment = false;
        throw StudioException(tr('Could not open checkout.'));
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = e is StudioException
              ? e.message
              : tr('Could not open checkout.'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _toggleRenewal({required bool resume}) async {
    setState(() => _busy = 'renewal');
    try {
      final result = await _api.workspace(
        'POST',
        '/organizer-packages/subscription/${resume ? 'resume' : 'cancel'}',
      );
      if (mounted) setState(() => _subscription = object(result));
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = e is StudioException
              ? e.message
              : tr('Something went wrong. Please try again.'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  String _date(dynamic value) {
    final d = DateTime.tryParse('$value')?.toLocal();
    if (d == null) return '';
    return '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')}.${d.year}';
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.all(24),
        child: Center(
          child: CircularProgressIndicator(
            color: HomeColors.rose,
            strokeWidth: 2,
          ),
        ),
      );
    }
    final current = _current;
    final hasYearly = _packages.any((p) => p['yearlyPrice'] != null);
    return Column(
      key: const ValueKey('organizer-plans'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.showHeader) ...[
        Text(
          current == null ? tr('Choose a monthly plan') : tr('Your plan'),
          style: const TextStyle(
            fontFamily: HomeTheme.display,
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: HomeColors.ink,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          tr('Plans for your business: more weddings every month and a bigger discount as your couples subscribe.'),
          style: HomeTheme.small,
        ),
        const SizedBox(height: 14),
        ],
        _currentCard(current),
        _discountCard(),
        if (_error != null) ...[
          const SizedBox(height: 10),
          Text(
            _error!,
            style: const TextStyle(color: HomeColors.red, fontSize: 14.5),
          ),
        ],
        if (hasYearly && widget.cycle == null) ...[
          const SizedBox(height: 14),
          Center(
            child: SegmentedButton<String>(
              key: const ValueKey('organizer-plan-cycle'),
              showSelectedIcon: false,
              style: SegmentedButton.styleFrom(
                selectedBackgroundColor: HomeColors.ink,
                selectedForegroundColor: Colors.white,
              ),
              segments: [
                ButtonSegment(value: 'monthly', label: Text(tr('Monthly'))),
                ButtonSegment(value: 'yearly', label: Text(tr('Yearly'))),
              ],
              selected: {_cycle},
              onSelectionChanged: (s) => setState(() => _cycle = s.first),
            ),
          ),
        ],
        const SizedBox(height: 14),
        _freeCard(onFreePlan: current == null),
        for (final pack in _packages) _packCard(pack, current),
        if (_packages.isEmpty)
          Text(
            tr('No organizer packages are available right now.'),
            style: HomeTheme.small,
          ),
      ],
    );
  }

  Widget _currentCard(Json? current) {
    if (current == null) {
      return _Box(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(tr('Current plan')),
            Text(tr('Free'), style: _strong),
            const SizedBox(height: 4),
            Text(
              trArgs(
                'Your account includes {0} free weddings. Choose a monthly plan below for more weddings every month.',
                [freeOrganizerWeddings],
              ),
              style: HomeTheme.small,
            ),
          ],
        ),
      );
    }
    final yearly = current['cycle'] == 'yearly';
    final unlimited = current['unlimited'] == true;
    final credits = (current['credits'] as num?)?.round() ?? 0;
    final pastDue = current['status'] == 'past_due';
    final ending = current['cancelAtPeriodEnd'] == true;
    return _Box(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _label(tr('Current plan')),
          Text(tr('${current['packageName']}'), style: _strong),
          const SizedBox(height: 4),
          Text(
            '${formatMoney((current['amount'] as num?)?.round() ?? 0, '${current['currency'] ?? 'EUR'}')} ${yearly ? tr('/ year') : tr('/ month')} · ${unlimited ? tr('Unlimited weddings') : yearly ? trArgs('{0} weddings per year', [credits * 12]) : trArgs('{0} weddings per month', [credits])}',
            style: HomeTheme.small,
          ),
          const SizedBox(height: 8),
          _Tag(
            pastDue
                ? tr('Payment failed — update your card')
                : ending
                ? trArgs('Ends {0}', [_date(current['currentPeriodEnd'])])
                : trArgs('Renews {0}', [_date(current['currentPeriodEnd'])]),
            color: pastDue
                ? HomeColors.red
                : ending
                ? HomeColors.amber
                : HomeColors.green,
          ),
          const SizedBox(height: 10),
          HomeButton(
            label: _busy == 'renewal'
                ? tr('Saving…')
                : ending
                ? tr('Keep renewing')
                : tr('Cancel renewal'),
            ghost: !ending,
            onPressed: _busy != null
                ? null
                : () => _toggleRenewal(resume: ending),
          ),
        ],
      ),
    );
  }

  Widget _discountCard() {
    final d = object(_subscription['discount']);
    if (d.isEmpty) return const SizedBox.shrink();
    final percent = (d['percent'] as num?)?.round() ?? 0;
    final paid = (d['paidWeddings'] as num?)?.round() ?? 0;
    final next = object(d['next']);
    final target = (next['minPaidWeddings'] as num?)?.round();
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: _Box(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(tr('Partner discount')),
            Text(
              percent > 0 ? trArgs('{0}% off', [percent]) : tr('None yet'),
              style: _strong,
            ),
            const SizedBox(height: 4),
            Text(
              trArgs('{0} {1} subscribed', [
                paid,
                trPlural(paid, 'couple has', 'couples have'),
              ]),
              style: HomeTheme.small,
            ),
            if (target != null && target > 0) ...[
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(
                  value: (paid / target).clamp(0, 1).toDouble(),
                  minHeight: 6,
                  color: HomeColors.green,
                  backgroundColor: HomeColors.lineSoft,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                trArgs('{0} more to unlock {1}% off your monthly fee', [
                  next['remaining'],
                  next['discountPercent'],
                ]),
                style: HomeTheme.small,
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _freeCard({required bool onFreePlan}) {
    final currency = _packages.isEmpty
        ? 'EUR'
        : '${_packages.first['currency'] ?? 'EUR'}';
    return _PlanCard(
      title: tr('Free'),
      tagline: tr('Try the platform with your first weddings.'),
      price: formatMoney(0, currency),
      unit: tr('free'),
      note: tr('No card, no subscription'),
      features: [
        trArgs('{0} weddings free', [freeOrganizerWeddings]),
        tr('One time, when you create your account'),
        tr('Tasks, calendar and team tools'),
        tr('Upgrade to a monthly plan any time'),
      ],
      action: onFreePlan
          ? tr('Your current plan')
          : tr('Included with your account'),
      onPressed: null,
    );
  }

  Widget _packCard(Json pack, Json? current) {
    final price = _price(pack);
    final yearly = _activeCycle == 'yearly';
    final unlimited = pack['unlimited'] == true;
    final credits = (pack['credits'] as num?)?.round() ?? 0;
    final currency = '${pack['currency'] ?? 'EUR'}';
    final discount = _discountPercent;
    final isCurrent = current?['packageId'] == pack['id'];
    final locked = current != null;
    final referral = (pack['referralPercent'] as num?)?.round() ?? 0;
    final shown = price == null
        ? (unlimited ? '∞' : '$credits')
        : formatMoney(
            discount > 0 ? (price * (1 - discount / 100)).round() : price,
            currency,
          );
    final unit = price == null
        ? (unlimited ? tr('weddings') : tr('weddings / month'))
        : yearly
        ? tr('/ year')
        : tr('/ month');
    final note = price == null
        ? (yearly && pack['price'] != null
              ? tr('Available monthly only')
              : tr('Price to be confirmed'))
        : discount > 0
        ? trArgs('{0} before your {1}% partner discount', [
            formatMoney(price, currency),
            discount,
          ])
        : yearly
        ? trArgs('Billed once a year · {0} a month', [
            formatMoney((price / 12).round(), currency),
          ])
        : tr('Billed monthly, cancel any time');
    final String action;
    if (_busy == '${pack['id']}') {
      action = tr('Opening checkout...');
    } else if (isCurrent) {
      action = tr('Your current plan');
    } else if (price == null) {
      action = yearly && pack['price'] != null
          ? tr('Monthly only')
          : tr('Pricing coming soon');
    } else if (locked) {
      action = tr('Cancel current plan to switch');
    } else {
      action = yearly ? tr('Subscribe yearly') : tr('Subscribe monthly');
    }
    final saving = yearly ? _saving(pack) : 0;
    return _PlanCard(
      key: ValueKey('organizer-plan-${pack['key'] ?? pack['id']}'),
      title: tr('${pack['name']}'),
      tagline: tr('${pack['tagline'] ?? ''}'),
      featured: pack['featured'] == true,
      price: shown,
      unit: unit,
      badge: saving > 0 ? trArgs('Save {0}%', [saving]) : null,
      note: note,
      features: [
        if (unlimited)
          tr('Unlimited weddings')
        else ...[
          yearly
              ? trArgs('{0} weddings a year ({1} a month)', [
                  credits * 12,
                  credits,
                ])
              : trArgs('{0} new weddings every month', [credits]),
          tr('Unused credits roll over'),
        ],
        if (referral > 0)
          trArgs('Get {0}% of what your couples pay off your monthly fee', [
            referral,
          ]),
        tr('Bigger discount as your couples subscribe'),
        unlimited
            ? tr('All tasks, calendar and team tools')
            : tr('Tasks, calendar and team tools'),
        tr('Couple website package sold separately'),
      ],
      action: action,
      primary: !isCurrent,
      onPressed: _busy != null || price == null || locked
          ? null
          : () => _subscribe(pack),
    );
  }

  static const _strong = TextStyle(
    fontSize: 20,
    fontWeight: FontWeight.w700,
    color: HomeColors.ink,
  );

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Text(
      text.toUpperCase(),
      style: const TextStyle(
        fontSize: 12.5,
        letterSpacing: 1.2,
        fontWeight: FontWeight.w600,
        color: HomeColors.muted,
      ),
    ),
  );
}

class _Box extends StatelessWidget {
  const _Box({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: HomeColors.paper,
      borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
      border: Border.all(color: HomeColors.line),
    ),
    child: child,
  );
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, {required this.color});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(99),
    ),
    child: Text(
      text,
      style: TextStyle(
        fontSize: 13.5,
        fontWeight: FontWeight.w600,
        color: color,
      ),
    ),
  );
}

class _PlanCard extends StatelessWidget {
  const _PlanCard({
    super.key,
    required this.title,
    required this.tagline,
    required this.price,
    required this.unit,
    required this.note,
    required this.features,
    required this.action,
    required this.onPressed,
    this.featured = false,
    this.primary = false,
    this.badge,
  });

  final String title, tagline, price, unit, note, action;
  final List<String> features;
  final VoidCallback? onPressed;
  final bool featured, primary;
  final String? badge;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 14),
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: HomeColors.paper,
      borderRadius: BorderRadius.circular(HomeTheme.radius),
      border: Border.all(
        color: featured ? HomeColors.green : HomeColors.line,
        width: featured ? 1.6 : 1,
      ),
      boxShadow: HomeTheme.shadowSmall,
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (featured) ...[
          _Tag(tr('For teams'), color: HomeColors.green),
          const SizedBox(height: 10),
        ],
        Text(
          title,
          style: const TextStyle(
            fontFamily: HomeTheme.display,
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: HomeColors.ink,
          ),
        ),
        if (tagline.isNotEmpty) ...[
          const SizedBox(height: 2),
          Text(tagline, style: HomeTheme.small),
        ],
        const SizedBox(height: 12),
        Wrap(
          crossAxisAlignment: WrapCrossAlignment.end,
          spacing: 6,
          runSpacing: 4,
          children: [
            Text(
              price,
              style: const TextStyle(
                fontSize: 30,
                fontWeight: FontWeight.w700,
                color: HomeColors.ink,
                height: 1,
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 3),
              child: Text(unit, style: HomeTheme.small),
            ),
            if (badge != null) _Tag(badge!, color: HomeColors.green),
          ],
        ),
        const SizedBox(height: 6),
        Text(note, style: HomeTheme.small.copyWith(fontSize: 13.5)),
        const SizedBox(height: 12),
        for (final f in features)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Padding(
                  padding: EdgeInsets.only(top: 2),
                  child: Icon(
                    Icons.check_rounded,
                    size: 16,
                    color: HomeColors.green,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(child: Text(f, style: HomeTheme.body)),
              ],
            ),
          ),
        const SizedBox(height: 8),
        HomeButton(
          label: action,
          ghost: !primary || onPressed == null,
          expand: true,
          onPressed: onPressed,
        ),
      ],
    ),
  );
}
