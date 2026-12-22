import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../config/studio_session.dart';
import '../../screens/studio/studio_auth_screen.dart';
import '../../screens/studio/workspace_screen.dart';
import '../../services/platform_api.dart';
import '../../theme/studio_theme.dart';
import '../workspace_ui.dart';
import '../../l10n/i18n.dart';

/// Public organizer catalogue uses the same prices as the website and console.
class OrganizerPricing extends StatefulWidget {
  const OrganizerPricing({super.key, this.api});
  final PlatformApi? api;
  @override
  State<OrganizerPricing> createState() => _OrganizerPricingState();
}

class _OrganizerPricingState extends State<OrganizerPricing> {
  late final PlatformApi _api = widget.api ?? workspaceApiOf(context);
  late Future<List<Json>> _packages = _api.organizerPackages();
  bool _buying = false;
  String? _error;
  Future<void> choose(Json package) async {
    if (_buying) return;
    setState(() {
      _buying = true;
      _error = null;
    });
    try {
      if (!StudioSession.isSignedIn) {
        final signedIn = await Navigator.push<bool>(
          context,
          MaterialPageRoute(
            builder: (_) => StudioAuthScreen(
              mode: StudioAuthMode.signup,
              initialAccountType: 'organizer',
              reason:
                  trArgs('Create an organizer account to choose {0}.', [package['name']]),
            ),
          ),
        );
        if (signedIn != true || !mounted) return;
      }
      final account = await _api.me();
      if (account.user.role != 'organizer_owner') {
        throw StudioException(
          tr('Sign in with the main organizer account to subscribe to a monthly plan.'),
        );
      }
      final checkout = object(
        await _api.workspace(
          'POST',
          '/organizer-packages/checkout',
          body: {'packageId': package['id']},
        ),
      );
      final uri = Uri.tryParse('${checkout['redirectUrl']}');
      if (uri == null ||
          uri.scheme != 'https' ||
          !await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw StudioException(tr('Could not open secure checkout.'));
      }
      if (mounted) {
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => const WorkspaceScreen(section: 'credits'),
          ),
        );
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _buying = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Json>>(
    future: _packages,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Padding(
          padding: EdgeInsets.all(30),
          child: Center(child: CircularProgressIndicator()),
        );
      }
      if (snapshot.hasError) {
        return Column(
          children: [
            Text('${snapshot.error}', textAlign: TextAlign.center),
            TextButton.icon(
              onPressed: () {
                setState(() {
                  _packages = _api.organizerPackages();
                });
              },
              icon: const Icon(Icons.refresh),
              label: Text(tr('Retry organizer packages')),
            ),
          ],
        );
      }
      final packages = snapshot.data ?? [];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            tr('Monthly plans for your business'),
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w600,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            tr('Start with 5 credits. Creating one wedding uses 1 credit.'),
            style: StudioTheme.small,
          ),
          const SizedBox(height: 18),
          if (packages.isEmpty)
            WorkspaceEmpty(
              tr('No organizer packages are available right now.'),
            ),
          for (final package in packages)
            Container(
              margin: const EdgeInsets.only(bottom: 16),
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(
                  color: package['featured'] == true
                      ? workspaceGreen
                      : const Color(0xFFDFE2D8),
                  width: package['featured'] == true ? 1.5 : 1,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (package['featured'] == true) ...[
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Chip(
                        label: Text(tr('Popular')),
                        visualDensity: VisualDensity.compact,
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  Text(
                    '${package['name']}',
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.w600,
                      color: StudioColors.ink,
                    ),
                  ),
                  if ('${package['tagline'] ?? ''}'.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text('${package['tagline']}', style: StudioTheme.small),
                  ],
                  const SizedBox(height: 20),
                  Text(
                    package['price'] == null
                        ? tr('Not available')
                        : money(package['price'], package['currency'] ?? 'EUR'),
                    style: const TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.w600,
                      color: workspaceGreen,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    package['unlimited'] == true
                        ? tr('Unlimited weddings')
                        : trArgs('{0} weddings every month', [package['credits']]),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(tr('Billed monthly · cancel any time'), style: StudioTheme.small),
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _buying || package['price'] == null
                        ? null
                        : () => choose(package),
                    style: FilledButton.styleFrom(
                      backgroundColor: workspaceGreen,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(double.infinity, 50),
                    ),
                    child: Text(_buying ? tr('Please wait...') : tr('Subscribe monthly')),
                  ),
                ],
              ),
            ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          Text(
            tr('Each month adds your plan\'s wedding credits. A wedding\'s first qualifying package purchase returns 1 credit.'),
            style: StudioTheme.small,
          ),
        ],
      );
    },
  );
}
