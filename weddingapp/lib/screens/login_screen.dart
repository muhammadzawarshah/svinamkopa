import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'studio/swinamkopa_onboarding_screen.dart';
import '../config/app_config.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../widgets/studio/studio_home_widgets.dart';
import '../widgets/wedding_access_widgets.dart';
import '../widgets/server_settings_dialog.dart';
import 'admin_dashboard_screen.dart';
import 'home_screen.dart';
import 'join_wedding_screen.dart';
import '../l10n/i18n.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _codeController = TextEditingController();
  String? _errorText;
  bool _loading = false;

  Future<void> _login() async {
    if (_loading) return;
    final code = _codeController.text.trim();
    if (!RegExp(r'^\d{4}$').hasMatch(code)) {
      setState(
        () => _errorText = tr('Please enter all 4 digits of your access code.'),
      );
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _loading = true;
      _errorText = null;
    });
    final user = await ApiService.instance.login(code);
    if (!mounted) return;
    if (user == null) {
      setState(() {
        _loading = false;
        _errorText = tr('Invalid code. Please check with the wedding host.');
      });
      return;
    }
    if (user.role == UserRole.guest) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
      return;
    }
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => AdminDashboardScreen(admin: user)),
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
      onBack: _back,
      title: tr('A little code.\n'),
      accent: tr('A beautiful day.'),
      description:
          tr('Enter the 4-digit access code your hosts shared with you to open their celebration.'),
      weddingName: AppConfig.tenantName,
      busy: _loading,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AccessFormCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  tr('Your access code'),
                  style: TextStyle(
                    fontFamily: 'Karla',
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: HomeColors.ink,
                  ),
                ),
                const SizedBox(height: 16),
                InvitationPinField(
                  controller: _codeController,
                  enabled: !_loading,
                  hasError: _errorText != null,
                  onSubmitted: _login,
                  onChanged: (_) {
                    if (_errorText != null) setState(() => _errorText = null);
                  },
                ),
                if (_errorText != null) AccessError(_errorText!),
                const SizedBox(height: 20),
                AccessButton(
                  label: tr('Enter the celebration'),
                  busy: _loading,
                  onPressed: _login,
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          Text(
            tr('Need a code? You can find it on your invitation or ask your hosts.'),
            textAlign: TextAlign.center,
            style: HomeTheme.small,
          ),
          const SizedBox(height: 12),
          TextButton(
            onPressed: _loading
                ? null
                : () async {
                    await AppConfig.clearTenant();
                    if (!context.mounted) return;
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const JoinWeddingScreen(),
                      ),
                    );
                  },
            child: Text(
              tr('Join a different wedding'),
              textAlign: TextAlign.center,
            ),
          ),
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
}
