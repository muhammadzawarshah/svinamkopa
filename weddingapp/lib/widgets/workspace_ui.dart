import 'dart:typed_data';
import 'package:share_plus/share_plus.dart';
import 'dart:math';
import 'package:flutter/material.dart';
import '../services/platform_api.dart';
import '../l10n/i18n.dart';

const workspaceGreen = Color(0xFF455C48);
const workspaceCream = Color(0xFFFAF8F3);
typedef Json = Map<String, dynamic>;
Json object(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : {};
List<Json> rows(dynamic v, [String key = 'rows']) {
  final raw = v is List ? v : object(v)[key];
  return raw is List
      ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
      : [];
}

String money(dynamic v, [String currency = 'EUR']) =>
    '$currency ${(num.tryParse('$v') ?? 0) / 100 < 0 ? '-' : ''}${((num.tryParse('$v') ?? 0).abs() / 100).toStringAsFixed(2)}';
/// A readable label for an API key or value (`dueAt` -> `due At`), in the
/// chosen language when the dictionary knows it.
String pretty(String s) => tr(s
    .replaceAllMapped(RegExp(r'([a-z])([A-Z])'), (m) => '${m[1]} ${m[2]}')
    .replaceAll('_', ' '));
String day(DateTime value) => value.toIso8601String().substring(0, 10);
String when(dynamic value) {
  final date = DateTime.tryParse('$value')?.toLocal();
  if (date == null) return value == null ? '?' : '$value';
  return '${day(date)} ${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';
}

int euroCents(String text) {
  if (!RegExp(r'^\d+(?:[.,]\d{1,2})?$').hasMatch(text.trim())) {
    throw FormatException(
      tr('Enter a positive amount with up to two decimals.'),
    );
  }
  final parts = text.trim().replaceAll(',', '.').split('.');
  final value =
      int.parse(parts[0]) * 100 +
      (parts.length > 1 ? int.parse(parts[1].padRight(2, '0')) : 0);
  if (value > 100000000000) throw FormatException(tr('Amount is too large.'));
  return value;
}

class WorkspaceCard extends StatelessWidget {
  const WorkspaceCard({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    margin: const EdgeInsets.only(bottom: 14),
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: const Color(0xFFE6E7DF)),
    ),
    child: Material(color: Colors.transparent, child: child),
  );
}

class WorkspaceEmpty extends StatelessWidget {
  const WorkspaceEmpty(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => WorkspaceCard(
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: Column(
        children: [
          const Icon(Icons.inbox_outlined, size: 32, color: workspaceGreen),
          const SizedBox(height: 12),
          Text(text, textAlign: TextAlign.center),
        ],
      ),
    ),
  );
}

class WorkspaceRemote extends StatefulWidget {
  const WorkspaceRemote({super.key, required this.load, required this.builder});
  final Future<dynamic> Function() load;
  final Widget Function(dynamic data, VoidCallback refresh) builder;
  @override
  State<WorkspaceRemote> createState() => _WorkspaceRemoteState();
}

class _WorkspaceRemoteState extends State<WorkspaceRemote> {
  late Future<dynamic> _future = widget.load();
  void refresh() {
    if (mounted) {
      setState(() {
        _future = widget.load();
      });
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<dynamic>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Padding(
          padding: EdgeInsets.all(40),
          child: Center(child: CircularProgressIndicator()),
        );
      }
      if (snapshot.hasError) {
        return WorkspaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                tr('Unable to load'),
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              Text('${snapshot.error}'),
              TextButton.icon(
                onPressed: refresh,
                icon: const Icon(Icons.refresh),
                label: Text(tr('Retry')),
              ),
            ],
          ),
        );
      }
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: IconButton(
              tooltip: tr('Refresh'),
              onPressed: refresh,
              icon: const Icon(Icons.refresh),
            ),
          ),
          widget.builder(snapshot.data, refresh),
        ],
      );
    },
  );
}

class WorkspaceMetrics extends StatelessWidget {
  const WorkspaceMetrics(this.values, {super.key});
  final Map<String, String> values;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => Wrap(
      spacing: 12,
      runSpacing: 0,
      children: values.entries
          .map(
            (entry) => SizedBox(
              width: c.maxWidth < 310 ? c.maxWidth : (c.maxWidth - 12) / 2,
              child: WorkspaceCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tr(entry.key),
                      style: const TextStyle(
                        fontSize: 13.5,
                        color: Color(0xFF5C5F55),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      tr(entry.value),
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w600,
                        color: workspaceGreen,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          )
          .toList(),
    ),
  );
}

class WorkspaceRow extends StatelessWidget {
  const WorkspaceRow({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
  });
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => WorkspaceCard(
    child: InkWell(
      onTap: onTap,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 15,
                  ),
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 7),
                  Text(
                    subtitle!,
                    style: const TextStyle(
                      fontSize: 14.5,
                      color: Color(0xFF5C5F55),
                      height: 1.5,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (trailing != null) ...[const SizedBox(width: 8), trailing!],
        ],
      ),
    ),
  );
}

class EntryField {
  const EntryField(
    this.key,
    this.label, {
    this.value = '',
    this.options,
    this.labels,
    this.required = true,
    this.type = 'text',
  });
  final String key, label, value, type;
  final List<String>? options;
  final Map<String, String>? labels;
  final bool required;
}

Future<bool> workspaceForm(
  BuildContext context, {
  required String title,
  required List<EntryField> fields,
  required Future<void> Function(Map<String, String>) save,
}) async =>
    await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _EntryDialog(title: title, fields: fields, save: save),
    ) ??
    false;

class _EntryDialog extends StatefulWidget {
  const _EntryDialog({
    required this.title,
    required this.fields,
    required this.save,
  });
  final String title;
  final List<EntryField> fields;
  final Future<void> Function(Map<String, String>) save;
  @override
  State<_EntryDialog> createState() => _EntryDialogState();
}

class _EntryDialogState extends State<_EntryDialog> {
  final _form = GlobalKey<FormState>();
  late final values = {
    for (final f in widget.fields) f.key: TextEditingController(text: f.value),
  };
  bool busy = false;
  String? error;
  @override
  void dispose() {
    for (final v in values.values) {
      v.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (busy || !_form.currentState!.validate()) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.save({
        for (final e in values.entries) e.key: e.value.text.trim(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => error = e is FormatException ? e.message : '$e');
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.title),
    content: SizedBox(
      width: 460,
      child: SingleChildScrollView(
        child: Form(
          key: _form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final f in widget.fields)
                Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: f.options != null
                      ? DropdownButtonFormField<String>(
                          initialValue: f.options!.contains(values[f.key]!.text)
                              ? values[f.key]!.text
                              : null,
                          isExpanded: true,
                          decoration: InputDecoration(labelText: f.label),
                          items: f.options!
                              .map(
                                (v) => DropdownMenuItem(
                                  value: v,
                                  child: Text(f.labels?[v] != null ? tr(f.labels![v]!) : pretty(v)),
                                ),
                              )
                              .toList(),
                          onChanged: busy
                              ? null
                              : (v) => values[f.key]!.text = v ?? '',
                          validator: (v) =>
                              f.required && (v == null || v.isEmpty)
                              ? trArgs('Choose {0}', [f.label.toLowerCase()])
                              : null,
                        )
                      : TextFormField(
                          controller: values[f.key],
                          enabled: !busy,
                          readOnly: f.type == 'date' || f.type == 'datetime',
                          onTap: f.type == 'date' || f.type == 'datetime'
                              ? () async {
                                  final current =
                                      DateTime.tryParse(values[f.key]!.text) ??
                                      DateTime.now();
                                  final date = await showDatePicker(
                                    context: context,
                                    initialDate: current,
                                    firstDate: DateTime(2000),
                                    lastDate: DateTime(2100),
                                  );
                                  if (date == null || !context.mounted) return;
                                  DateTime result = date;
                                  if (f.type == 'datetime') {
                                    final time = await showTimePicker(
                                      context: context,
                                      initialTime: TimeOfDay.fromDateTime(
                                        current,
                                      ),
                                    );
                                    if (time == null || !context.mounted) {
                                      return;
                                    }
                                    result = DateTime(
                                      date.year,
                                      date.month,
                                      date.day,
                                      time.hour,
                                      time.minute,
                                    );
                                  }
                                  setState(
                                    () => values[f.key]!.text = f.type == 'date'
                                        ? day(result)
                                        : result.toIso8601String(),
                                  );
                                }
                              : null,
                          obscureText: f.type == 'password',
                          keyboardType: f.type == 'money' || f.type == 'number'
                              ? const TextInputType.numberWithOptions(
                                  decimal: true,
                                  signed: true,
                                )
                              : f.type == 'email'
                              ? TextInputType.emailAddress
                              : TextInputType.text,
                          minLines: f.type == 'multiline' ? 3 : 1,
                          maxLines: f.type == 'multiline' ? 5 : 1,
                          decoration: InputDecoration(labelText: f.label),
                          validator: (v) {
                            if (f.required && (v ?? '').trim().isEmpty) {
                              return tr('Required');
                            }
                            if ((v ?? '').isNotEmpty &&
                                f.type == 'email' &&
                                !RegExp(
                                  r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                                ).hasMatch(v!)) {
                              return tr('Enter a valid email');
                            }
                            if ((v ?? '').isNotEmpty && f.type == 'money') {
                              try {
                                euroCents(v!);
                              } catch (_) {
                                return tr('Enter a valid amount');
                              }
                            }
                            return null;
                          },
                        ),
                ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
            ],
          ),
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: busy ? null : () => Navigator.pop(context, false),
        child: Text(tr('Cancel')),
      ),
      FilledButton(
        onPressed: busy ? null : submit,
        child: Text(busy ? tr('Saving?') : tr('Save')),
      ),
    ],
  );
}

Future<bool> workspaceConfirm(
  BuildContext context,
  String title,
  String text,
) async =>
    await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: Text(title),
        content: Text(text),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(tr('Cancel')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(tr('Confirm')),
          ),
        ],
      ),
    ) ??
    false;
Future<void> workspaceAction(
  BuildContext context,
  Future<void> Function() action,
  VoidCallback refresh,
) async {
  try {
    await action();
    refresh();
  } catch (e) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }
}

class WorkspaceApiScope extends InheritedWidget {
  const WorkspaceApiScope({super.key, required this.api, required super.child});
  final PlatformApi api;
  @override
  bool updateShouldNotify(WorkspaceApiScope oldWidget) => api != oldWidget.api;
}

PlatformApi workspaceApiOf(BuildContext context) =>
    context.dependOnInheritedWidgetOfExactType<WorkspaceApiScope>()?.api ??
    PlatformApi.instance;

String workspaceRequestId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

Future<void> workspaceShareBytes(
  BuildContext context,
  List<int> bytes,
  String name,
  String mime,
) async {
  final box = context.findRenderObject();
  final origin = box is RenderBox && box.hasSize
      ? box.localToGlobal(Offset.zero) & box.size
      : const Rect.fromLTWH(0, 0, 1, 1);
  await SharePlus.instance.share(
    ShareParams(
      files: [XFile.fromData(Uint8List.fromList(bytes), mimeType: mime)],
      fileNameOverrides: [name],
      sharePositionOrigin: origin,
    ),
  );
}
