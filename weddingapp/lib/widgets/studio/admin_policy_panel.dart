import 'dart:async';
import 'package:flutter/material.dart';
import '../../services/platform_api.dart';

class AdminPolicyPanel extends StatefulWidget {
  const AdminPolicyPanel({super.key});
  @override
  State<AdminPolicyPanel> createState() => _AdminPolicyPanelState();
}

class _AdminPolicyPanelState extends State<AdminPolicyPanel> {
  List<Plan> _plans = [];
  List<dynamic> _alerts = [];
  String? _error;
  Timer? _timer;
  int _unread = 0;
  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => _load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final plans = await PlatformApi.instance.adminPlans();
      final alerts = await PlatformApi.instance.weddingDateAlerts();
      if (mounted) {
        setState(() {
          _plans = plans;
          _alerts = alerts['rows'] as List<dynamic>;
          _unread = (alerts['unread'] as num).toInt();
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    }
  }

  Future<void> _read(String id) async {
    try {
      await PlatformApi.instance.readWeddingDateAlert(id);
      await _load();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    }
  }

  Future<void> _edit(Plan plan) async {
    final storage = TextEditingController(
      text: plan.storageLimitBytes == null
          ? ''
          : '${plan.storageLimitBytes! / 1000000000}',
    );
    final trial = TextEditingController(
      text: plan.trialStorageLimitBytes == null
          ? ''
          : '${plan.trialStorageLimitBytes! / 1000000000}',
    );
    final form = GlobalKey<FormState>();
    String? validate(String? value) {
      if (value == null || value.trim().isEmpty) return null;
      final gb = double.tryParse(value);
      if (gb == null ||
          !gb.isFinite ||
          gb < 0 ||
          gb * 1000000000 > 9007199254740991) {
        return 'Enter a valid GB allowance';
      }
      return null;
    }

    int? bytes(String value) => value.trim().isEmpty
        ? null
        : (double.parse(value) * 1000000000).round();
    final result = await showDialog<Map<String, int?>>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('${plan.name} storage'),
        content: SingleChildScrollView(
          child: Form(
            key: form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Unlimited events share one wedding allowance. Blank means undecided; 0 blocks new uploads. Existing data is preserved.',
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: storage,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  validator: validate,
                  decoration: const InputDecoration(
                    labelText: 'Storage per wedding (GB)',
                  ),
                ),
                if (plan.key == 'complete')
                  TextFormField(
                    controller: trial,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    validator: validate,
                    decoration: const InputDecoration(
                      labelText: 'Free 2-day trial storage (GB)',
                    ),
                  ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              if (form.currentState!.validate()) {
                Navigator.pop(ctx, {
                  'storage': bytes(storage.text),
                  'trial': bytes(trial.text),
                });
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
    // Controllers outlive the dialog's closing animation.
    await Future<void>.delayed(const Duration(milliseconds: 300));
    storage.dispose();
    trial.dispose();
    if (result == null || !mounted) return;
    try {
      await PlatformApi.instance.updateStorage(
        plan.id,
        result['storage'],
        result['trial'],
      );
      await _load();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    }
  }

    /// Super-admin announcement: lands in every recipient's inbox, and on their
  /// phone's lock screen when push is configured.
  Future<void> _compose() async {
    final title = TextEditingController();
    final body = TextEditingController();
    final email = TextEditingController();
    var audience = 'all';
    // Outside the builder, which reruns on every setSheet.
    var busy = false;
    String? error;
    final sent = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setSheet) {
          Future<void> send() async {
            setSheet(() {
              busy = true;
              error = null;
            });
            try {
              final count = await PlatformApi.instance.sendAnnouncement(
                title: title.text.trim(),
                body: body.text.trim(),
                audience: audience,
                target: audience == 'email' ? email.text.trim() : null,
              );
              if (sheetContext.mounted) Navigator.pop(sheetContext, count);
            } catch (e) {
              setSheet(() {
                busy = false;
                error = e.toString();
              });
            }
          }

          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              20 + MediaQuery.viewInsetsOf(sheetContext).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Send a notification',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 14),
                DropdownButtonFormField<String>(
                  initialValue: audience,
                  decoration: const InputDecoration(labelText: 'Send to'),
                  items: const [
                    DropdownMenuItem(value: 'all', child: Text('Everyone')),
                    DropdownMenuItem(
                      value: 'couples',
                      child: Text('Couples only'),
                    ),
                    DropdownMenuItem(
                      value: 'organizers',
                      child: Text('Wedding organisers only'),
                    ),
                    DropdownMenuItem(
                      value: 'email',
                      child: Text('One account (by email)'),
                    ),
                  ],
                  onChanged: (value) =>
                      setSheet(() => audience = value ?? 'all'),
                ),
                if (audience == 'email')
                  TextField(
                    controller: email,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Account email',
                    ),
                  ),
                TextField(
                  controller: title,
                  maxLength: 80,
                  decoration: const InputDecoration(labelText: 'Title'),
                ),
                TextField(
                  controller: body,
                  maxLength: 500,
                  minLines: 3,
                  maxLines: 6,
                  decoration: const InputDecoration(labelText: 'Message'),
                ),
                if (error != null)
                  Text(
                    error!,
                    style: TextStyle(
                      color: Theme.of(sheetContext).colorScheme.error,
                    ),
                  ),
                const SizedBox(height: 10),
                FilledButton.icon(
                  onPressed: busy ? null : send,
                  icon: const Icon(Icons.send_rounded),
                  label: Text(busy ? 'Sending...' : 'Send now'),
                ),
              ],
            ),
          );
        },
      ),
    );
    title.dispose();
    body.dispose();
    email.dispose();
    if (sent != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Sent to $sent ${sent == 1 ? 'person' : 'people'}.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      FilledButton.icon(
        onPressed: _compose,
        icon: const Icon(Icons.campaign_outlined),
        label: const Text('Send a notification'),
      ),
      const SizedBox(height: 20),
      Row(
        children: [
          const Expanded(
            child: Text(
              'Wedding date alerts',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
          ),
          Text('$_unread unread'),
          IconButton(
            onPressed: _load,
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      if (_error != null)
        Text(
          _error!,
          style: TextStyle(color: Theme.of(context).colorScheme.error),
        ),
      if (_alerts.isEmpty)
        const Padding(
          padding: EdgeInsets.all(12),
          child: Text('No wedding date changes.'),
        ),
      ..._alerts.map((raw) {
        final alert = raw as Map<String, dynamic>;
        return Card(
          child: ListTile(
            title: Text('${alert['weddingName']}'),
            subtitle: Text(
              '${alert['oldDate']} to ${alert['newDate'] == '' ? 'Date cleared' : alert['newDate']}\nWedding data preserved.',
            ),
            trailing: alert['readAt'] == null
                ? IconButton(
                    tooltip: 'Mark as read',
                    onPressed: () => _read(alert['id'] as String),
                    icon: const Icon(Icons.done),
                  )
                : null,
          ),
        );
      }),
      const SizedBox(height: 24),
      const Text(
        'Package storage limits',
        style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
      ),
      const Text(
        'New free trials last 2 days. Set GB limits when the allowances are decided.',
      ),
      ..._plans.map(
        (plan) => Card(
          child: ListTile(
            title: Text(plan.name),
            subtitle: Text(plan.storageLabel),
            trailing: IconButton(
              tooltip: 'Edit storage allowance',
              onPressed: () => _edit(plan),
              icon: const Icon(Icons.edit_outlined),
            ),
          ),
        ),
      ),
    ],
  );
}
