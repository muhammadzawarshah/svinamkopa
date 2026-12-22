import 'package:flutter/material.dart';

import 'studio/studio_home_widgets.dart';

import '../config/app_config.dart';
import '../services/api_service.dart';
import '../l10n/i18n.dart';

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
  late final TextEditingController _controller = TextEditingController(
    text: AppConfig.apiBaseUrl,
  );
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
          ? tr('Connected. Your wedding server is ready.')
          : tr('Could not reach the server. Check the address, that the API is running, and that the phone is on the same network.');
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
  Widget build(BuildContext context) => Theme(
    data: HomeTheme.themeData,
    child: PopScope(
      canPop: !_testing,
      child: Dialog(
        backgroundColor: HomeColors.surface2,
        surfaceTintColor: Colors.transparent,
        insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.fromLTRB(24, 16, 12, 18),
                  color: HomeColors.wine,
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: .1),
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: const Icon(
                          Icons.wifi_rounded,
                          color: HomeColors.roseSoft,
                          size: 24,
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          tr('STAY CONNECTED'),
                          style: TextStyle(
                            color: HomeColors.roseSoft,
                            fontSize: 12,
                            letterSpacing: 1.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: tr('Close'),
                        onPressed: _testing
                            ? null
                            : () => Navigator.pop(context),
                        icon: const Icon(
                          Icons.close_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      HomeHeading(
                        tr('Connection '),
                        accent: 'settings',
                        size: 28,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        tr('Connect to the server that keeps your wedding moments together.'),
                        style: HomeTheme.body,
                      ),
                      const SizedBox(height: 24),
                      Text(
                        tr('Server address'),
                        style: TextStyle(
                          color: HomeColors.ink,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _controller,
                        enabled: !_testing,
                        keyboardType: TextInputType.url,
                        textInputAction: TextInputAction.done,
                        autocorrect: false,
                        enableSuggestions: false,
                        style: const TextStyle(
                          fontSize: 14.5,
                          color: HomeColors.ink,
                        ),
                        onChanged: (_) {
                          if (_status != null) setState(() => _status = null);
                        },
                        decoration: const InputDecoration(
                          hintText: 'https://your-server.com/api',
                          prefixIcon: Icon(Icons.dns_outlined, size: 20),
                          contentPadding: EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 18,
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: HomeColors.blush,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.info_outline_rounded,
                              size: 18,
                              color: HomeColors.rose,
                            ),
                            SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                tr('Use the address shared by your host. For a local server, keep your phone and computer on the same Wi-Fi.'),
                                style: HomeTheme.small,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (_status != null) ...[
                        const SizedBox(height: 16),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: (_ok ? HomeColors.green : HomeColors.red)
                                .withValues(alpha: .08),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: (_ok ? HomeColors.green : HomeColors.red)
                                  .withValues(alpha: .25),
                            ),
                          ),
                          child: Semantics(
                            liveRegion: true,
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  _ok
                                      ? Icons.check_circle_outline_rounded
                                      : Icons.error_outline_rounded,
                                  size: 18,
                                  color: _ok
                                      ? HomeColors.green
                                      : HomeColors.red,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(_status!, style: HomeTheme.small),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 24),
                      OutlinedButton.icon(
                        onPressed: _testing ? null : _test,
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(double.infinity, 50),
                          side: const BorderSide(color: HomeColors.line),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        icon: _testing
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.network_check_rounded, size: 19),
                        label: Text(
                          _testing
                              ? tr('Checking connection...')
                              : tr('Test connection'),
                        ),
                      ),
                      const SizedBox(height: 10),
                      FilledButton.icon(
                        onPressed: _testing ? null : _save,
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(double.infinity, 52),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        icon: const Icon(Icons.check_rounded, size: 19),
                        label: Text(tr('Save connection')),
                      ),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: _testing ? null : _reset,
                        child: Text(tr('Restore default address')),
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
  );
}
