import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/paper_background.dart';
import '../widgets/server_settings_dialog.dart';
import 'login_screen.dart';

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
      setState(() => _errorText = 'Enter the wedding code from your invitation.');
      return;
    }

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
            ? 'No wedding found with that code. Check the invitation.'
            : 'Cannot reach the server. Check your connection and try again.';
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

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 400),
                child: Container(
                  decoration: BoxDecoration(
                    color: WeddingColors.paper,
                    border: Border.all(color: WeddingColors.rose.withValues(alpha: 0.7)),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x575E3C37),
                        blurRadius: 80,
                        offset: Offset(0, 30),
                      ),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(34, 34, 34, 30),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Icon(
                          Icons.card_giftcard,
                          size: 42,
                          color: WeddingColors.rose,
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'Which wedding?',
                          textAlign: TextAlign.center,
                          style: WeddingType.sectionHeading.copyWith(fontSize: 40),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Enter the wedding code printed on your invitation. '
                          'You only do this once on this phone.',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 18),
                        TextField(
                          controller: _codeController,
                          textAlign: TextAlign.center,
                          textCapitalization: TextCapitalization.none,
                          autocorrect: false,
                          style: const TextStyle(
                            fontFamily: WeddingType.sans,
                            fontSize: 18,
                            letterSpacing: 2,
                            fontWeight: FontWeight.w700,
                            color: WeddingColors.ink,
                          ),
                          decoration: InputDecoration(
                            hintText: 'sara-bilal',
                            errorText: _errorText,
                            prefixIcon: const Icon(
                              Icons.favorite_outline,
                              color: WeddingColors.rose,
                            ),
                          ),
                          onSubmitted: (_) => _join(),
                        ),
                        const SizedBox(height: 18),
                        ElevatedButton.icon(
                          onPressed: _loading ? null : _join,
                          icon: _loading
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: WeddingColors.white,
                                  ),
                                )
                              : const Icon(Icons.arrow_forward, size: 20),
                          label: Text(_loading ? 'Checking...' : 'Continue'),
                        ),
                        const SizedBox(height: 10),
                        TextButton.icon(
                          onPressed: _loading
                              ? null
                              : () => showServerSettingsDialog(context),
                          icon: const Icon(Icons.dns_outlined, size: 18),
                          label: const Text('Server settings'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
