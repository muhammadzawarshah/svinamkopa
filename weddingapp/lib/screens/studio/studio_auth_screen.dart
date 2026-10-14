import 'dart:async';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../services/platform_api.dart';
import '../../widgets/server_settings_dialog.dart';
import 'studio_dashboard_screen.dart';
import 'swinamkopa_ui.dart';

enum StudioAuthMode { signup, login }

enum _Step { login, email, details, role, forgot, checkEmail, reset }

class StudioAuthScreen extends StatefulWidget {
  const StudioAuthScreen({
    super.key,
    this.mode = StudioAuthMode.signup,
    this.reason,
    this.resetToken,
  });
  final StudioAuthMode mode;
  final String? reason, resetToken;
  @override
  State<StudioAuthScreen> createState() => _StudioAuthScreenState();
}

class _StudioAuthScreenState extends State<StudioAuthScreen> {
  final _email = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  late _Step _step = widget.resetToken != null
      ? _Step.reset
      : widget.mode == StudioAuthMode.login
      ? _Step.login
      : _Step.email;
  String _accountType = 'couple';
  bool _busy = false, _hidden = true, _confirmHidden = true;
  String? _error;
  Timer? _timer;
  int _seconds = 0;

  @override
  void dispose() {
    for (final c in [_email, _name, _phone, _password, _confirm]) {
      c.dispose();
    }
    _timer?.cancel();
    super.dispose();
  }

  void _go(_Step step) => setState(() {
    _step = step;
    _error = null;
  });
  void _back() {
    if (_busy) return;
    switch (_step) {
      case _Step.details:
        _go(_Step.email);
      case _Step.role:
        _go(_Step.details);
      case _Step.forgot:
      case _Step.checkEmail:
        _go(_Step.login);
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

  Future<void> _submit() async {
    if (_busy) return;
    if (_step == _Step.email) {
      if (!_validEmail()) {
        _fail('Enter a valid email address');
        return;
      }
      _go(_Step.details);
      return;
    }
    if (_step == _Step.details || _step == _Step.reset) {
      if (_step == _Step.details && _name.text.trim().length < 2) {
        _fail('Tell us your full name');
        return;
      }
      if (_step == _Step.details &&
          !RegExp(r'^\+?[\d\s()\-]{7,25}$').hasMatch(_phone.text.trim())) {
        _fail('Enter a valid contact number');
        return;
      }
      if (_password.text != _confirm.text) {
        _fail('Passwords do not match');
        return;
      }
      if (!_validPassword()) {
        _fail('Use at least 8 characters, with a letter and a number.');
        return;
      }
      if (_step == _Step.details) {
        _go(_Step.role);
        return;
      }
    }
    if (_step == _Step.login && (!_validEmail() || _password.text.isEmpty)) {
      _fail('Enter your email and password');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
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
                  SizedBox(width: 68, height: 68, child: swAsset('shield')),
                  const SizedBox(height: 20),
                  Text(
                    'Password Updated',
                    style: swText(
                      size: 20,
                    ).copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Your password has been successfully\nupdated.',
                    textAlign: TextAlign.center,
                    style: swText(color: swMuted),
                  ),
                  const SizedBox(height: 16),
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text('Cancel', style: swText(size: 18)),
                  ),
                ],
              ),
            ),
          ),
        );
        if (mounted) _go(_Step.login);
        return;
      }
      if (_step == _Step.role) {
        await PlatformApi.instance.signup(
          fullName: _name.text.trim(),
          email: _email.text.trim(),
          password: _password.text,
          accountType: _accountType,
          contactNumber: _phone.text.trim(),
        );
      } else {
        await PlatformApi.instance.login(
          email: _email.text.trim(),
          password: _password.text,
        );
      }
      if (!mounted) return;
      if (widget.reason != null) {
        Navigator.pop(context, true);
      } else {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const StudioDashboardScreen()),
        );
      }
    } catch (error) {
      if (mounted)
        _fail(
          error is StudioException
              ? error.message
              : 'Something went wrong. Please try again.',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendReset() async {
    if (_busy || _seconds > 0) return;
    if (!_validEmail()) {
      final entered = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          backgroundColor: swPaper,
          title: const Text('Email address'),
          content: TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(hintText: 'you@example.com'),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Reset Password'),
            ),
          ],
        ),
      );
      if (entered != true || !mounted) return;
      if (!_validEmail()) {
        _fail('Enter a valid email address');
        return;
      }
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await PlatformApi.instance.forgotPassword(_email.text.trim());
      if (!mounted) return;
      _go(_Step.checkEmail);
      setState(() => _seconds = 104);
      _timer?.cancel();
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (!mounted || _seconds <= 1) {
          timer.cancel();
        }
        if (mounted) setState(() => _seconds = (_seconds - 1).clamp(0, 104));
      });
    } catch (error) {
      if (mounted)
        _fail(
          error is StudioException
              ? error.message
              : 'The reset email could not be sent.',
        );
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
  }) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(label, style: swText()),
      const SizedBox(height: 8),
      SizedBox(
        height: 56,
        child: TextField(
          controller: controller,
          keyboardType: keyboard,
          obscureText: password && (confirm ? _confirmHidden : _hidden),
          autocorrect: !password && keyboard != TextInputType.emailAddress,
          enableSuggestions: !password,
          style: swText(size: 17, color: swMuted),
          decoration: InputDecoration(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 15,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(13),
              borderSide: const BorderSide(color: Color(0xFFD7D5CE)),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(13),
              borderSide: const BorderSide(color: Color(0xFFD7D5CE)),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(13),
              borderSide: const BorderSide(color: swGreen),
            ),
            suffixIcon: password
                ? IconButton(
                    tooltip: 'Show or hide password',
                    onPressed: () => setState(() {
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
                      size: 21,
                      color: swInk,
                    ),
                  )
                : null,
          ),
        ),
      ),
    ],
  );

  void _social() => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      backgroundColor: swPaper,
      title: const Text('Sign in with email'),
      content: const Text(
        'Google and Apple sign-in are not configured yet. Please use your email address.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Continue'),
        ),
      ],
    ),
  );

  Widget _socialButtons() => Column(
    children: [
      Text('Or log in with', style: swText(color: swMuted)),
      const SizedBox(height: 18),
      Row(
        children: [
          for (final provider in ['google', 'apple']) ...[
            if (provider == 'apple') const SizedBox(width: 16),
            Expanded(
              child: Semantics(
                label: 'Continue with $provider',
                button: true,
                child: Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(40),
                  elevation: 2,
                  shadowColor: Colors.black12,
                  child: InkWell(
                    onTap: _social,
                    borderRadius: BorderRadius.circular(40),
                    child: SizedBox(
                      height: 56,
                      child: Center(
                        child: SizedBox(
                          width: 28,
                          height: 30,
                          child: swAsset(provider),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    ],
  );

  Widget _role(String value, String title, String description, String asset) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          child: InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: _busy ? null : () => setState(() => _accountType = value),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: _accountType == value ? swGreen : Colors.transparent,
                ),
              ),
              child: Row(
                children: [
                  SizedBox(width: 68, height: 68, child: swAsset(asset)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: const TextStyle(
                            fontFamily: 'Cormorant Garamond',
                            fontSize: 23,
                            fontWeight: FontWeight.w600,
                            height: 1.1,
                          ),
                        ),
                        const SizedBox(height: 5),
                        Text(description, style: swText(color: swMuted)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) => SwCanvas(
    builder: (h) {
      final children = <Widget>[
        Positioned(
          left: 24,
          top: 40,
          width: 38,
          height: 38,
          child: swBack(_back, close: _step == _Step.checkEmail),
        ),
      ];
      if (_step == _Step.checkEmail) {
        children.addAll([
          Positioned(
            left: 108,
            right: 108,
            top: h * .30,
            height: 178,
            child: swAsset('email'),
          ),
          Positioned(
            left: 24,
            right: 24,
            top: h * .55,
            child: const SwHeading('Check Your Email', center: true),
          ),
          Positioned(
            left: 36,
            right: 36,
            top: h * .615,
            child: Text(
              'Follow the link in the email we sent to\n${_email.text.trim()}. The email can take\nup to 1 minute to arrive.',
              textAlign: TextAlign.center,
              style: swText(size: 17, color: swMuted),
            ),
          ),
          Positioned(
            left: 24,
            right: 24,
            bottom: 96,
            child: SwButton(
              'Open email to approve',
              onTap: () async {
                final opened = await launchUrl(Uri.parse('mailto:'));
                if (!opened && mounted)
                  _fail('Open your email app to follow the reset link.');
              },
            ),
          ),
          Positioned(
            left: 24,
            right: 24,
            bottom: 24,
            child: SwButton(
              _seconds > 0
                  ? 'Resend email ${(_seconds ~/ 60).toString().padLeft(2, '0')}:${(_seconds % 60).toString().padLeft(2, '0')}'
                  : 'Resend email',
              secondary: true,
              busy: _busy,
              onTap: _seconds > 0 ? null : _sendReset,
            ),
          ),
        ]);
      } else {
        final title = switch (_step) {
          _Step.login => 'Welcome Back',
          _Step.forgot => 'I’ve Forgotten My\nPassword',
          _Step.reset => 'Reset Your Password',
          _Step.role => 'Who Are You\nCreating It For?',
          _ => 'Create Your Account',
        };
        final subtitle = switch (_step) {
          _Step.login ||
          _Step.reset => 'Sign in to continue managing your event.',
          _Step.forgot =>
            'If you’re logged out and can’t remember\nyour password, we can send you an email on\nyou registered email with a link to reset it.',
          _Step.role => 'This helps us shape the right experience for\nyou.',
          _ => 'First, tell us a little about you.',
        };
        children.add(
          Positioned(
            left: 24,
            right: 24,
            top: 106,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SwHeading(title),
                SizedBox(height: _step == _Step.forgot ? 20 : 8),
                Text(subtitle, style: swText(size: 16, color: swMuted)),
                const SizedBox(height: 28),
                if (_step == _Step.login || _step == _Step.email)
                  _field(
                    _step == _Step.login ? 'Email' : 'Email address',
                    _email,
                    keyboard: TextInputType.emailAddress,
                  ),
                if (_step == _Step.login) ...[
                  const SizedBox(height: 24),
                  _field('Password', _password, password: true),
                ],
                if (_step == _Step.details) ...[
                  _field('Full name', _name),
                  const SizedBox(height: 16),
                  _field(
                    'Contact number',
                    _phone,
                    keyboard: TextInputType.phone,
                  ),
                  const SizedBox(height: 16),
                  _field('Password', _password, password: true),
                  const SizedBox(height: 16),
                  _field(
                    'Conform Password',
                    _confirm,
                    password: true,
                    confirm: true,
                  ),
                ],
                if (_step == _Step.reset) ...[
                  _field('New Password', _password, password: true),
                  const SizedBox(height: 24),
                  _field(
                    'Conform Password',
                    _confirm,
                    password: true,
                    confirm: true,
                  ),
                ],
                if (_step == _Step.role) ...[
                  const SizedBox(height: 6),
                  _role(
                    'couple',
                    'I’m Hosting My Own Event',
                    'I’m creating an event for\nmyself or my family',
                    'host',
                  ),
                  _role(
                    'organizer',
                    'I’m organizing for someone else',
                    'I’m helping plan or manage\nsomeone else’s event.',
                    'organizer',
                  ),
                ],
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _error!,
                    style: swText(size: 13, color: const Color(0xFFBC3D32)),
                  ),
                ],
                if (_step == _Step.login ||
                    _step == _Step.email ||
                    _step == _Step.forgot) ...[
                  const SizedBox(height: 22),
                  SizedBox(
                    width: double.infinity,
                    child: SwButton(
                      _step == _Step.login
                          ? 'Log in'
                          : _step == _Step.forgot
                          ? 'Reset Password'
                          : 'Proceed',
                      busy: _busy,
                      onTap: _step == _Step.forgot ? _sendReset : _submit,
                    ),
                  ),
                ],
                if (_step == _Step.login) ...[
                  const SizedBox(height: 16),
                  Center(
                    child: swLink(
                      'I’ve forgotten my password',
                      _busy ? null : () => _go(_Step.forgot),
                    ),
                  ),
                ],
                if (_step == _Step.forgot) ...[
                  const SizedBox(height: 12),
                  Center(
                    child: swLink(
                      'I still need help',
                      () => showServerSettingsDialog(context),
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
        if (_step == _Step.login || _step == _Step.email)
          children.add(
            Positioned(
              left: 24,
              right: 24,
              bottom: 24,
              child: _socialButtons(),
            ),
          );
        if (_step == _Step.details ||
            _step == _Step.role ||
            _step == _Step.reset) {
          children.add(
            Positioned(
              left: 0,
              right: 0,
              bottom: 102,
              child: Container(height: 1, color: const Color(0xFFEDEAE4)),
            ),
          );
          children.add(
            Positioned(
              left: 24,
              right: 24,
              bottom: 24,
              child: SwButton(
                _step == _Step.reset ? 'Proceed' : 'Continue',
                busy: _busy,
                onTap: _submit,
              ),
            ),
          );
        }
      }
      if (_step == _Step.checkEmail && _error != null)
        children.add(
          Positioned(
            left: 24,
            right: 24,
            bottom: 165,
            child: Text(_error!, style: swText(size: 13, color: Colors.red)),
          ),
        );
      return Stack(children: children);
    },
  );
}
