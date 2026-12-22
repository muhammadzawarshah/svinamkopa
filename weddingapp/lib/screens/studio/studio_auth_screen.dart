import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../services/platform_api.dart';
import '../../widgets/server_settings_dialog.dart';
import 'studio_dashboard_screen.dart';
import '../../l10n/i18n.dart';
import '../../widgets/language_toggle.dart';

enum StudioAuthMode { signup, login }

enum _Step { login, email, details, role, forgot, checkEmail, reset, code }

class StudioAuthScreen extends StatefulWidget {
  const StudioAuthScreen({
    super.key,
    this.mode = StudioAuthMode.signup,
    this.reason,
    this.resetToken,
    this.initialAccountType = 'couple',
  });
  final StudioAuthMode mode;
  final String initialAccountType;
  final String? reason, resetToken;
  @override
  State<StudioAuthScreen> createState() => _StudioAuthScreenState();
}

class _StudioAuthScreenState extends State<StudioAuthScreen> {
  final _scroll = ScrollController();
  final _email = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  final _code = TextEditingController();

  /// The emailed-code challenge for the sign-up, sign-in or reset in progress.
  CodeChallenge? _challenge;
  late _Step _step = widget.resetToken != null
      ? _Step.reset
      : widget.mode == StudioAuthMode.login
      ? _Step.login
      : _Step.email;
  late String _accountType = widget.initialAccountType == 'organizer'
      ? 'organizer'
      : 'couple';
  bool _busy = false, _hidden = true, _confirmHidden = true;
  String? _error;
  Timer? _timer;
  int _seconds = 0;

  @override
  void dispose() {
    for (final c in [_email, _name, _phone, _password, _confirm, _code]) {
      c.dispose();
    }
    _timer?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  void _go(_Step step) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _step = step;
      _error = null;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _scroll.hasClients) _scroll.jumpTo(0);
    });
  }

  void _back() {
    if (_busy) return;
    switch (_step) {
      case _Step.details:
        _go(_Step.email);
      case _Step.role:
        _go(_Step.details);
      case _Step.forgot:
      case _Step.checkEmail:
      case _Step.code:
        _go(_Step.login);
      case _Step.reset when _challenge != null:
        _go(_Step.forgot);
      default:
        Navigator.maybePop(context);
    }
  }

  bool _validEmail() =>
      RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_email.text.trim());
  bool _validPassword() =>
      _password.text.length >= 8 &&
      RegExp(r'[A-Za-z]').hasMatch(_password.text) &&
      RegExp(r'\d').hasMatch(_password.text);
  void _fail(String message) => setState(() => _error = message);
  bool _validCode() => RegExp(r'^\d{6}$').hasMatch(_code.text.trim());

  /// Counts down to when another code may be requested.
  void _startTimer(int seconds) {
    setState(() => _seconds = seconds);
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted || _seconds <= 1) timer.cancel();
      if (mounted) setState(() => _seconds = (_seconds - 1).clamp(0, seconds));
    });
  }

  /// A code is on its way: show the step that asks for it.
  void _awaitCode(CodeChallenge challenge, _Step step) {
    _challenge = challenge;
    _code.clear();
    _go(step);
    _startTimer(challenge.resendInSeconds);
  }

  Future<void> _resendCode() async {
    final challenge = _challenge;
    if (challenge == null || _busy || _seconds > 0) return;
    try {
      final wait = await PlatformApi.instance.resendCode(challenge.challenge);
      if (!mounted) return;
      _code.clear();
      setState(() => _error = null);
      _startTimer(wait);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(tr('A new code is on its way.'))),
      );
    } catch (error) {
      if (mounted) {
        _fail(
          error is StudioException
              ? error.message
              : tr('The code could not be sent.'),
        );
      }
    }
  }

  /// Signed in: back to whoever asked for it, or on to the dashboard.
  void _finish() {
    if (widget.reason != null) {
      Navigator.pop(context, true);
    } else {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const StudioDashboardScreen()),
      );
    }
  }

  Future<void> _submit() async {
    if (_busy) return;
    if (_step == _Step.email) {
      if (!_validEmail()) {
        _fail(tr('Enter a valid email address'));
        return;
      }
      _go(_Step.details);
      return;
    }
    if ((_step == _Step.code || (_step == _Step.reset && _challenge != null)) &&
        !_validCode()) {
      _fail(tr('Enter the 6-digit code from the email'));
      return;
    }
    if (_step == _Step.details || _step == _Step.reset) {
      if (_step == _Step.details && _name.text.trim().length < 2) {
        _fail(tr('Tell us your full name'));
        return;
      }
      if (_step == _Step.details &&
          !RegExp(r'^\+?[\d\s()\-]{7,25}$').hasMatch(_phone.text.trim())) {
        _fail(tr('Enter a valid contact number'));
        return;
      }
      if (_password.text != _confirm.text) {
        _fail(tr('Passwords do not match'));
        return;
      }
      if (!_validPassword()) {
        _fail(tr('Use at least 8 characters, with a letter and a number.'));
        return;
      }
      if (_step == _Step.details) {
        _go(_Step.role);
        return;
      }
    }
    if (_step == _Step.login && (!_validEmail() || _password.text.isEmpty)) {
      _fail(tr('Enter your email and password'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_step == _Step.code) {
        await PlatformApi.instance.verifyCode(
          _challenge!.challenge,
          _code.text.trim(),
        );
        if (mounted) _finish();
        return;
      }
      if (_step == _Step.reset && _challenge != null) {
        await PlatformApi.instance.resetPasswordWithCode(
          _challenge!.challenge,
          _code.text.trim(),
          _password.text,
        );
        if (mounted) _finish();
        return;
      }
      if (_step == _Step.reset) {
        await PlatformApi.instance.resetPassword(
          widget.resetToken!,
          _password.text,
        );
        if (!mounted) return;
        _go(_Step.checkEmail);
        await showDialog<void>(
          context: context,
          barrierDismissible: false,
          builder: (context) => Dialog(
            insetPadding: const EdgeInsets.all(24),
            backgroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(24),
            ),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.check_circle_outline_rounded,
                    color: _authCherry,
                    size: 64,
                  ),
                  const SizedBox(height: 20),
                  Text(
                    tr('Password Updated'),
                    style: _authText(
                      size: 20,
                    ).copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    tr('Your password has been successfully\nupdated.'),
                    textAlign: TextAlign.center,
                    style: _authText(color: _authMuted),
                  ),
                  const SizedBox(height: 16),
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text(
                      tr('Back to sign in'),
                      style: _authText(size: 14, color: _authCherry),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        if (mounted) _go(_Step.login);
        return;
      }
      // Both answer with a code sent by email; the session comes after it.
      final challenge = _step == _Step.role
          ? await PlatformApi.instance.signup(
              fullName: _name.text.trim(),
              email: _email.text.trim(),
              password: _password.text,
              accountType: _accountType,
              contactNumber: _phone.text.trim(),
            )
          : await PlatformApi.instance.login(
              email: _email.text.trim(),
              password: _password.text,
            );
      if (mounted) {
        if (challenge == null) {
          _finish();
        } else {
          if (challenge.rejoined) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  challenge.welcomeBackMessage ??
                      tr('Welcome back! Thanks for rejoining Svinamkopa.'),
                ),
                duration: const Duration(seconds: 5),
              ),
            );
          }
          _awaitCode(challenge, _Step.code);
        }
      }
    } catch (error) {
      if (mounted) {
        _fail(
          error is StudioException
              ? error.message
              : tr('Something went wrong. Please try again.'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendReset() async {
    if (_busy || _seconds > 0) return;
    if (!_validEmail()) {
      _fail(tr('Enter a valid email address'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final challenge = await PlatformApi.instance.forgotPassword(
        _email.text.trim(),
      );
      if (!mounted) return;
      _password.clear();
      _confirm.clear();
      _awaitCode(challenge, _Step.reset);
    } catch (error) {
      if (mounted) {
        _fail(
          error is StudioException
              ? error.message
              : tr('The reset email could not be sent.'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(
    String label,
    TextEditingController controller, {
    bool password = false,
    bool confirm = false,
    TextInputType? keyboard,
  }) {
    final id = controller == _code
        ? 'code'
        : controller == _email
        ? 'email'
        : controller == _name
        ? 'name'
        : controller == _phone
        ? 'phone'
        : confirm
        ? 'confirm'
        : 'password';
    final last =
        confirm ||
        (_step == _Step.login && password) ||
        (_step == _Step.code && id == 'code');
    final hint = switch (id) {
      'email' => 'you@example.com',
      'name' => tr('Your full name'),
      'phone' => '+44 7700 900000',
      'confirm' => tr('Enter your password again'),
      'code' => tr('6-digit code'),
      _ => _step == _Step.login ? tr('Your password') : tr('Create a strong password'),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: _authText(size: 12, weight: FontWeight.w600)),
          const SizedBox(height: 8),
          TextField(
            key: ValueKey('auth-$id'),
            controller: controller,
            enabled: !_busy,
            keyboardType: keyboard,
            obscureText: password && (confirm ? _confirmHidden : _hidden),
            autocorrect: !password && keyboard != TextInputType.emailAddress,
            enableSuggestions: !password,
            textCapitalization: controller == _name
                ? TextCapitalization.words
                : TextCapitalization.none,
            textInputAction:
                last || _step == _Step.email || _step == _Step.forgot
                ? TextInputAction.done
                : TextInputAction.next,
            autofillHints: [
              switch (id) {
                'email' => AutofillHints.email,
                'name' => AutofillHints.name,
                'phone' => AutofillHints.telephoneNumber,
                'code' => AutofillHints.oneTimeCode,
                _ =>
                  _step == _Step.login
                      ? AutofillHints.password
                      : AutofillHints.newPassword,
              },
            ],
            onSubmitted: (_) {
              if (_step == _Step.forgot) {
                _sendReset();
              } else if (last || _step == _Step.email) {
                _submit();
              } else {
                FocusScope.of(context).nextFocus();
              }
            },
            inputFormatters: id == 'code'
                ? [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(6),
                  ]
                : null,
            onChanged: (_) {
              if (password && !confirm) setState(() {});
            },
            style: _authText(size: 14),
            decoration: InputDecoration(
              hintText: hint,
              hintStyle: _authText(size: 13, color: const Color(0xFF5C5F55)),
              filled: true,
              fillColor: Colors.white,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 17,
              ),
              border: _authBorder(_authLine),
              enabledBorder: _authBorder(_authLine),
              disabledBorder: _authBorder(_authLine),
              focusedBorder: _authBorder(_authCherry, width: 1.5),
              suffixIcon: password
                  ? IconButton(
                      tooltip: (confirm ? _confirmHidden : _hidden)
                          ? tr('Show password')
                          : tr('Hide password'),
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                              if (confirm) {
                                _confirmHidden = !_confirmHidden;
                              } else {
                                _hidden = !_hidden;
                              }
                            }),
                      icon: Icon(
                        (confirm ? _confirmHidden : _hidden)
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                        size: 20,
                        color: _authMuted,
                      ),
                    )
                  : null,
            ),
          ),
        ],
      ),
    );
  }

  Widget _passwordGuide() => Padding(
    padding: const EdgeInsets.only(bottom: 20),
    child: Wrap(
      spacing: 14,
      runSpacing: 8,
      children: [
        _rule(tr('8+ characters'), _password.text.length >= 8),
        _rule(tr('A letter'), RegExp(r'[A-Za-z]').hasMatch(_password.text)),
        _rule(tr('A number'), RegExp(r'\d').hasMatch(_password.text)),
      ],
    ),
  );

  Widget _rule(String text, bool met) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(
        met ? Icons.check_circle_rounded : Icons.circle_outlined,
        size: 13,
        color: met ? _authCherry : _authMuted,
      ),
      const SizedBox(width: 5),
      Text(
        text,
        style: _authText(size: 10, color: met ? _authCherry : _authMuted),
      ),
    ],
  );

  Widget _role(String value, String title, String description, IconData icon) {
    final selected = _accountType == value;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Semantics(
        selected: selected,
        button: true,
        child: Material(
          color: selected ? const Color(0xFFF3F1EB) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            key: ValueKey('auth-role-$value'),
            onTap: _busy ? null : () => setState(() => _accountType = value),
            borderRadius: BorderRadius.circular(16),
            child: AnimatedContainer(
              duration: MediaQuery.disableAnimationsOf(context)
                  ? Duration.zero
                  : const Duration(milliseconds: 200),
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: selected ? _authCherry : _authLine,
                  width: selected ? 1.5 : 1,
                ),
              ),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: selected ? _authCherry : const Color(0xFFF5F3ED),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Icon(
                      icon,
                      color: selected ? Colors.white : _authCherry,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: _authText(size: 14, weight: FontWeight.w600),
                        ),
                        const SizedBox(height: 5),
                        Text(
                          description,
                          style: _authText(size: 12, color: _authMuted),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Icon(
                    selected
                        ? Icons.radio_button_checked
                        : Icons.radio_button_off,
                    color: selected ? _authCherry : _authLine,
                    size: 20,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _button(
    String label,
    VoidCallback? onPressed, {
    bool secondary = false,
  }) => SizedBox(
    width: double.infinity,
    child: FilledButton(
      onPressed: _busy ? null : onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: secondary ? Colors.white : _authCherry,
        foregroundColor: secondary ? _authCherry : Colors.white,
        disabledBackgroundColor: const Color(0xFFD6D8CC),
        disabledForegroundColor: _authWine,
        minimumSize: const Size.fromHeight(54),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 16),
        shape: StadiumBorder(
          side: secondary
              ? const BorderSide(color: _authLine)
              : BorderSide.none,
        ),
        textStyle: const TextStyle(
          fontFamily: 'Karla',
          fontSize: 14,
          fontWeight: FontWeight.w600,
        ),
      ),
      child: _busy && !secondary
          ? const SizedBox(
              width: 20,
              height: 20,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: Colors.white,
              ),
            )
          : Row(
              children: [
                const SizedBox(width: 28),
                Expanded(child: Text(label, textAlign: TextAlign.center)),
                const SizedBox(width: 10),
                const Icon(Icons.arrow_forward_rounded, size: 18),
              ],
            ),
    ),
  );

  Widget _progress() {
    if (MediaQuery.textScalerOf(context).scale(10) > 14) {
      final step = _step == _Step.email
          ? 1
          : _step == _Step.details
          ? 2
          : 3;
      return Padding(
        padding: const EdgeInsets.only(bottom: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              trArgs('Step {0} of 3', [step]),
              style: _authText(size: 12, color: _authCherry),
            ),
            const SizedBox(height: 10),
            LinearProgressIndicator(
              value: step / 3,
              color: _authCherry,
              backgroundColor: _authLine,
              minHeight: 3,
            ),
          ],
        ),
      );
    }
    final current = _step == _Step.email
        ? 0
        : _step == _Step.details
        ? 1
        : 2;
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Row(
        children: [
          for (var i = 0; i < 3; i++) ...[
            if (i > 0)
              Expanded(
                child: Container(
                  height: 1,
                  margin: const EdgeInsets.symmetric(horizontal: 8),
                  color: i <= current ? _authCherry : _authLine,
                ),
              ),
            Semantics(
              label: trArgs('Step {0}: {1}', [i + 1, ['Email', 'Details', 'About you'][i]]),
              selected: i == current,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 22,
                    height: 22,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: i <= current ? _authCherry : Colors.white,
                      border: Border.all(
                        color: i <= current ? _authCherry : _authLine,
                      ),
                    ),
                    child: i < current
                        ? const Icon(
                            Icons.check_rounded,
                            color: Colors.white,
                            size: 13,
                          )
                        : Text(
                            '${i + 1}',
                            style: _authText(
                              size: 10,
                              color: i == current ? Colors.white : _authMuted,
                            ),
                          ),
                  ),
                  const SizedBox(width: 5),
                  Text(
                    [tr('Email'), tr('Details'), tr('About you')][i],
                    style: _authText(
                      size: 10,
                      color: i == current ? _authCherry : _authMuted,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _hero(bool compact) => SizedBox(
    height: (compact ? 138.0 : 196.0) + MediaQuery.paddingOf(context).top,
    child: Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(
          'assets/marketing/onboarding-day.webp',
          fit: BoxFit.cover,
          alignment: const Alignment(.65, -.2),
          excludeFromSemantics: true,
        ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xE63E4832), Color(0x663E4832)],
            ),
          ),
        ),
        Positioned(
          top: MediaQuery.paddingOf(context).top + 12,
          left: 14,
          right: 24,
          child: Row(
            children: [
              IconButton(
                tooltip: tr('Back'),
                onPressed: _busy ? null : _back,
                style: IconButton.styleFrom(
                  foregroundColor: Colors.white,
                  backgroundColor: Colors.white.withValues(alpha: .1),
                ),
                icon: const Icon(Icons.arrow_back_rounded, size: 20),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    'Svinamkopa',
                    style: TextStyle(
                      fontFamily: 'Italiana',
                      fontSize: 24,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
              const LanguageToggle(light: true),
              const SizedBox(width: 10),
              const Icon(
                Icons.favorite_border_rounded,
                color: Color(0xFFBFC4AE),
                size: 20,
              ),
            ],
          ),
        ),
        Positioned(
          left: 28,
          bottom: 34,
          right: 28,
          child: Text(
            tr('YOUR MOMENTS, FOREVER'),
            style: _authText(
              size: 9,
              color: const Color(0xFFBFC4AE),
              weight: FontWeight.w600,
            ).copyWith(letterSpacing: 2.1),
          ),
        ),
        const Positioned(
          left: 0,
          right: 0,
          bottom: -1,
          height: 20,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: _authIvory,
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
            ),
          ),
        ),
      ],
    ),
  );

  Widget _errorNotice() => Semantics(
    liveRegion: true,
    child: Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 18),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF1EFE8),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: _authLine),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline_rounded, color: _authCherry, size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              _error!,
              style: _authText(size: 12, color: _authCherry),
            ),
          ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final signup = [_Step.email, _Step.details, _Step.role].contains(_step);
    final compact = [
      _Step.details,
      _Step.role,
      _Step.reset,
      _Step.checkEmail,
      _Step.code,
    ].contains(_step);
    final (title, accent, description) = switch (_step) {
      _Step.login => (
        tr('Welcome '),
        'back.',
        tr('Your favourite moments are waiting. Sign in to your private space.'),
      ),
      _Step.email => (
        tr('Create your\n'),
        'account.',
        tr('Start a beautiful new chapter with the people you love.'),
      ),
      _Step.details => (
        tr('A little about '),
        'you.',
        tr('The details that make this space yours.'),
      ),
      _Step.role => (
        tr('Made for your\n'),
        'celebration.',
        tr('Tell us how you will be using Svinamkopa.'),
      ),
      _Step.forgot => (
        tr('A fresh '),
        'start.',
        tr('Enter your email and we will send you a 6-digit code to reset your password.'),
      ),
      _Step.checkEmail => (
        tr('Check your\n'),
        'inbox.',
        trArgs('If an account exists for {0}, a reset link will arrive shortly.', [_email.text.trim()]),
      ),
      _Step.reset => (
        tr('Your new\n'),
        'password.',
        _challenge != null
            ? trArgs('Enter the 6-digit code we sent to {0}, then choose a new password.', [_challenge!.email])
            : tr('Choose a strong password to keep your memories private.'),
      ),
      _Step.code => (
        tr('Check your\n'),
        'inbox.',
        _challenge?.purpose == 'signup'
            ? trArgs('We sent a 6-digit code to {0} to confirm it. It works for {1} minutes.', [_challenge?.email ?? 'your email', _challenge?.expiresInMinutes ?? 10])
            : trArgs('For your security, we sent a 6-digit sign-in code to {0}. It works for {1} minutes.', [_challenge?.email ?? 'your email', _challenge?.expiresInMinutes ?? 10]),
      ),
    };
    return Theme(
      data: ThemeData(
        useMaterial3: true,
        fontFamily: 'Karla',
        scaffoldBackgroundColor: _authIvory,
        colorScheme: ColorScheme.fromSeed(
          seedColor: _authCherry,
          primary: _authCherry,
          surface: _authIvory,
          onSurface: _authInk,
        ),
        textButtonTheme: TextButtonThemeData(
          style: TextButton.styleFrom(
            foregroundColor: _authCherry,
            minimumSize: const Size(48, 48),
            textStyle: const TextStyle(
              fontFamily: 'Karla',
              fontSize: 13.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light.copyWith(
          statusBarColor: Colors.transparent,
          systemNavigationBarColor: _authIvory,
          systemNavigationBarIconBrightness: Brightness.dark,
        ),
        child: Scaffold(
          backgroundColor: _authIvory,
          body: Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: ColoredBox(
                color: _authIvory,
                child: SafeArea(
                  top: false,
                  child: AutofillGroup(
                    child: SingleChildScrollView(
                      controller: _scroll,
                      keyboardDismissBehavior:
                          ScrollViewKeyboardDismissBehavior.onDrag,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _hero(compact),
                          Padding(
                            padding: const EdgeInsets.fromLTRB(26, 20, 26, 24),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (signup) _progress(),
                                if (_step == _Step.checkEmail) ...[
                                  Container(
                                    width: 56,
                                    height: 56,
                                    decoration: const BoxDecoration(
                                      color: Color(0xFFECE9E0),
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(
                                      Icons.mark_email_read_outlined,
                                      color: _authCherry,
                                      size: 26,
                                    ),
                                  ),
                                  const SizedBox(height: 18),
                                ],
                                Text.rich(
                                  TextSpan(
                                    children: [
                                      TextSpan(text: title),
                                      TextSpan(
                                        text: accent,
                                        style: const TextStyle(
                                          color: _authCherry,
                                          fontStyle: FontStyle.italic,
                                        ),
                                      ),
                                    ],
                                  ),
                                  key: ValueKey('auth-heading-${_step.name}'),
                                  style: const TextStyle(
                                    fontFamily: 'Cormorant Garamond',
                                    fontWeight: FontWeight.w700,
                                    fontVariations: [
                                      FontVariation('wght', 700),
                                    ],
                                    fontSize: 34,
                                    height: 1.12,
                                    letterSpacing: -.7,
                                    color: _authInk,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  description,
                                  style: _authText(size: 13, color: _authMuted),
                                ),
                                if (widget.reason != null &&
                                    _step == _Step.login) ...[
                                  const SizedBox(height: 12),
                                  Text(
                                    widget.reason!,
                                    style: _authText(
                                      size: 12,
                                      color: _authCherry,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 26),
                                if ([
                                  _Step.login,
                                  _Step.email,
                                  _Step.forgot,
                                ].contains(_step))
                                  _field(
                                    tr('Email address'),
                                    _email,
                                    keyboard: TextInputType.emailAddress,
                                  ),
                                if (_step == _Step.code ||
                                    (_step == _Step.reset &&
                                        _challenge != null))
                                  _field(
                                    tr('6-digit code'),
                                    _code,
                                    keyboard: TextInputType.number,
                                  ),
                                if (_step == _Step.login)
                                  _field(tr('Password'), _password, password: true),
                                if (_step == _Step.details) ...[
                                  _field(tr('Full name'), _name),
                                  _field(
                                    tr('Contact number'),
                                    _phone,
                                    keyboard: TextInputType.phone,
                                  ),
                                ],
                                if (_step == _Step.details ||
                                    _step == _Step.reset) ...[
                                  _field(
                                    _step == _Step.reset
                                        ? tr('New password')
                                        : tr('Password'),
                                    _password,
                                    password: true,
                                  ),
                                  _passwordGuide(),
                                  _field(
                                    tr('Confirm password'),
                                    _confirm,
                                    password: true,
                                    confirm: true,
                                  ),
                                ],
                                if (_step == _Step.role) ...[
                                  _role(
                                    'couple',
                                    tr('Our own celebration'),
                                    tr('A private space for me and my family.'),
                                    Icons.favorite_border_rounded,
                                  ),
                                  _role(
                                    'organizer',
                                    tr('Planning for someone'),
                                    tr('Create and manage a celebration for a client.'),
                                    Icons.event_note_outlined,
                                  ),
                                ],
                                if (_step == _Step.login)
                                  Align(
                                    alignment: Alignment.centerRight,
                                    child: TextButton(
                                      onPressed: _busy
                                          ? null
                                          : () => _go(_Step.forgot),
                                      child: Text(tr('Forgot password?')),
                                    ),
                                  ),
                                if (_error != null) _errorNotice(),
                                const SizedBox(height: 6),
                                if (_step == _Step.checkEmail) ...[
                                  _button(tr('Open email app'), () async {
                                    final opened = await launchUrl(
                                      Uri.parse('mailto:'),
                                    );
                                    if (!opened && mounted) {
                                      _fail(
                                        tr('Open your email app to follow the reset link.'),
                                      );
                                    }
                                  }),
                                  const SizedBox(height: 12),
                                  _button(
                                    _seconds > 0
                                        ? trArgs('Resend in {0}:{1}', [(_seconds ~/ 60).toString().padLeft(2, '0'), (_seconds % 60).toString().padLeft(2, '0')])
                                        : tr('Resend email'),
                                    _seconds > 0 ? null : _sendReset,
                                    secondary: true,
                                  ),
                                  Center(
                                    child: TextButton(
                                      onPressed: _busy
                                          ? null
                                          : () => _go(_Step.login),
                                      child: Text(tr('Back to sign in')),
                                    ),
                                  ),
                                ] else
                                  _button(
                                    switch (_step) {
                                      _Step.login => tr('Sign in'),
                                      _Step.role => tr('Create account'),
                                      _Step.forgot => tr('Send reset code'),
                                      _Step.reset => tr('Save new password'),
                                      _Step.code => tr('Verify'),
                                      _ => tr('Continue'),
                                    },
                                    _step == _Step.forgot
                                        ? _sendReset
                                        : _submit,
                                  ),
                                if (_step == _Step.code ||
                                    (_step == _Step.reset &&
                                        _challenge != null))
                                  Center(
                                    child: TextButton(
                                      onPressed: _busy || _seconds > 0
                                          ? null
                                          : _resendCode,
                                      child: Text(
                                        _seconds > 0
                                            ? trArgs('Send a new code in {0}s', [_seconds])
                                            : tr('Send a new code'),
                                      ),
                                    ),
                                  ),
                                if (_step == _Step.login || signup) ...[
                                  const SizedBox(height: 14),
                                  Center(
                                    child: TextButton(
                                      onPressed: _busy
                                          ? null
                                          : () => _go(
                                              _step == _Step.login
                                                  ? _Step.email
                                                  : _Step.login,
                                            ),
                                      child: Text(
                                        _step == _Step.login
                                            ? tr('New here? Create an account')
                                            : tr('Already have an account? Sign in'),
                                        textAlign: TextAlign.center,
                                      ),
                                    ),
                                  ),
                                ],
                                if (_step == _Step.forgot && kDebugMode)
                                  Center(
                                    child: TextButton(
                                      onPressed: () =>
                                          showServerSettingsDialog(context),
                                      child: Text(
                                        tr('Need help connecting?'),
                                      ),
                                    ),
                                  ),
                                const SizedBox(height: 22),
                                const Divider(color: _authLine, height: 1),
                                const SizedBox(height: 18),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    const Icon(
                                      Icons.lock_outline_rounded,
                                      size: 13,
                                      color: _authMuted,
                                    ),
                                    const SizedBox(width: 7),
                                    Flexible(
                                      child: Text(
                                        tr('Your memories. Your private space.'),
                                        textAlign: TextAlign.center,
                                        style: _authText(
                                          size: 10,
                                          color: _authMuted,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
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
      ),
    );
  }
}

const _authCherry = Color(0xFF7C8069);
const _authWine = Color(0xFF3E4832);
const _authIvory = Color(0xFFFCFAF6);
const _authInk = Color(0xFF555C4C);
const _authMuted = Color(0xFF5C5F55);
const _authLine = Color(0xFFE5E1D8);

TextStyle _authText({
  double size = 14,
  Color color = _authInk,
  FontWeight weight = FontWeight.w400,
}) => TextStyle(
  fontFamily: 'Karla',
  fontSize: size,
  height: 1.55,
  color: color,
  fontWeight: weight,
);

OutlineInputBorder _authBorder(Color color, {double width = 1}) =>
    OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide(color: color, width: width),
    );
