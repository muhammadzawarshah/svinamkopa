import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../services/platform_api.dart';
import '../../l10n/i18n.dart';

String storageSize(num bytes) => bytes >= 1000000000
    ? '${(bytes / 1000000000).toStringAsFixed(2)} GB'
    : '${(bytes / 1000000).toStringAsFixed(1)} MB';

class CustomerDataCard extends StatefulWidget {
  const CustomerDataCard({required this.tenantId, super.key});
  final String tenantId;
  @override
  State<CustomerDataCard> createState() => _CustomerDataCardState();
}

class _CustomerDataCardState extends State<CustomerDataCard> {
  Map<String, dynamic>? _data;
  String? _error;
  bool _busy = false;
  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(CustomerDataCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tenantId != widget.tenantId) _load();
  }

  Future<void> _load() async {
    try {
      final data = await PlatformApi.instance.storage(widget.tenantId);
      if (mounted) {
        setState(() {
          _data = data;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    }
  }

  Future<void> _download() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final uri = await PlatformApi.instance.weddingDownload(widget.tenantId);
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw StudioException(
          tr('Could not open the download. Please try again.'),
        );
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              tr('ZIP download opened in your browser. Your wedding data stays unchanged.'),
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    final used = (data?['usedBytes'] as num?) ?? 0;
    final reserved = (data?['reservedBytes'] as num?) ?? 0;
    final limit = data?['limitBytes'] as num?;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              tr('Your wedding data'),
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              tr('Unlimited events. Download your photos, videos and wedding records.'),
            ),
            const SizedBox(height: 12),
            if (data != null) ...[
              if (limit == null)
                Text(
                  trArgs('{0} stored - storage allowance not set yet.', [storageSize(used)]),
                )
              else
                _StorageMeter(
                  used: used,
                  reserved: reserved,
                  limit: limit,
                  remaining: (data['remainingBytes'] as num?) ?? 0,
                ),
              if (reserved > 0)
                Text(
                  trArgs('{0} reserved for uploads in progress.', [storageSize(reserved)]),
                ),
              const SizedBox(height: 12),
              if (data['canDownload'] == true)
                FilledButton.icon(
                  onPressed: _busy ? null : _download,
                  icon: const Icon(Icons.folder_zip_outlined),
                  label: Text(
                    _busy ? tr('Preparing...') : tr('Download my wedding data'),
                  ),
                )
              else
                Text(
                  tr('Ask the wedding owner for full access to download all wedding data.'),
                ),
            ] else if (_error == null)
              const LinearProgressIndicator(),
            if (_error != null) ...[
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
              TextButton(onPressed: _load, child: Text(tr('Retry'))),
            ],
          ],
        ),
      ),
    );
  }
}

/// Used of allowed, as a bar that turns amber from 80% and red when full —
/// the same levels at which the owner is sent a notification.
class _StorageMeter extends StatelessWidget {
  const _StorageMeter({
    required this.used,
    required this.reserved,
    required this.limit,
    required this.remaining,
  });

  final num used;
  final num reserved;
  final num limit;
  final num remaining;

  @override
  Widget build(BuildContext context) {
    final share = limit == 0 ? 1.0 : ((used + reserved) / limit).clamp(0, 1);
    final percent = (share * 100).floor();
    final color = percent >= 100
        ? const Color(0xFFB84A44)
        : percent >= 80
        ? const Color(0xFF956721)
        : const Color(0xFF4E8A6B);
    final message = percent >= 100
        ? tr('Your storage is full. Existing photos are safe, but new uploads are paused — upgrade your package for more space.')
        : percent >= 80
        ? trArgs('Storage is filling up — {0} left. Upgrade your package before guests run out of room.', [storageSize(remaining)])
        : trArgs('{0} left on your package.', [storageSize(remaining)]);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(trArgs('{0} of {1} used', [storageSize(used), storageSize(limit)])),
            ),
            Text(
              '$percent%',
              style: TextStyle(
                color: percent >= 80 ? color : null,
                fontWeight: percent >= 80 ? FontWeight.w700 : null,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(99),
          child: LinearProgressIndicator(
            value: share.toDouble(),
            minHeight: 9,
            color: color,
            backgroundColor: const Color(0xFFEFECE4),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          message,
          style: TextStyle(
            fontSize: 14.5,
            color: percent >= 80 ? color : const Color(0xFF5C5F55),
          ),
        ),
        const SizedBox(height: 4),
      ],
    );
  }
}
