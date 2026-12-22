import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/media_image.dart';
import '../widgets/paper_background.dart';
import '../widgets/wedding_sections.dart';
import '../l10n/i18n.dart';

/// Send a gift.
///
/// The website's `GiftModal`: the guest picks a currency, and is then shown
/// the couple's option for it — a payment link, a QR code to scan, or the
/// account details as written. The app used to list every method for every
/// currency at once, under field names the server does not send, so a guest
/// saw a stack of empty cards mixing euros and rupees.
class GiftScreen extends StatefulWidget {
  const GiftScreen({super.key});

  @override
  State<GiftScreen> createState() => _GiftScreenState();
}

class _GiftScreenState extends State<GiftScreen> {
  late final Future<WeddingOverview> _overviewFuture = ApiService.instance
      .fetchOverview();
  late final Future<List<PaymentMethod>> _paymentsFuture = ApiService.instance
      .fetchPaymentMethods();

  String _currency = '';

  void _copy(String label, String text) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(trArgs('{0} copied ✓', [label]))));
  }

  void _showLink(String url) {
    if (url.trim().isEmpty) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(trArgs('Open this link: {0}', [url]))));
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(tr('Send a gift'))),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(kGutter, 8, kGutter, 40),
                  children: [
                    WeddingPageIntro(
                      eyebrow: tr('WITH OUR THANKS'),
                      title: tr('A little love, a lasting wish. 🎁'),
                      description:
                          tr('Your presence means the most. If you would like to send a gift, explore the options chosen by your hosts below.'),
                      icon: Icons.card_giftcard_rounded,
                    ),
                    const SizedBox(height: 20),
                    const SizedBox(height: 26),

                    // The registry link, when the couple set one.
                    FutureBuilder<WeddingOverview>(
                      future: _overviewFuture,
                      builder: (context, snapshot) {
                        final url = snapshot.data?.giftUrl.trim() ?? '';
                        if (url.isEmpty) return const SizedBox.shrink();
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 26),
                          child: LinkPanel(
                            title: tr('Gift registry'),
                            description:
                                tr('The couple’s registry or wishlist page.'),
                            url: url,
                            icon: Icons.card_giftcard,
                          ),
                        );
                      },
                    ),

                    FutureBuilder<List<PaymentMethod>>(
                      future: _paymentsFuture,
                      builder: (context, snapshot) {
                        if (snapshot.connectionState ==
                            ConnectionState.waiting) {
                          return const Padding(
                            padding: EdgeInsets.symmetric(vertical: 24),
                            child: Center(
                              child: CircularProgressIndicator(
                                color: WeddingColors.rose,
                              ),
                            ),
                          );
                        }

                        final active =
                            (snapshot.data ?? const <PaymentMethod>[])
                                .where((method) => method.active)
                                .toList();
                        if (active.isEmpty) {
                          return WeddingEmptyState(
                            title: tr('Your presence is a gift'),
                            emoji: '💝',
                            message:
                                tr('The hosts have not added any gift options yet.'),
                            icon: Icons.card_giftcard_outlined,
                          );
                        }

                        // Currencies in the order the couple ordered them.
                        final currencies = <String>[];
                        for (final method in active) {
                          if (!currencies.contains(method.currency)) {
                            currencies.add(method.currency);
                          }
                        }
                        final selected = currencies.contains(_currency)
                            ? _currency
                            : currencies.first;
                        final shown = active
                            .where((method) => method.currency == selected)
                            .toList();

                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (currencies.length > 1) ...[
                              Eyebrow(tr('Choose a currency')),
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                children: [
                                  for (final code in currencies)
                                    _CurrencyChip(
                                      code: code,
                                      selected: code == selected,
                                      onTap: () =>
                                          setState(() => _currency = code),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 22),
                            ],
                            for (final method in shown) ...[
                              _GiftMethodCard(
                                method: method,
                                onCopy: _copy,
                                onOpenLink: _showLink,
                              ),
                              const SizedBox(height: 14),
                            ],
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The currency picker, as pills rather than a `<select>` — one tap on a
/// phone instead of a dropdown.
class _CurrencyChip extends StatelessWidget {
  const _CurrencyChip({
    required this.code,
    required this.selected,
    required this.onTap,
  });

  final String code;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        decoration: BoxDecoration(
          color: selected ? WeddingColors.rose : Colors.transparent,
          border: Border.all(color: WeddingColors.rose),
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          code,
          style: WeddingType.button.copyWith(
            color: selected ? WeddingColors.white : WeddingColors.rose,
          ),
        ),
      ),
    );
  }
}

/// One gift option: a link to open, a QR to scan, or account details to copy.
class _GiftMethodCard extends StatelessWidget {
  const _GiftMethodCard({
    required this.method,
    required this.onCopy,
    required this.onOpenLink,
  });

  final PaymentMethod method;
  final void Function(String label, String text) onCopy;
  final void Function(String url) onOpenLink;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: WeddingColors.white,
        border: Border.fromBorderSide(BorderSide(color: WeddingColors.line)),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  border: Border.all(
                    color: WeddingColors.rose.withValues(alpha: 0.65),
                  ),
                ),
                child: Icon(switch (method.type) {
                  'qr' => Icons.qr_code_2,
                  'account' => Icons.account_balance_outlined,
                  _ => Icons.open_in_new,
                }, color: WeddingColors.rose),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  method.label,
                  style: WeddingType.cardTitle.copyWith(fontSize: 24),
                ),
              ),
            ],
          ),
          if (method.description.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(method.description, style: WeddingType.body),
          ],

          if (method.type == 'link' && method.link.isNotEmpty) ...[
            const SizedBox(height: 18),
            ElevatedButton.icon(
              onPressed: () => onOpenLink(method.link),
              icon: const Icon(Icons.open_in_new, size: 18),
              label: Text(trArgs('Pay with {0}', [method.currency])),
            ),
            const SizedBox(height: 10),
            SelectableText(method.link, style: WeddingType.small),
          ],

          if (method.type == 'qr' && method.qrUrl.isNotEmpty) ...[
            const SizedBox(height: 18),
            Center(
              child: Container(
                padding: const EdgeInsets.all(10),
                color: WeddingColors.white,
                child: MediaImage(
                  source: method.qrUrl,
                  width: 200,
                  height: 200,
                  fit: BoxFit.contain,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Center(
              child: Text(
                tr('Scan with your banking app'),
                style: WeddingType.small,
              ),
            ),
          ],

          if (method.accountDetails.isNotEmpty) ...[
            const SizedBox(height: 18),
            Container(
              width: double.infinity,
              color: WeddingColors.paper,
              padding: const EdgeInsets.all(14),
              child: SelectableText(
                method.accountDetails,
                style: TextStyle(
                  fontFamily: WeddingType.sans,
                  fontSize: 15,
                  height: 1.6,
                  color: WeddingColors.ink,
                ),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => onCopy(tr('Account details'), method.accountDetails),
              icon: const Icon(Icons.copy, size: 16),
              label: Text(tr('Copy details')),
            ),
          ],
        ],
      ),
    );
  }
}
