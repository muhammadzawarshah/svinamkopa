import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/studio_session.dart';
import '../../services/platform_api.dart';
import '../../theme/studio_theme.dart';
import '../../theme/wedding_theme.dart';
import '../../widgets/studio/studio_widgets.dart';
import '../../widgets/app_components.dart';
import 'studio_dashboard_screen.dart';
import '../../widgets/animated_emoji.dart';
import '../../l10n/i18n.dart';

/// Paying for a package, without leaving for the website.
///
/// Card details are never typed into this app. The server starts the purchase
/// and hands back the provider's own hosted checkout, which is opened in the
/// phone's browser — that is what keeps this out of PCI scope and lets Stripe
/// and PayPal run their own 3-D Secure and wallet flows.
///
/// Coming back is the part the website does differently. Its completion page
/// captures a PayPal order in the browser, using the browser's session; here
/// the buyer returns to the app instead, so the app names the subscription it
/// started and the server finishes the job. Returning from the browser is
/// detected on resume, so in the ordinary case nobody has to press anything.
class StudioCheckoutScreen extends StatefulWidget {
  const StudioCheckoutScreen({
    super.key,
    required this.plan,
    required this.cycle,
  });

  final Plan plan;
  final String cycle;

  @override
  State<StudioCheckoutScreen> createState() => _StudioCheckoutScreenState();
}

enum _Stage { choosing, waiting, confirming, done, pending }

class _StudioCheckoutScreenState extends State<StudioCheckoutScreen>
    with WidgetsBindingObserver {
  PaymentProviders _providers = const PaymentProviders(
    stripe: false,
    paypal: false,
  );
  _Stage _stage = _Stage.choosing;
  String? _busyProvider;
  String? _error;
  bool _loading = true;

  /// The subscription the server opened for this attempt. Held so the return
  /// from the browser can be matched to it.
  CheckoutSession? _session;
  Entitlement? _entitlement;

  /// Which wedding is being paid for. A couple buys for their own workspace
  /// and this stays null; an organiser buys per client and has to say which.
  List<Wedding> _weddings = const [];
  String? _weddingId;

  /// Today's price after credit for a package still running. When the server
  /// refuses the switch, [_quoteError] says why and the pay buttons go away.
  Quote? _quote;
  String? _quoteError;

  bool get _isOrganizer => StudioSession.user?.isOrganizer ?? false;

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

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Back from the browser. Whether they paid or gave up, the server is the
    // only thing that knows — so ask it rather than assuming either way.
    if (state == AppLifecycleState.resumed && _stage == _Stage.waiting) {
      _confirm();
    }
  }

  Future<void> _loadQuote() async {
    try {
      final quote = await PlatformApi.instance.quote(
        planKey: widget.plan.key,
        billingCycle: widget.cycle,
        tenantId: _weddingId,
      );
      if (!mounted) return;
      setState(() {
        _quote = quote;
        _quoteError = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _quote = null;
        _quoteError = error is StudioException
            ? error.message
            : tr('The price could not be checked. Please try again.');
      });
    }
  }

  Future<void> _load() async {
    try {
      final providers = await PlatformApi.instance.paymentProviders();
      List<Wedding> weddings = const [];
      if (_isOrganizer) weddings = await PlatformApi.instance.weddings();
      if (!mounted) return;
      setState(() {
        _providers = providers;
        _weddings = weddings;
        _weddingId = weddings.isNotEmpty ? weddings.first.id : null;
        _loading = false;
      });
      await _loadQuote();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = error is StudioException
            ? error.message
            : tr('Checkout could not be prepared. Please try again.');
      });
    }
  }

  Future<void> _pay(String provider) async {
    if (_isOrganizer && _weddingId == null) {
      setState(
        () => _error =
            tr('Create a wedding first — a package is bought for one wedding.'),
      );
      return;
    }

    setState(() {
      _busyProvider = provider;
      _error = null;
    });

    try {
      final session = await PlatformApi.instance.checkout(
        planKey: widget.plan.key,
        billingCycle: widget.cycle,
        provider: provider,
        tenantId: _weddingId,
      );
      final uri = Uri.tryParse(session.redirectUrl);
      if (uri == null) {
        throw StudioException(tr('The payment page could not be opened.'));
      }

      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!mounted) return;
      if (!opened) {
        setState(() {
          _busyProvider = null;
          _error =
              tr('No browser could be opened to take the payment on this phone.');
        });
        return;
      }
      setState(() {
        _session = session;
        _busyProvider = null;
        _stage = _Stage.waiting;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _busyProvider = null;
        _error = error is StudioException
            ? error.message
            : tr('Payment could not be started. Please try again.');
      });
    }
  }

  /// Asks the server what became of the attempt.
  ///
  /// A "pending" answer is not a failure: Stripe's webhook and the buyer's
  /// return race each other, and a bank transfer can take minutes. The screen
  /// says so rather than pretending the payment did not happen.
  Future<void> _confirm() async {
    final session = _session;
    if (session == null || _stage == _Stage.confirming) return;

    setState(() {
      _stage = _Stage.confirming;
      _error = null;
    });

    try {
      CheckoutOutcome outcome = await PlatformApi.instance.confirmCheckout(
        session.subscriptionId,
        tenantId: _weddingId,
      );

      // Stripe confirms server-side moments after the browser comes back, so
      // a first "pending" is worth a short second look before reporting it.
      for (var attempt = 0; attempt < 3 && !outcome.paid; attempt += 1) {
        await Future<void>.delayed(const Duration(milliseconds: 1600));
        if (!mounted) return;
        outcome = await PlatformApi.instance.confirmCheckout(
          session.subscriptionId,
          tenantId: _weddingId,
        );
      }

      if (!mounted) return;
      setState(() {
        _entitlement = outcome.entitlement;
        _stage = outcome.paid ? _Stage.done : _Stage.pending;
      });
      if (outcome.paid) {
        await _showPaymentSuccessPrompt();
      }
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _stage = _Stage.pending;
        _error = error is StudioException
            ? error.message
            : tr('We could not confirm the payment yet.');
      });
    }
  }

  Future<void> _showPaymentSuccessPrompt() async {
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: StudioColors.surface2,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Column(
          children: [
            Container(
              width: 54,
              height: 54,
              decoration: BoxDecoration(
                color: StudioColors.green.withValues(alpha: 0.14),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.check_circle_rounded,
                color: StudioColors.green,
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
          tr('Your payment was successful and your package is now active. You are ready to use your dashboard.'),
          textAlign: TextAlign.center,
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          FilledButton(
            onPressed: () {
              Navigator.pop(dialogContext);
              _openDashboard();
            },
            child: Text(tr('Open Dashboard')),
          ),
        ],
      ),
    );
  }

  void _openDashboard() {
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const StudioDashboardScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: StudioTheme.themeData,
      child: Scaffold(
        backgroundColor: StudioColors.surface2,
        appBar: AppBar(
          backgroundColor: WeddingColors.gallery,
          surfaceTintColor: Colors.transparent,
          elevation: 0,
          foregroundColor: Colors.white,
          title: Text(
            tr('Confirm and pay'),
            style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
          ),
        ),
        body: SafeArea(
          child: _loading
              ? const Center(
                  child: CircularProgressIndicator(
                    color: StudioColors.rose,
                    strokeWidth: 2.4,
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(22, 10, 22, 34),
                  children: [
                    WeddingPageIntro(
                      title: tr('Make room for every memory.'),
                      description:
                          tr('Review your package and choose a secure payment method to continue.'),
                      icon: Icons.lock_outline_rounded,
                      eyebrow: tr('YOUR WEDDING, TOGETHER'),
                    ),
                    const SizedBox(height: 20),
                    _summary(),
                    const SizedBox(height: 20),
                    if (_isOrganizer) ...[
                      _weddingPicker(),
                      const SizedBox(height: 20),
                    ],
                    if (_error != null) ...[
                      StudioError(_error!),
                      const SizedBox(height: 18),
                    ],
                    switch (_stage) {
                      _Stage.choosing => _payButtons(),
                      _Stage.waiting => _waiting(),
                      _Stage.confirming => _confirming(),
                      _Stage.done => _done(),
                      _Stage.pending => _pending(),
                    },
                  ],
                ),
        ),
      ),
    );
  }

  Widget _summary() {
    final quote = _quote;
    final price = quote?.amount ?? widget.plan.priceFor(widget.cycle);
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
          LayoutBuilder(
            builder: (context, constraints) {
              final title = Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(widget.plan.name, style: StudioTheme.heading(23)),
                  const SizedBox(height: 6),
                  Text(
                    '${StudioCycleToggle.labelFor(widget.cycle)} billing',
                    style: StudioTheme.small,
                  ),
                ],
              );
              final priceLabel = Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    formatMoney(price, widget.plan.currency),
                    style: const TextStyle(
                      fontFamily: 'Karla',
                      fontSize: 30,
                      fontWeight: FontWeight.w700,
                      color: StudioColors.ink,
                    ),
                  ),
                  Text(
                    StudioCycleToggle.suffixFor(widget.cycle),
                    style: StudioTheme.small,
                  ),
                ],
              );
              if (constraints.maxWidth < 280 ||
                  MediaQuery.textScalerOf(context).scale(14) > 19) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [title, const SizedBox(height: 16), priceLabel],
                );
              }
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: title),
                  const SizedBox(width: 16),
                  priceLabel,
                ],
              );
            },
          ),
          if (quote != null && quote.credit > 0) ...[
            const SizedBox(height: 16),
            const Divider(color: StudioColors.lineSoft, height: 1),
            const SizedBox(height: 12),
            _priceLine(
              '${widget.plan.name} price',
              formatMoney(quote.price, quote.currency),
            ),
            _priceLine(
              tr('Credit for unused time on your current package'),
              '−${formatMoney(quote.credit, quote.currency)}',
            ),
            _priceLine(
              tr('To pay today'),
              formatMoney(quote.amount, quote.currency),
              strong: true,
            ),
          ],
          if (widget.plan.highlights.isNotEmpty) ...[
            const SizedBox(height: 16),
            const Divider(color: StudioColors.lineSoft, height: 1),
            const SizedBox(height: 14),
            ...widget.plan.highlights
                .take(4)
                .map(
                  (highlight) => Padding(
                    padding: const EdgeInsets.only(bottom: 7),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Padding(
                          padding: EdgeInsets.only(top: 2),
                          child: Icon(
                            Icons.check_rounded,
                            size: 16,
                            color: StudioColors.rose,
                          ),
                        ),
                        const SizedBox(width: 9),
                        Expanded(
                          child: Text(highlight, style: StudioTheme.body),
                        ),
                      ],
                    ),
                  ),
                ),
          ],
        ],
      ),
    );
  }

  /// An organiser's package belongs to one client's wedding, so the wedding is
  /// chosen here rather than guessed from the account.
  Widget _weddingPicker() {
    if (_weddings.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: StudioColors.blush,
          borderRadius: BorderRadius.circular(StudioTheme.radius),
          border: Border.all(color: StudioColors.line),
        ),
        child: Text(
          tr('A package is bought for one wedding. Create the wedding on your '
          'dashboard first, then come back and buy its package.'),
          style: StudioTheme.body,
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(18, 14, 18, 6),
      decoration: BoxDecoration(
        color: StudioColors.paper,
        borderRadius: BorderRadius.circular(StudioTheme.radius),
        border: Border.all(color: StudioColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            tr('Which wedding is this for?'),
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: StudioColors.ink,
            ),
          ),
          RadioGroup<String>(
            groupValue: _weddingId,
            // Ignored once a checkout is under way: the purchase has already
            // been started against one wedding, and switching the selection
            // underneath it would confirm the payment onto the wrong one.
            onChanged: (value) {
              if (_stage != _Stage.choosing) return;
              setState(() => _weddingId = value);
              _loadQuote();
            },
            child: Column(
              children: _weddings
                  .map(
                    (wedding) => RadioListTile<String>(
                      value: wedding.id,
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      activeColor: StudioColors.rose,
                      title: Text(
                        wedding.name,
                        style: const TextStyle(
                          fontSize: 14.5,
                          color: StudioColors.ink,
                        ),
                      ),
                      subtitle: wedding.planKey == null
                          ? null
                          : Text(
                              trArgs('Currently on {0}', [wedding.planKey]),
                              style: StudioTheme.small.copyWith(fontSize: 13.5),
                            ),
                    ),
                  )
                  .toList(),
            ),
          ),
        ],
      ),
    );
  }

  Widget _priceLine(String label, String value, {bool strong = false}) {
    final style = TextStyle(
      fontSize: 14,
      fontWeight: strong ? FontWeight.w700 : FontWeight.w400,
      color: strong ? StudioColors.ink : StudioColors.muted,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(child: Text(label, style: style)),
          const SizedBox(width: 12),
          Text(value, style: style),
        ],
      ),
    );
  }

  Widget _payButtons() {
    if (_quoteError != null) {
      return Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: StudioColors.blush,
          borderRadius: BorderRadius.circular(StudioTheme.radius),
          border: Border.all(color: StudioColors.line),
        ),
        child: Text(_quoteError!, style: StudioTheme.body),
      );
    }
    if (_providers.none) {
      return Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: StudioColors.blush,
          borderRadius: BorderRadius.circular(StudioTheme.radius),
          border: Border.all(color: StudioColors.line),
        ),
        child: Text(
          tr('Payments are temporarily unavailable. Please try again later or contact the wedding team for help.'),
          style: StudioTheme.body,
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_providers.stripe) ...[
          StudioButton(
            label: tr('Pay by card'),
            icon: Icons.credit_card_rounded,
            expand: true,
            busy: _busyProvider == 'stripe',
            onPressed: _busyProvider == null ? () => _pay('stripe') : null,
          ),
          const SizedBox(height: 10),
        ],
        if (_providers.paypal)
          StudioButton(
            label: tr('Pay with PayPal'),
            icon: Icons.account_balance_wallet_outlined,
            ghost: true,
            expand: true,
            busy: _busyProvider == 'paypal',
            onPressed: _busyProvider == null ? () => _pay('paypal') : null,
          ),
        const SizedBox(height: 18),
        Text(
          trArgs('You are taken to {0} in your browser to pay. Your package is activated the moment the payment is confirmed, and this screen picks it up when you come back.', [_providerNames()]),
          textAlign: TextAlign.center,
          style: StudioTheme.small,
        ),
      ],
    );
  }

  String _providerNames() {
    if (_providers.stripe && _providers.paypal) return tr('Stripe or PayPal');
    return _providers.stripe ? 'Stripe' : 'PayPal';
  }

  Widget _waiting() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _notice(
          icon: Icons.open_in_new_rounded,
          title: tr('Finish the payment in your browser'),
          body:
              tr('Come straight back here afterwards — this screen picks it up on its own. '
              'If it does not, tap below.'),
        ),
        const SizedBox(height: 16),
        StudioButton(
          label: tr('I have completed the payment'),
          expand: true,
          onPressed: _confirm,
        ),
        const SizedBox(height: 10),
        TextButton(
          onPressed: () => setState(() {
            _stage = _Stage.choosing;
            _session = null;
          }),
          style: TextButton.styleFrom(foregroundColor: StudioColors.muted),
          child: Text(tr('Start over'), style: TextStyle(fontSize: 15)),
        ),
      ],
    );
  }

  Widget _confirming() {
    return Column(
      children: [
        const SizedBox(height: 20),
        const CircularProgressIndicator(
          color: StudioColors.rose,
          strokeWidth: 2.4,
        ),
        const SizedBox(height: 20),
        Text(
          tr('Confirming your payment…'),
          style: TextStyle(
            fontFamily: StudioTheme.display,
            fontSize: 19,
            fontWeight: FontWeight.w700,
            color: StudioColors.ink,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          tr('This takes a few seconds.'),
          textAlign: TextAlign.center,
          style: StudioTheme.body,
        ),
      ],
    );
  }

  Widget _done() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _notice(
          icon: Icons.celebration_rounded,
          tone: StudioColors.green,
          title: tr('You are all set 🎉'),
          body:
              trArgs('Your {0} package is active. Everything it unlocks is available on your dashboard right now.', [widget.plan.name]),
        ),
        const SizedBox(height: 16),
        StudioButton(
          label: tr('Go to my dashboard'),
          icon: Icons.arrow_forward_rounded,
          expand: true,
          onPressed: _openDashboard,
        ),
      ],
    );
  }

  Widget _pending() {
    final trial = _entitlement?.isTrial ?? false;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _notice(
          icon: Icons.hourglass_bottom_rounded,
          tone: StudioColors.amber,
          title: tr('Not confirmed yet'),
          body:
              trArgs('Your bank or PayPal has not finished confirming. This usually clears within a few minutes and the package switches on by itself — nothing else is needed from you. Nothing has been charged twice.{0}', [trial ? ' Your trial is still running in the meantime.' : '']),
        ),
        const SizedBox(height: 16),
        StudioButton(
          label: tr('Check again'),
          icon: Icons.refresh_rounded,
          expand: true,
          onPressed: _confirm,
        ),
        const SizedBox(height: 10),
        StudioButton(
          label: tr('Go to my dashboard'),
          ghost: true,
          expand: true,
          onPressed: _openDashboard,
        ),
      ],
    );
  }

  Widget _notice({
    required IconData icon,
    required String title,
    required String body,
    Color tone = StudioColors.rose,
  }) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: StudioColors.paper,
        borderRadius: BorderRadius.circular(StudioTheme.radius),
        border: Border.all(color: tone.withValues(alpha: 0.32)),
        boxShadow: StudioTheme.shadowSmall,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 26, color: tone),
          const SizedBox(height: 12),
          EmojiText(
            title,
            style: TextStyle(
              fontFamily: StudioTheme.display,
              fontSize: 20,
              fontWeight: FontWeight.w700,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          Text(body, style: StudioTheme.body),
        ],
      ),
    );
  }
}
