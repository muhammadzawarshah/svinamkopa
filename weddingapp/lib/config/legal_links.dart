import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../l10n/i18n.dart';

/// The policy pages the app links to. They live on the public website, never
/// on whichever backend a debug build points at, so a reviewer or guest always
/// reads the published version.
enum LegalPage {
  privacy('Privacy Policy', 'privacy-policy'),
  terms('Terms and Conditions', 'terms-and-conditions'),
  guidelines('Community Guidelines', 'community-guidelines');

  const LegalPage(this.label, this.path);

  final String label;
  final String path;

  Uri get uri => Uri.parse('https://svinamkopa.lv/$path');
}

/// Opens [page] in an in-app browser sheet, with a message if that fails.
Future<void> openLegalPage(BuildContext context, LegalPage page) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  final opened = await launchUrl(page.uri, mode: LaunchMode.inAppBrowserView);
  if (!opened) {
    messenger?.showSnackBar(
      SnackBar(content: Text(trArgs('Could not open the {0}.', [tr(page.label)]))),
    );
  }
}

/// A compact "Privacy · Terms · Guidelines" row for the foot of a screen.
class LegalLinksRow extends StatelessWidget {
  const LegalLinksRow({this.color, super.key});

  final Color? color;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      fontSize: 13.5,
      color: color ?? Theme.of(context).hintColor,
      decoration: TextDecoration.underline,
      decorationColor: color ?? Theme.of(context).hintColor,
    );
    return Wrap(
      alignment: WrapAlignment.center,
      spacing: 14,
      runSpacing: 4,
      children: [
        for (final page in LegalPage.values)
          InkWell(
            onTap: () => openLegalPage(context, page),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Text(tr(page.label), style: style),
            ),
          ),
      ],
    );
  }
}
