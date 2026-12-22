import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../widgets/studio/studio_home_widgets.dart';
import '../widgets/wedding_access_widgets.dart';
import '../widgets/server_settings_dialog.dart';
import 'home_screen.dart';
import 'studio/swinamkopa_onboarding_screen.dart';
import '../widgets/animated_emoji.dart';
import '../l10n/i18n.dart';

class GuestEntryScreen extends StatefulWidget {
  const GuestEntryScreen({super.key});
  @override
  State<GuestEntryScreen> createState() => _GuestEntryScreenState();
}

class _GuestEntryScreenState extends State<GuestEntryScreen> {
  final _wedding = TextEditingController();
  final _code = TextEditingController();
  String? _error;
  bool _busy = false;

  Future<void> _join() async {
    if (_busy) return;
    if (_wedding.text.trim().isEmpty) {
      setState(() => _error = tr('Enter the wedding name from your invitation.'));
      return;
    }
    if (!RegExp(r'^\d{4}$').hasMatch(_code.text)) {
      setState(() => _error = tr('Enter all 4 digits of your guest code.'));
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiService.instance.joinGuestWedding(
        _wedding.text.trim(),
        _code.text,
      );
      if (!mounted) return;
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
        (_) => false,
      );
    } on GuestJoinException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = tr('Could not join the wedding. Please try again.'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _back() {
    if (_busy) return;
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

  void _clearError(String _) {
    if (_error != null) setState(() => _error = null);
  }

  @override
  void dispose() {
    _wedding.dispose();
    _code.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy && Navigator.canPop(context),
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) _back();
    },
    child: WeddingAccessShell(
      onBack: _back,
      busy: _busy,
      title: tr('Be part of\n'),
      accent: tr('their day.'),
      description:
          tr('Enter the wedding name and your guest code to join the celebration. 🎉'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AccessFormCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  tr('Wedding name'),
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: HomeColors.ink,
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  key: const ValueKey('guest-wedding-name'),
                  controller: _wedding,
                  enabled: !_busy,
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.next,
                  autocorrect: false,
                  onChanged: _clearError,
                  decoration: InputDecoration(
                    hintText: tr('e.g. Alex & Jamie'),
                    prefixIcon: Icon(Icons.favorite_border_rounded, size: 20),
                    helperText:
                        tr('Use the name or unique wedding ID on your invitation.'),
                    helperMaxLines: 3,
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  tr('Your guest code'),
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: HomeColors.ink,
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 12),
                InvitationPinField(
                  controller: _code,
                  enabled: !_busy,
                  hasError: _error != null,
                  onChanged: _clearError,
                  onSubmitted: _join,
                ),
                if (_error != null) AccessError(_error!),
                const SizedBox(height: 24),
                AccessButton(
                  label: tr('Join the wedding'),
                  busy: _busy,
                  onPressed: _join,
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          EmojiText(
            tr('Your invitation is all you need. No account required. 💌'),
            textAlign: TextAlign.center,
            style: HomeTheme.small,
          ),
          const SizedBox(height: 8),
          if (kDebugMode)
            TextButton.icon(
            onPressed: _busy ? null : () => showServerSettingsDialog(context),
            icon: const Icon(Icons.tune_rounded, size: 16),
            label: Text(tr('Connection settings')),
          ),
        ],
      ),
    ),
  );
}
