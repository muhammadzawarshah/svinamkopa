import 'package:flutter/material.dart';

import '../theme/wedding_theme.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';

/// Lets the user point the app at the wedding backend (`apps/api`) at runtime.
///
/// On a real phone the built-in `10.0.2.2` default (Android emulator alias) is
/// unreachable, so every API call fails and the app shows demo data. Here the
/// user pastes their server's address — e.g. `http://192.168.1.20:4000` for a
/// dev machine on the same Wi-Fi, or an `https://` production URL — tests it,
/// and saves. The choice is persisted so it survives restarts.
Future<bool?> showServerSettingsDialog(BuildContext context) {
  return showDialog<bool>(
    context: context,
    builder: (_) => const _ServerSettingsDialog(),
  );
}

class _ServerSettingsDialog extends StatefulWidget {
  const _ServerSettingsDialog();

  @override
  State<_ServerSettingsDialog> createState() => _ServerSettingsDialogState();
}

class _ServerSettingsDialogState extends State<_ServerSettingsDialog> {
  late final TextEditingController _controller =
      TextEditingController(text: AppConfig.apiBaseUrl);
  bool _testing = false;
  String? _status;
  bool _ok = false;

  Future<void> _test() async {
    setState(() {
      _testing = true;
      _status = null;
    });
    // Apply the typed URL first so the health check probes the new server.
    await AppConfig.setApiBaseUrl(_controller.text);
    if (mounted) _controller.text = AppConfig.apiBaseUrl;
    final ok = await ApiService.instance.healthCheck();
    if (!mounted) return;
    setState(() {
      _testing = false;
      _ok = ok;
      _status = ok
          ? 'Connected ✓  Backend reachable.'
          : 'Could not reach the server. Check the address, that the API is running, and that the phone is on the same network.';
    });
  }

  Future<void> _save() async {
    await AppConfig.setApiBaseUrl(_controller.text);
    if (!mounted) return;
    Navigator.of(context).pop(true);
  }

  Future<void> _reset() async {
    await AppConfig.resetApiBaseUrl();
    if (!mounted) return;
    setState(() {
      _controller.text = AppConfig.apiBaseUrl;
      _status = null;
      _ok = false;
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Server settings'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Backend API address. On a real phone use your computer\'s LAN '
              'IP (e.g. http://192.168.1.20:4000), not localhost.',
              style: TextStyle(fontSize: 13),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _controller,
              keyboardType: TextInputType.url,
              autocorrect: false,
              decoration: InputDecoration(
                labelText: 'API base URL',
                hintText: 'http://192.168.1.20:4000',
                helperText: 'Default: ${AppConfig.defaultBaseUrl}',
                helperMaxLines: 2,
                prefixIcon: const Icon(Icons.dns_outlined),
              ),
            ),
            const SizedBox(height: 12),
            if (_status != null)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: (_ok ? WeddingColors.green : WeddingColors.red).withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: (_ok ? WeddingColors.green : WeddingColors.red).withValues(alpha: 0.4),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      _ok ? Icons.check_circle : Icons.error_outline,
                      size: 18,
                      color: _ok ? WeddingColors.green : WeddingColors.red,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(_status!, style: const TextStyle(fontSize: 12)),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: _testing ? null : _reset, child: const Text('Reset')),
        TextButton(
          onPressed: _testing ? null : _test,
          child: _testing
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('Test'),
        ),
        FilledButton(onPressed: _testing ? null : _save, child: const Text('Save')),
      ],
    );
  }
}
