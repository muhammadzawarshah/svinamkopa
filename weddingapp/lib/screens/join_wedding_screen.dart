import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'studio/swinamkopa_onboarding_screen.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';
import '../widgets/studio/studio_home_widgets.dart';
import '../widgets/wedding_access_widgets.dart';
import '../widgets/server_settings_dialog.dart';
import 'login_screen.dart';
import '../l10n/i18n.dart';

/// The first thing a guest sees on a fresh install: which wedding is this?
///
/// One app serves every couple. The wedding code on the invitation picks the
/// workspace, and it is checked against the backend before it is saved — a
/// code that resolves to nothing must not be stored, or every later request
/// would quietly fall through to the wrong wedding's content.
class JoinWeddingScreen extends StatefulWidget {
  const JoinWeddingScreen({super.key});

  @override
  State<JoinWeddingScreen> createState() => _JoinWeddingScreenState();
}

class _JoinWeddingScreenState extends State<JoinWeddingScreen> {
  final TextEditingController _codeController = TextEditingController();
  String? _errorText;
  bool _loading = false;

  Future<void> _join() async {
    if (_loading) return;
    final code = _codeController.text.trim();
    if (code.isEmpty) {
      setState(
        () => _errorText = tr('Enter the wedding code from your invitation.'),
      );
      return;
    }

    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _loading = true;
      _errorText = null;
    });

    final wedding = await ApiService.instance.lookupWedding(code);
    if (!mounted) return;

    if (wedding == null) {
      setState(() {
        _loading = false;
        _errorText = AppConfig.backendOnline.value
            ? tr('No wedding found with that code. Check the invitation.')
            : tr('Cannot reach the server. Check your connection and try again.');
      });
      return;
    }

    await AppConfig.setTenant(
      wedding.slug,
      name: wedding.name,
      features: wedding.features,
    );
    if (!mounted) return;
    // The whole stack goes, not just this screen. A guest reached here either
    // from the splash or from the storefront, and once the phone is joined to
    // a wedding neither is anywhere to go back to.
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  void _back() {
    if (_loading) return;
    FocusManager.instance.primaryFocus?.unfocus();
    if (Navigator.canPop(context)) {
      Navigator.pop(context);
    } else {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => const SwinamkopaOnboardingScreen(welcome: true),
        ),
      );
    }
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_loading && Navigator.canPop(context),
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop && !_loading) _back();
    },
    child: WeddingAccessShell(
      title: tr('Which\n'),
      accent: 'wedding?',
      description:
          tr('Enter the wedding code on your invitation. We will take you to the right celebration.'),
      onBack: _back,
      busy: _loading,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AccessFormCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: HomeColors.blush,
                        borderRadius: BorderRadius.circular(13),
                      ),
                      child: const Icon(
                        Icons.confirmation_number_outlined,
                        color: HomeColors.rose,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            tr('Wedding code'),
                            style: TextStyle(
                              fontFamily: 'Karla',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w600,
                              color: HomeColors.ink,
                            ),
                          ),
                          SizedBox(height: 3),
                          Text(tr('From your invitation'), style: HomeTheme.small),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 20),
                TextField(
                  key: const ValueKey('wedding-invitation-code'),
                  controller: _codeController,
                  enabled: !_loading,
                  textCapitalization: TextCapitalization.none,
                  keyboardType: TextInputType.text,
                  textInputAction: TextInputAction.done,
                  autocorrect: false,
                  enableSuggestions: false,
                  style: const TextStyle(
                    fontFamily: 'Karla',
                    fontSize: 15,
                    fontWeight: FontWeight.w500,
                    color: HomeColors.ink,
                  ),
                  decoration: InputDecoration(
                    hintText: tr('e.g. sara-bilal'),
                    hintStyle: const TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w400,
                      color: Color(0xFF93997B),
                    ),
                    prefixIcon: const Icon(
                      Icons.tag_rounded,
                      size: 20,
                      color: HomeColors.rose,
                    ),
                    filled: true,
                    fillColor: HomeColors.surface2,
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 18,
                    ),
                    border: _border(HomeColors.line),
                    enabledBorder: _border(
                      _errorText != null ? HomeColors.rose : HomeColors.line,
                    ),
                    disabledBorder: _border(HomeColors.line),
                    focusedBorder: _border(HomeColors.rose, width: 1.5),
                  ),
                  onChanged: (_) {
                    if (_errorText != null) setState(() => _errorText = null);
                  },
                  onSubmitted: (_) => _join(),
                ),
                if (_errorText != null) AccessError(_errorText!),
                const SizedBox(height: 20),
                AccessButton(
                  label: tr('Find my wedding'),
                  busy: _loading,
                  onPressed: _join,
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: HomeColors.blush,
              borderRadius: BorderRadius.circular(15),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: EdgeInsets.only(top: 2),
                  child: Icon(
                    Icons.mail_outline_rounded,
                    size: 18,
                    color: HomeColors.rose,
                  ),
                ),
                SizedBox(width: 11),
                Expanded(
                  child: Text(
                    tr('Look for the code on your invitation, or ask your hosts to send it again.'),
                    style: HomeTheme.small,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          if (kDebugMode)
            TextButton.icon(
            onPressed: _loading
                ? null
                : () => showServerSettingsDialog(context),
            icon: const Icon(Icons.tune_rounded, size: 15),
            label: Text(tr('Connection settings')),
          ),
        ],
      ),
    ),
  );

  OutlineInputBorder _border(Color color, {double width = 1}) =>
      OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: BorderSide(color: color, width: width),
      );
}
