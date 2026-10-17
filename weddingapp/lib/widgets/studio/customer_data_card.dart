import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../services/platform_api.dart';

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
        throw const StudioException(
          'Could not open the download. Please try again.',
        );
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'ZIP download opened in your browser. Your wedding data stays unchanged.',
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
            const Text(
              'Your wedding data',
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            const Text(
              'Unlimited events. Download your photos, videos and wedding records.',
            ),
            const SizedBox(height: 12),
            if (data != null) ...[
              Text(
                '${storageSize(used)} stored${limit == null ? ' - storage allowance not set yet.' : ' of ${storageSize(limit)}'}',
              ),
              if (reserved > 0)
                Text(
                  '${storageSize(reserved)} reserved for uploads in progress.',
                ),
              if (limit != null) ...[
                const SizedBox(height: 10),
                LinearProgressIndicator(
                  value: limit == 0
                      ? 1
                      : ((used + reserved) / limit).clamp(0, 1).toDouble(),
                ),
                const SizedBox(height: 8),
              ],
              if (data['remainingBytes'] == 0)
                const Text(
                  'Storage allowance reached. Existing data is safe; contact your administrator for more space.',
                ),
              const SizedBox(height: 12),
              if (data['canDownload'] == true)
                FilledButton.icon(
                  onPressed: _busy ? null : _download,
                  icon: const Icon(Icons.folder_zip_outlined),
                  label: Text(
                    _busy ? 'Preparing...' : 'Download my wedding data',
                  ),
                )
              else
                const Text(
                  'Ask the wedding owner for full access to download all wedding data.',
                ),
            ] else if (_error == null)
              const LinearProgressIndicator(),
            if (_error != null) ...[
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
              TextButton(onPressed: _load, child: const Text('Retry')),
            ],
          ],
        ),
      ),
    );
  }
}
