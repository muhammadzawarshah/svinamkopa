import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/paper_background.dart';
import '../widgets/server_settings_dialog.dart';
import 'admin_dashboard_screen.dart';
import 'home_screen.dart';
import 'join_wedding_screen.dart';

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

    if (code.isEmpty) {
      setState(() => _errorText = 'Please enter your 4 digit access code.');
      return;
    }

    setState(() {
      _loading = true;
      _errorText = null;
    });

    // Authenticates against the shared backend (apps/api); falls back to the
    // seeded offline codes when the server is unreachable.
    final user = await ApiService.instance.login(code);
    if (!mounted) return;

    if (user == null) {
      setState(() {
        _loading = false;
        _errorText = 'Invalid code. Please check with the wedding host.';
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

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // `.access-gate-panel` in `web/src/app/globals.css`: paper, a rose hairline,
    // the couple's name in the display serif, and one centred code field.
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 32),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 430),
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
                  padding: const EdgeInsets.all(34),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // `.access-logo` — the couple's photograph, framed.
                      Center(
                        child: Container(
                          width: 92,
                          height: 92,
                          decoration: BoxDecoration(
                            border: Border.all(color: WeddingColors.rose),
                            borderRadius: BorderRadius.circular(22),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Image.asset(
                            'assets/images/couple_login.jpg',
                            fit: BoxFit.cover,
                          ),
                        ),
                      ),
                      const SizedBox(height: 22),
                      Text(
                        // The couple this phone has joined, not a name baked
                        // into the build: one app serves them all.
                        AppConfig.tenantName.isNotEmpty
                            ? AppConfig.tenantName
                            : 'Private wedding',
                        textAlign: TextAlign.center,
                        style: WeddingType.sectionHeading.copyWith(fontSize: 44),
                      ),
                      const SizedBox(height: 9),
                      const Text(
                        'Enter the access code your hosts gave you.',
                        textAlign: TextAlign.center,
                        style: WeddingType.body,
                      ),
                      const SizedBox(height: 22),

                      // `.code-field`
                      TextField(
                        controller: _codeController,
                        keyboardType: TextInputType.number,
                        maxLength: 4,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: WeddingType.sans,
                          fontSize: 24,
                          letterSpacing: 12,
                          fontWeight: FontWeight.w700,
                          color: WeddingColors.ink,
                        ),
                        decoration: InputDecoration(
                          hintText: '••••',
                          counterText: '',
                          errorText: _errorText,
                          prefixIcon: const Icon(
                            Icons.lock_outline,
                            color: WeddingColors.rose,
                          ),
                        ),
                        onSubmitted: (_) => _login(),
                      ),
                      const SizedBox(height: 12),

                      ElevatedButton(
                        onPressed: _loading ? null : _login,
                        child: _loading
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: WeddingColors.white,
                                ),
                              )
                            : const Text('ENTER'),
                      ),
                      const SizedBox(height: 16),

                      // Codes differ per wedding, so there is nothing fixed to
                      // print here — only a way back out of the wrong one.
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
                        child: const Text('Join a different wedding'),
                      ),
                      TextButton(
                        onPressed: _loading
                            ? null
                            : () => showServerSettingsDialog(context),
                        child: const Text('Server settings'),
                      ),
                    ],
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
