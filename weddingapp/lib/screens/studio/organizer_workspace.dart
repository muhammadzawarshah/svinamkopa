import 'package:file_picker/file_picker.dart';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../config/app_config.dart';
import '../../config/studio_session.dart';
import '../../widgets/workspace_ui.dart';

/// Preserve a request reference on network retries; edited values get a new one.
class WorkspaceAttempt {
  String? _signature, _id;
  String forPayload(Json payload) {
    final signature = jsonEncode(payload);
    if (signature != _signature) {
      _signature = signature;
      _id = workspaceRequestId();
    }
    return _id!;
  }
}

class OrganizerBudgetView extends StatelessWidget {
  const OrganizerBudgetView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () =>
        workspaceApiOf(context).workspace('GET', '/platform/organizer-budgets'),
    builder: (raw, refresh) {
      final data = object(raw), summary = object(data['summary']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          WorkspaceMetrics({
            'Total budget': money(summary['total']),
            'Received': money(summary['paid']),
            'Remaining': money(summary['remaining']),
            'Overpaid': money(summary['overpaid']),
          }),
          if (rows(data, 'weddings').isEmpty)
            const WorkspaceEmpty('Create a wedding to set its budget.'),
          for (final wedding in rows(data, 'weddings'))
            WorkspaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${wedding['name']}',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 14),
                  WorkspaceMetrics({
                    'Budget': wedding['total'] == null
                        ? 'Not set'
                        : money(wedding['total']),
                    'Received': money(wedding['paid']),
                    'Remaining': wedding['total'] == null
                        ? '--'
                        : money(wedding['remaining']),
                    'Overpaid': money(wedding['overpaid']),
                  }),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => workspaceForm(
                          context,
                          title: wedding['total'] == null
                              ? 'Set budget'
                              : 'Edit budget',
                          fields: [
                            EntryField(
                              'total',
                              'Total budget (EUR)',
                              value: wedding['total'] == null
                                  ? ''
                                  : ((wedding['total'] as num) / 100)
                                        .toStringAsFixed(2),
                              type: 'money',
                            ),
                          ],
                          save: (v) async {
                            await workspaceApiOf(context).workspace(
                              'PUT',
                              '/platform/organizer-budgets/${wedding['id']}',
                              body: {
                                'total': euroCents(v['total']!),
                                'version': wedding['version'],
                              },
                            );
                            refresh();
                          },
                        ),
                        icon: const Icon(Icons.edit_outlined),
                        label: Text(
                          wedding['total'] == null
                              ? 'Set budget'
                              : 'Edit budget',
                        ),
                      ),
                      FilledButton.icon(
                        onPressed: wedding['total'] == null
                            ? null
                            : () {
                                final attempt = WorkspaceAttempt();
                                workspaceForm(
                                  context,
                                  title: 'Record payment',
                                  fields: [
                                    const EntryField(
                                      'kind',
                                      'Entry type',
                                      value: 'payment',
                                      options: ['payment', 'refund'],
                                    ),
                                    const EntryField(
                                      'amount',
                                      'Amount (EUR)',
                                      type: 'money',
                                    ),
                                    EntryField(
                                      'paidOn',
                                      'Payment date',
                                      value: day(DateTime.now()),
                                      type: 'date',
                                    ),
                                    const EntryField(
                                      'method',
                                      'Method',
                                      value: 'bank',
                                      options: [
                                        'bank',
                                        'cash',
                                        'card',
                                        'other',
                                      ],
                                    ),
                                    const EntryField(
                                      'note',
                                      'Note',
                                      required: false,
                                    ),
                                  ],
                                  save: (v) async {
                                    final body = <String, dynamic>{
                                      ...v,
                                      'amount': euroCents(v['amount']!),
                                    };
                                    if (body['amount'] == 0) {
                                      throw const FormatException(
                                        'Enter an amount greater than zero.',
                                      );
                                    }
                                    if (v['paidOn']!.compareTo(
                                          day(DateTime.now().toUtc()),
                                        ) >
                                        0) {
                                      throw const FormatException(
                                        'Payment date cannot be in the future.',
                                      );
                                    }
                                    body['requestId'] = attempt.forPayload(
                                      body,
                                    );
                                    await workspaceApiOf(context).workspace(
                                      'POST',
                                      '/platform/organizer-budgets/${wedding['id']}/payments',
                                      body: body,
                                    );
                                    refresh();
                                  },
                                );
                              },
                        icon: const Icon(Icons.add),
                        label: const Text('Record payment'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ExpansionTile(
                    tilePadding: EdgeInsets.zero,
                    title: const Text('Payment history'),
                    children: [
                      WorkspaceRemote(
                        key: ValueKey('${wedding['id']}-${summary['paid']}'),
                        load: () => workspaceApiOf(context).workspace(
                          'GET',
                          '/platform/organizer-budgets/${wedding['id']}/payments',
                        ),
                        builder: (raw, reload) => Column(
                          children: [
                            if (rows(raw).isEmpty)
                              const Text('No payments recorded.'),
                            for (final payment in rows(raw))
                              ListTile(
                                contentPadding: EdgeInsets.zero,
                                title: Text(
                                  '${payment['kind'] == 'refund' ? 'Refund' : 'Payment'} | ${money(payment['amount'])}',
                                ),
                                subtitle: Text(
                                  '${payment['paidOn']} | ${payment['method']}\n${payment['note'] ?? ''}${payment['voidedAt'] != null ? '\nVoided' : ''}',
                                ),
                                trailing: payment['voidedAt'] != null
                                    ? null
                                    : IconButton(
                                        tooltip: 'Void payment',
                                        icon: const Icon(Icons.undo),
                                        onPressed: () async {
                                          if (await workspaceConfirm(
                                                context,
                                                'Void payment?',
                                                'This entry will be excluded from totals. Its audit history is retained.',
                                              ) &&
                                              context.mounted) {
                                            await workspaceAction(
                                              context,
                                              () async {
                                                await workspaceApiOf(
                                                  context,
                                                ).workspace(
                                                  'POST',
                                                  '/platform/organizer-budgets/${wedding['id']}/payments/${payment['id']}/void',
                                                );
                                              },
                                              refresh,
                                            );
                                          }
                                        },
                                      ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      );
    },
  );
}

class OrganizerMeetingsView extends StatelessWidget {
  const OrganizerMeetingsView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(context).workspace('GET', '/platform/meetings'),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.icon(
            onPressed: () {
              final attempt = WorkspaceAttempt();
              workspaceForm(
                context,
                title: 'Schedule meeting',
                fields: [
                  const EntryField('email', 'Invitee email', type: 'email'),
                  const EntryField('title', 'Meeting title'),
                  EntryField(
                    'startsAt',
                    'Meeting time (device local)',
                    value: DateTime.now()
                        .add(const Duration(days: 1))
                        .toIso8601String(),
                    type: 'datetime',
                  ),
                  const EntryField(
                    'timeZone',
                    'Email display timezone',
                    value: 'Europe/Riga',
                  ),
                  const EntryField(
                    'language',
                    'Email language',
                    value: 'en',
                    options: ['en', 'lv'],
                  ),
                ],
                save: (v) async {
                  final startsAt = DateTime.tryParse(v['startsAt']!);
                  if (startsAt == null || !startsAt.isAfter(DateTime.now())) {
                    throw const FormatException(
                      'Choose a future meeting time.',
                    );
                  }
                  final body = <String, dynamic>{
                    ...v,
                    'startsAt': startsAt.toUtc().toIso8601String(),
                  };
                  body['requestId'] = attempt.forPayload(body);
                  await workspaceApiOf(
                    context,
                  ).workspace('POST', '/platform/meetings', body: body);
                  refresh();
                },
              );
            },
            icon: const Icon(Icons.add),
            label: const Text('Schedule meeting'),
          ),
          const SizedBox(height: 14),
          if (d['emailConfigured'] == false)
            const WorkspaceRow(
              title: 'Email delivery is not configured',
              subtitle:
                  'Meetings can be saved; email reminders need a configured mail provider.',
            ),
          if (rows(d, 'meetings').isEmpty)
            const WorkspaceEmpty('No meetings scheduled.'),
          for (final m in rows(d, 'meetings'))
            WorkspaceRow(
              title: '${m['title']}',
              subtitle:
                  '${m['email']}\n${when(m['startsAt'])} (device local)\nEmail timezone: ${m['timeZone']} | ${m['status']}${m['reminderSentAt'] != null ? '\nReminder sent' : ''}',
              trailing:
                  m['status'] == 'scheduled' &&
                      (DateTime.tryParse(
                            '${m['startsAt']}',
                          )?.isAfter(DateTime.now()) ??
                          false)
                  ? IconButton(
                      tooltip: 'Cancel meeting',
                      icon: const Icon(Icons.event_busy_outlined),
                      onPressed: () async {
                        if (await workspaceConfirm(
                              context,
                              'Cancel meeting?',
                              'Cancel this scheduled meeting?',
                            ) &&
                            context.mounted) {
                          await workspaceAction(context, () async {
                            await workspaceApiOf(context).workspace(
                              'POST',
                              '/platform/meetings/${m['id']}/cancel',
                            );
                          }, refresh);
                        }
                      },
                    )
                  : null,
            ),
        ],
      );
    },
  );
}

const _planningOptions = {
  'task': ['todo', 'in_progress', 'done'],
  'vendor': ['shortlisted', 'contacted', 'booked', 'cancelled'],
  'guest': ['pending', 'attending', 'declined'],
  'timeline': ['planned', 'confirmed', 'done'],
  'appointment': ['scheduled', 'completed', 'cancelled'],
  'document': ['draft', 'sent', 'accepted', 'paid', 'cancelled'],
  'decision': ['pending', 'approved', 'rejected'],
  'lead': ['new', 'contacted', 'consultation', 'proposal', 'booked', 'lost'],
};
List<EntryField> planningFields(String kind, Json data) => [
  EntryField(
    'title',
    kind == 'guest'
        ? 'Guest name'
        : kind == 'lead'
        ? 'Couple / enquiry name'
        : 'Title',
    value: '${data['title'] ?? ''}',
  ),
  if (_planningOptions.containsKey(kind))
    EntryField(
      kind == 'lead'
          ? 'stage'
          : kind == 'guest'
          ? 'rsvp'
          : 'status',
      'Status',
      value:
          '${data[kind == 'lead'
                  ? 'stage'
                  : kind == 'guest'
                  ? 'rsvp'
                  : 'status'] ?? _planningOptions[kind]!.first}',
      options: _planningOptions[kind],
    ),
  if (['task', 'decision'].contains(kind))
    EntryField(
      'description',
      'Description',
      value: '${data['description'] ?? ''}',
      type: 'multiline',
      required: false,
    ),
  if (kind == 'task')
    EntryField(
      'priority',
      'Priority',
      value: '${data['priority'] ?? 'normal'}',
      options: const ['low', 'normal', 'high'],
    ),
  if (['vendor', 'budget', 'task'].contains(kind))
    EntryField(
      'category',
      'Category',
      value: '${data['category'] ?? ''}',
      required: false,
    ),
  if (['vendor', 'guest', 'lead'].contains(kind)) ...[
    EntryField(
      'email',
      'Email',
      value: '${data['email'] ?? ''}',
      type: 'email',
      required: false,
    ),
    EntryField(
      'phone',
      'Phone',
      value: '${data['phone'] ?? ''}',
      required: false,
    ),
  ],
  if (kind == 'vendor')
    EntryField(
      'contactName',
      'Contact name',
      value: '${data['contactName'] ?? ''}',
      required: false,
    ),
  if (kind == 'guest')
    for (final key in [
      'household',
      'plusOne',
      'meal',
      'dietary',
      'tableName',
      'events',
    ])
      EntryField(
        key,
        pretty(key),
        value: '${data[key] ?? ''}',
        required: false,
      ),
  if (['budget', 'vendor', 'document', 'lead'].contains(kind)) ...[
    EntryField(
      'currency',
      'Currency',
      value: '${data['currency'] ?? 'EUR'}',
      options: const ['EUR', 'USD', 'GBP', 'PKR'],
    ),
    for (final key
        in kind == 'budget'
            ? ['estimate', 'actual', 'paid']
            : kind == 'vendor'
            ? ['quoteAmount', 'depositPaid', 'balanceDue']
            : kind == 'document'
            ? ['amount']
            : ['estimatedBudget'])
      EntryField(
        key,
        '${pretty(key)} (${data['currency'] ?? 'EUR'})',
        value: data[key] == null
            ? ''
            : ((num.tryParse('${data[key]}') ?? 0) / 100).toStringAsFixed(2),
        type: 'money',
        required: false,
      ),
  ],
  if (['timeline', 'appointment'].contains(kind)) ...[
    EntryField(
      'startAt',
      'Starts (device local)',
      value:
          DateTime.tryParse(
            '${data['startAt']}',
          )?.toLocal().toIso8601String() ??
          DateTime.now().add(const Duration(days: 1)).toIso8601String(),
      type: 'datetime',
    ),
    EntryField(
      'endAt',
      'Ends (device local)',
      value:
          DateTime.tryParse('${data['endAt']}')?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
    EntryField(
      'location',
      'Location',
      value: '${data['location'] ?? ''}',
      required: false,
    ),
  ],
  if (['task', 'vendor', 'budget', 'document', 'decision'].contains(kind))
    EntryField(
      'dueAt',
      'Due (device local)',
      value:
          DateTime.tryParse('${data['dueAt']}')?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
  if (kind == 'lead') ...[
    EntryField(
      'weddingDate',
      'Wedding date',
      value:
          DateTime.tryParse(
            '${data['weddingDate']}',
          )?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
    EntryField(
      'nextFollowUpAt',
      'Next follow-up',
      value:
          DateTime.tryParse(
            '${data['nextFollowUpAt']}',
          )?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
  ],
  if (kind == 'document') ...[
    EntryField(
      'documentType',
      'Document type',
      value: '${data['documentType'] ?? 'proposal'}',
      options: const ['proposal', 'contract', 'invoice'],
    ),
    EntryField(
      'content',
      'Content',
      value: '${data['content'] ?? ''}',
      type: 'multiline',
    ),
    EntryField(
      'invoiceNumber',
      'Invoice number',
      value: '${data['invoiceNumber'] ?? ''}',
      required: false,
    ),
  ],
  if (!['task', 'decision', 'document'].contains(kind))
    EntryField(
      'notes',
      'Notes',
      value: '${data['notes'] ?? ''}',
      type: 'multiline',
      required: false,
    ),
];

class PlanningView extends StatefulWidget {
  const PlanningView({
    super.key,
    required this.mode,
    this.tenantId,
    this.initialKind,
  });
  final String mode;
  final String? tenantId;
  final String? initialKind;
  @override
  State<PlanningView> createState() => _PlanningViewState();
}

class _PlanningViewState extends State<PlanningView> {
  String kind = 'task';
  String? tenantId;
  int revision = 0;
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month),
      selected = DateTime.now();
  String search = '';
  @override
  void initState() {
    super.initState();
    kind = widget.initialKind ?? 'task';
    tenantId =
        widget.tenantId ??
        (StudioSession.user?.isOrganizer == true
            ? null
            : StudioSession.user?.tenantId);
    if (widget.mode == 'enquiries') kind = 'lead';
  }

  String get path =>
      '/platform/planning${tenantId == null ? '' : '?tenantId=$tenantId'}';
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    key: ValueKey('$tenantId-$revision'),
    load: () async {
      final api = workspaceApiOf(context);
      final data = object(await api.workspace('GET', path));
      if (widget.mode == 'calendar' &&
          StudioSession.user?.role == 'organizer_owner') {
        data['meetings'] = object(
          await api.workspace('GET', '/platform/meetings'),
        )['meetings'];
      }
      return data;
    },
    builder: (raw, refresh) {
      final d = object(raw), records = rows(d, 'records');
      final weddings = rows(d, 'weddings');
      final canEdit =
          d['canEdit'] == true ||
          (StudioSession.user?.role == 'organizer_owner');
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (StudioSession.user?.isOrganizer == true &&
              widget.mode != 'enquiries')
            DropdownButtonFormField<String>(
              initialValue: tenantId ?? '',
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Wedding'),
              items: [
                const DropdownMenuItem(
                  value: '',
                  child: Text('All assigned weddings'),
                ),
                for (final w in weddings)
                  DropdownMenuItem(
                    value: '${w['id']}',
                    child: Text('${w['name']}'),
                  ),
              ],
              onChanged: (v) => setState(() => tenantId = v == '' ? null : v),
            ),
          const SizedBox(height: 12),
          if (widget.mode == 'calendar')
            ..._calendar(d)
          else ...[
            if (widget.mode != 'enquiries')
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final k in [
                      'task',
                      'vendor',
                      'budget',
                      'guest',
                      'timeline',
                      'appointment',
                      'document',
                      'decision',
                      'file',
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(pretty(k)),
                          selected: kind == k,
                          onSelected: (_) => setState(() => kind = k),
                        ),
                      ),
                  ],
                ),
              ),
            const SizedBox(height: 12),
            TextField(
              decoration: const InputDecoration(
                labelText: 'Search',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (v) => setState(() => search = v.toLowerCase()),
            ),
            const SizedBox(height: 12),
            if ((kind == 'lead' ? d['canManageLeads'] == true : canEdit) &&
                kind != 'file')
              FilledButton.icon(
                onPressed: kind != 'lead' && tenantId == null
                    ? null
                    : () => _edit(context, null, refresh),
                icon: const Icon(Icons.add),
                label: Text(
                  kind == 'lead' ? 'Add enquiry' : 'Add ${pretty(kind)}',
                ),
              ),
            if (kind != 'lead' && tenantId == null && canEdit)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Text('Choose one wedding to add planning items.'),
              ),
            if (kind == 'file' && tenantId != null && canEdit)
              FilledButton.icon(
                onPressed: () => workspaceAction(context, () async {
                  final file = await FilePicker.pickFile(
                    type: FileType.custom,
                    allowedExtensions: ['pdf', 'png', 'jpg', 'jpeg'],
                  );
                  if (file == null || !context.mounted) return;
                  final bytes = await file.readAsBytes();
                  if (!context.mounted) return;
                  await workspaceForm(
                    context,
                    title: 'Upload document',
                    fields: [
                      EntryField('title', 'Title', value: file.name),
                      const EntryField(
                        'description',
                        'Description',
                        required: false,
                        type: 'multiline',
                      ),
                      const EntryField(
                        'shared',
                        'Visibility',
                        value: 'false',
                        options: ['false', 'true'],
                        labels: {
                          'false': 'Private',
                          'true': 'Shared with couple',
                        },
                      ),
                    ],
                    save: (v) async {
                      await workspaceApiOf(
                        context,
                      ).uploadWorkspaceDocument(tenantId!, bytes, file.name, v);
                      refresh();
                    },
                  );
                }, refresh),
                icon: const Icon(Icons.upload_file),
                label: const Text('Upload document'),
              ),
            if (kind == 'task' && tenantId != null && canEdit)
              TextButton.icon(
                onPressed: () => workspaceAction(context, () async {
                  await workspaceApiOf(context).workspace(
                    'POST',
                    '/platform/planning/weddings/$tenantId/checklist',
                  );
                }, refresh),
                icon: const Icon(Icons.playlist_add),
                label: const Text('Add wedding checklist'),
              ),
            const SizedBox(height: 14),
            if (records
                .where(
                  (r) =>
                      r['kind'] == kind &&
                      '${object(r['data'])['title']}'.toLowerCase().contains(
                        search,
                      ),
                )
                .isEmpty)
              WorkspaceEmpty(
                'No ${kind == 'lead' ? 'enquiries' : '${pretty(kind)} items'} yet.',
              ),
            for (final r in records.where(
              (r) =>
                  r['kind'] == kind &&
                  '${object(r['data'])['title']}'.toLowerCase().contains(
                    search,
                  ),
            ))
              _record(context, r, canEdit, refresh, d),
            if (d['truncated'] == true)
              const Text(
                'Showing the first 2,000 items. Select a wedding to narrow the results.',
              ),
            if (kind == 'guest' && tenantId != null && canEdit)
              OutlinedButton.icon(
                onPressed: () => workspaceForm(
                  context,
                  title: 'Import guests CSV',
                  fields: const [
                    EntryField(
                      'csv',
                      'CSV with name, email, phone columns',
                      type: 'multiline',
                    ),
                  ],
                  save: (v) async {
                    await workspaceApiOf(context).workspace(
                      'POST',
                      '/platform/planning/guests/import',
                      body: {'tenantId': tenantId, 'csv': v['csv']},
                    );
                    refresh();
                  },
                ),
                icon: const Icon(Icons.upload_file_outlined),
                label: const Text('Import guests CSV'),
              ),
          ],
        ],
      );
    },
  );
  Future<void> _edit(
    BuildContext context,
    Json? record,
    VoidCallback refresh,
  ) async {
    final data = object(record?['data']);
    final initialShared = record?['shared'] == true;
    await workspaceForm(
      context,
      title: record == null ? 'Add ${pretty(kind)}' : 'Edit ${pretty(kind)}',
      fields: [
        ...planningFields(kind, data),
        if (kind != 'lead')
          EntryField(
            'visibility',
            'Visibility',
            value: initialShared ? 'shared' : 'private',
            options: const ['private', 'shared'],
          ),
      ],
      save: (v) async {
        final clean = <String, dynamic>{...data};
        for (final f in planningFields(kind, data)) {
          final value = v[f.key] ?? '';
          if (value.isEmpty) {
            clean.remove(f.key);
            continue;
          }
          if (f.type == 'money') {
            clean[f.key] = euroCents(value);
          } else if (f.type == 'datetime') {
            final dt = DateTime.tryParse(value);
            if (dt == null) {
              throw const FormatException('Choose a valid date and time.');
            }
            clean[f.key] = dt.toUtc().toIso8601String();
          } else {
            clean[f.key] = value;
          }
        }
        await workspaceApiOf(context).workspace(
          record == null ? 'POST' : 'PATCH',
          '/platform/planning${record == null ? '' : '/${record['id']}'}',
          body: {
            'kind': kind,
            if (kind != 'lead') 'tenantId': record?['tenantId'] ?? tenantId,
            'data': clean,
            'shared': kind != 'lead' && v['visibility'] == 'shared',
            if (record != null) 'version': record['version'],
          },
        );
        refresh();
      },
    );
  }

  Widget _record(
    BuildContext context,
    Json r,
    bool edit,
    VoidCallback refresh,
    Json snapshot,
  ) {
    final data = object(r['data']);
    return WorkspaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${data['title']}',
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
          ),
          const SizedBox(height: 8),
          for (final key in [
            'status',
            'stage',
            'rsvp',
            'description',
            'notes',
            'email',
            'phone',
            'location',
          ])
            if (data[key] != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('${pretty(key)}: ${pretty('${data[key]}')}'),
              ),
          for (final key in ['dueAt', 'startAt', 'nextFollowUpAt'])
            if (data[key] != null) Text('${pretty(key)}: ${when(data[key])}'),
          for (final key in [
            'estimate',
            'actual',
            'paid',
            'amount',
            'quoteAmount',
            'balanceDue',
            'estimatedBudget',
          ])
            if (data[key] != null)
              Text(
                '${pretty(key)}: ${money(data[key], data['currency'] ?? 'EUR')}',
              ),
          Wrap(
            spacing: 8,
            children: [
              if (edit && kind != 'file')
                TextButton.icon(
                  onPressed: () => _edit(context, r, refresh),
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Edit'),
                ),
              if (!edit && ['task', 'decision', 'document'].contains(kind))
                for (final action
                    in kind == 'task'
                        ? ['complete']
                        : kind == 'decision'
                        ? ['approve', 'reject']
                        : ['accept'])
                  TextButton(
                    onPressed: () => workspaceAction(context, () async {
                      await workspaceApiOf(context).workspace(
                        'POST',
                        '/platform/planning/${r['id']}/respond',
                        body: {'action': action, 'version': r['version']},
                      );
                    }, refresh),
                    child: Text(pretty(action)),
                  ),
              if (kind == 'file')
                TextButton(
                  onPressed: () => workspaceAction(context, () async {
                    final file = await workspaceApiOf(
                      context,
                    ).downloadWorkspaceDocument('${r['id']}');
                    if (context.mounted) {
                      await workspaceShareBytes(
                        context,
                        file.bytes,
                        file.name,
                        file.mime,
                      );
                    }
                  }, refresh),
                  child: const Text('Download'),
                ),
              if (edit)
                TextButton(
                  onPressed: () async {
                    if (await workspaceConfirm(
                          context,
                          'Delete item?',
                          'Remove this planning item?',
                        ) &&
                        context.mounted) {
                      await workspaceAction(context, () async {
                        await workspaceApiOf(context).workspace(
                          'DELETE',
                          '/platform/planning/${r['id']}?version=${r['version']}',
                        );
                      }, refresh);
                    }
                  },
                  child: const Text('Delete'),
                ),
            ],
          ),
          for (final response in rows(
            snapshot,
            'responses',
          ).where((s) => s['recordId'] == r['id']))
            Text(
              '${pretty('${response['action']}')} | ${when(response['createdAt'])}',
              style: const TextStyle(fontSize: 12, color: workspaceGreen),
            ),
        ],
      ),
    );
  }

  List<Widget> _calendar(Json d) {
    final events = <Json>[];
    for (final m in rows(d, 'meetings')) {
      if (m['status'] != 'cancelled') {
        events.add({
          'title': m['title'],
          'date': m['startsAt'],
          'type': 'Meeting',
        });
      }
    }
    for (final r in rows(d, 'records')) {
      final data = object(r['data']);
      if (r['kind'] == 'task') {
        events.add({
          'title': data['title'],
          'date': r['createdAt'],
          'type': 'Task assigned',
        });
      }
      for (final key in ['startAt', 'dueAt', 'nextFollowUpAt']) {
        if (data[key] != null) {
          events.add({
            'title': data['title'],
            'date': data[key],
            'type': r['kind'],
          });
          break;
        }
      }
    }
    for (final w in rows(d, 'weddings')) {
      if (w['weddingDate'] != null) {
        events.add({
          'title': w['name'],
          'date': w['weddingDate'],
          'type': 'Wedding',
        });
      }
    }
    for (final task in rows(d, 'legacyTasks')) {
      if (task['createdAt'] != null) {
        events.add({
          'title': task['title'],
          'date': task['createdAt'],
          'type': 'Task assigned',
        });
      }
      if (task['dueAt'] != null) {
        events.add({
          'title': task['title'],
          'date': task['dueAt'],
          'type': 'Task due',
        });
      }
    }
    final first = DateTime(month.year, month.month, 1),
        days = DateTime(month.year, month.month + 1, 0).day;
    List<Json> forDate(DateTime dt) => events.where((e) {
      final date = DateTime.tryParse('${e['date']}')?.toLocal();
      return date != null && day(date) == day(dt);
    }).toList();
    return [
      WorkspaceCard(
        child: Column(
          children: [
            Row(
              children: [
                IconButton(
                  tooltip: 'Previous month',
                  onPressed: () => setState(
                    () => month = DateTime(month.year, month.month - 1),
                  ),
                  icon: const Icon(Icons.chevron_left),
                ),
                Expanded(
                  child: Text(
                    '${const ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month.month - 1]} ${month.year}',
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                IconButton(
                  tooltip: 'Next month',
                  onPressed: () => setState(
                    () => month = DateTime(month.year, month.month + 1),
                  ),
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Table(
              children: [
                for (
                  int week = 0;
                  week < (first.weekday - 1 + days + 6) ~/ 7;
                  week++
                )
                  TableRow(
                    children: [
                      for (int column = 0; column < 7; column++)
                        Builder(
                          builder: (context) {
                            final value = week * 7 + column - first.weekday + 2;
                            if (value < 1 || value > days) {
                              return const SizedBox(height: 46);
                            }
                            final date = DateTime(
                                  month.year,
                                  month.month,
                                  value,
                                ),
                                items = forDate(date),
                                active = day(date) == day(selected);
                            return Padding(
                              padding: const EdgeInsets.all(2),
                              child: Tooltip(
                                message: items.isEmpty
                                    ? '${day(date)}: No events'
                                    : '${day(date)}\n${items.map((e) => '${e['type']}: ${e['title']}').join('\n')}',
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(10),
                                  onTap: () => setState(() => selected = date),
                                  child: Container(
                                    constraints: const BoxConstraints(
                                      minHeight: 42,
                                    ),
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      color: active
                                          ? workspaceGreen
                                          : items.isNotEmpty
                                          ? const Color(0xFFDFE8D5)
                                          : workspaceCream,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          '$value',
                                          style: TextStyle(
                                            color: active
                                                ? Colors.white
                                                : workspaceGreen,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                        if (items.isNotEmpty)
                                          Text(
                                            '${items.length}',
                                            style: TextStyle(
                                              fontSize: 9,
                                              color: active
                                                  ? Colors.white
                                                  : workspaceGreen,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                    ],
                  ),
              ],
            ),
          ],
        ),
      ),
      Text(
        day(selected),
        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
      ),
      const SizedBox(height: 12),
      if (forDate(selected).isEmpty)
        const WorkspaceEmpty('No tasks or events on this date.'),
      for (final e in forDate(selected))
        WorkspaceRow(
          title: '${e['title']}',
          subtitle: '${pretty('${e['type']}')} | ${when(e['date'])}',
        ),
    ];
  }
}

class OrganizerTeamView extends StatelessWidget {
  const OrganizerTeamView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(context).workspace('GET', '/platform/org/staff'),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.icon(
            onPressed: () => workspaceForm(
              context,
              title: 'Invite team member',
              fields: const [
                EntryField('email', 'Email', type: 'email'),
                EntryField('fullName', 'Full name'),
                EntryField(
                  'jobRole',
                  'Team role',
                  value: 'wedding_planner',
                  options: [
                    'wedding_planner',
                    'wedding_decorator',
                    'bridal_assistance',
                    'ceremony_coordinator',
                    'wedding_photographer',
                    'other',
                  ],
                ),
              ],
              save: (v) async {
                final result = object(
                  await workspaceApiOf(
                    context,
                  ).workspace('POST', '/platform/org/staff', body: v),
                );
                if (result['inviteUrl'] != null) {
                  await ClipboardBridge.copy('${result['inviteUrl']}');
                }
                refresh();
              },
            ),
            icon: const Icon(Icons.person_add_outlined),
            label: const Text('Invite member'),
          ),
          const SizedBox(height: 14),
          for (final member in rows(d, 'members'))
            WorkspaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${member['fullName']}',
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  Text('${member['email']}\n${pretty('${member['jobRole']}')}'),
                  const SizedBox(height: 10),
                  for (final w in rows(member, 'weddings'))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('${w['name']}'),
                      trailing: IconButton(
                        tooltip: 'Remove wedding assignment',
                        icon: const Icon(Icons.remove_circle_outline),
                        onPressed: () async {
                          if (await workspaceConfirm(
                                context,
                                'Remove assignment?',
                                'Remove access to ${w['name']}?',
                              ) &&
                              context.mounted) {
                            await workspaceAction(context, () async {
                              await workspaceApiOf(context).workspace(
                                'DELETE',
                                '/platform/org/staff/${member['id']}/weddings/${w['id']}',
                              );
                            }, refresh);
                          }
                        },
                      ),
                    ),
                  Wrap(
                    spacing: 8,
                    children: [
                      OutlinedButton(
                        onPressed: () => workspaceForm(
                          context,
                          title: 'Assign wedding',
                          fields: [
                            EntryField(
                              'weddingId',
                              'Wedding',
                              labels: {
                                for (final w in rows(d, 'availableWeddings'))
                                  '${w['id']}': '${w['name']}',
                              },
                              options: rows(
                                d,
                                'availableWeddings',
                              ).map((w) => '${w['id']}').toList(),
                            ),
                          ],
                          save: (v) async {
                            await workspaceApiOf(context).workspace(
                              'POST',
                              '/platform/org/staff/${member['id']}/weddings',
                              body: {
                                'weddingId': v['weddingId'],
                                'action': 'assign',
                              },
                            );
                            refresh();
                          },
                        ),
                        child: const Text('Assign wedding'),
                      ),
                      TextButton(
                        onPressed: () async {
                          if (await workspaceConfirm(
                                context,
                                'Remove team member?',
                                'Revoke organizer access for this member?',
                              ) &&
                              context.mounted) {
                            await workspaceAction(context, () async {
                              await workspaceApiOf(context).workspace(
                                'DELETE',
                                '/platform/org/staff/${member['id']}',
                              );
                            }, refresh);
                          }
                        },
                        child: const Text('Remove'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          if (rows(d, 'members').isEmpty)
            const WorkspaceEmpty('No team members yet.'),
          for (final invite in rows(d, 'invites'))
            WorkspaceRow(
              title: '${invite['email']}',
              subtitle: 'Invitation pending ? ${when(invite['expiresAt'])}',
            ),
        ],
      );
    },
  );
}

class OrganizerBrandView extends StatelessWidget {
  const OrganizerBrandView({super.key, required this.appearance});
  final bool appearance;
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(context).workspace(
      'GET',
      appearance ? '/platform/workspace-theme' : '/platform/org',
    ),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!appearance) ...[
            WorkspaceRow(
              title: '${d['name']}',
              subtitle: '${d['billingEmail'] ?? ''}',
            ),
            if (d['logoUrl'] != null)
              WorkspaceCard(
                child: Image.network(
                  '${Uri.parse(AppConfig.apiBaseUrl).origin}${d['logoUrl']}',
                  height: 100,
                  errorBuilder: (_, _, _) =>
                      const Icon(Icons.image_not_supported_outlined),
                ),
              ),
            FilledButton(
              onPressed: () => workspaceForm(
                context,
                title: 'Business details',
                fields: [
                  EntryField('name', 'Business name', value: '${d['name']}'),
                  EntryField(
                    'billingEmail',
                    'Billing email',
                    value: '${d['billingEmail'] ?? ''}',
                    type: 'email',
                  ),
                ],
                save: (v) async {
                  await workspaceApiOf(
                    context,
                  ).workspace('PATCH', '/platform/org', body: v);
                  refresh();
                },
              ),
              child: const Text('Edit business'),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => workspaceAction(context, () async {
                final file = await ImagePicker().pickImage(
                  source: ImageSource.gallery,
                  maxWidth: 1200,
                  imageQuality: 88,
                );
                if (file != null && context.mounted) {
                  await workspaceApiOf(context).uploadWorkspaceImage(
                    '/platform/org/logo',
                    await file.readAsBytes(),
                    file.name,
                  );
                }
              }, refresh),
              icon: const Icon(Icons.add_photo_alternate_outlined),
              label: const Text('Change logo'),
            ),
            if (d['logoUrl'] != null)
              TextButton(
                onPressed: () => workspaceAction(context, () async {
                  await workspaceApiOf(
                    context,
                  ).workspace('DELETE', '/platform/org/logo');
                }, refresh),
                child: const Text('Reset logo'),
              ),
          ] else ...[
            WorkspaceCard(
              child: Column(
                children: [
                  for (final e in _colors(d).entries)
                    ListTile(
                      leading: CircleAvatar(
                        backgroundColor: Color(
                          int.parse(e.value.substring(1), radix: 16) |
                              0xff000000,
                        ),
                      ),
                      title: Text(pretty(e.key)),
                      trailing: Text(e.value),
                    ),
                ],
              ),
            ),
            FilledButton.icon(
              onPressed: () => workspaceForm(
                context,
                title: 'Dashboard colors',
                fields: [
                  for (final e in _colors(d).entries)
                    EntryField(e.key, pretty(e.key), value: e.value),
                ],
                save: (v) async {
                  if (v.values.any(
                    (c) => !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(c),
                  )) {
                    throw const FormatException(
                      'Use six-digit hex colors, for example #455c48.',
                    );
                  }
                  await workspaceApiOf(context).workspace(
                    'PATCH',
                    '/platform/workspace-theme',
                    body: {'colors': v},
                  );
                  refresh();
                },
              ),
              icon: const Icon(Icons.palette_outlined),
              label: const Text('Edit colors'),
            ),
            TextButton(
              onPressed: () => workspaceAction(context, () async {
                await workspaceApiOf(
                  context,
                ).workspace('DELETE', '/platform/workspace-theme');
              }, refresh),
              child: const Text('Restore default colors'),
            ),
          ],
        ],
      );
    },
  );
  Map<String, String> _colors(Json d) => {
    for (final e in const {
      'background': '#faf8f3',
      'surface': '#ffffff',
      'sidebar': '#faf8f3',
      'header': '#faf8f3',
      'accent': '#455c48',
    }.entries)
      e.key: '${object(d['colors'])[e.key] ?? e.value}',
  };
}

class OrganizerCreditsView extends StatelessWidget {
  const OrganizerCreditsView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () async {
      final api = workspaceApiOf(context);
      final result = await Future.wait([
        api.workspace('GET', '/platform/org/partner'),
        api.workspace('GET', '/organizer-packages'),
        api.workspace('GET', '/organizer-packages/purchases'),
      ]);
      return {
        'summary': result[0],
        'packages': result[1],
        'purchases': result[2],
      };
    },
    builder: (raw, refresh) {
      final d = object(raw), s = object(d['summary']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          WorkspaceMetrics({
            'Available credits': '${s['balance']}',
            'Weddings created': '${s['creditsUsed']}',
            'Package rewards': '${s['referrals']}',
            'Starting credits': '${s['initialCredits']}',
          }),
          const WorkspaceRow(
            title: '1 credit = 1 wedding',
            subtitle:
                'Creating a wedding uses one credit. Its first qualifying package purchase returns one credit.',
          ),
          for (final p in rows(d['packages']))
            WorkspaceRow(
              title: '${p['name']}',
              subtitle:
                  '${p['credits']} weddings/month · ${p['price'] == null ? 'Not available' : '${money(p['price'], p['currency'] ?? 'EUR')}/month'}',
              trailing: p['price'] == null
                  ? null
                  : FilledButton(
                      onPressed: () => workspaceAction(context, () async {
                        final checkout = object(
                          await workspaceApiOf(context).workspace(
                            'POST',
                            '/organizer-packages/checkout',
                            body: {'packageId': p['id']},
                          ),
                        );
                        final url = Uri.tryParse('${checkout['redirectUrl']}');
                        if (url == null || url.scheme != 'https') {
                          throw const FormatException(
                            'Secure checkout is unavailable.',
                          );
                        }
                        if (!await launchUrl(
                          url,
                          mode: LaunchMode.externalApplication,
                        )) {
                          throw const FormatException(
                            'Could not open checkout.',
                          );
                        }
                      }, refresh),
                      child: const Text('Subscribe'),
                    ),
            ),
          const Text(
            'Purchases',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          for (final p in rows(d['purchases']))
            WorkspaceRow(
              title: '${p['packageName']}',
              subtitle:
                  '${p['credits']} credits ? ${money(p['amount'], p['currency'] ?? 'EUR')}\n${p['status']} | ${when(p['createdAt'])}',
              trailing: p['status'] == 'pending'
                  ? TextButton(
                      onPressed: () => workspaceAction(context, () async {
                        await workspaceApiOf(context).workspace(
                          'POST',
                          '/organizer-packages/confirm',
                          body: {'purchaseId': p['id']},
                        );
                      }, refresh),
                      child: const Text('Check payment'),
                    )
                  : null,
            ),
          const Text(
            'Credit history',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          for (final h in rows(s, 'history'))
            WorkspaceRow(
              title: '${h['amount']} | ${pretty('${h['reason']}')}',
              subtitle: '${h['note'] ?? ''}\n${when(h['createdAt'])}',
            ),
        ],
      );
    },
  );
}

class GuestAccessView extends StatelessWidget {
  const GuestAccessView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(context).me(),
    builder: (raw, refresh) {
      final account = raw;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          WorkspaceRow(
            title: 'Wedding guest code',
            subtitle: account.guestCode ?? 'Guest code is not available.',
          ),
          if (account.guestCode != null)
            OutlinedButton.icon(
              onPressed: () => ClipboardBridge.copy('${account.guestCode}'),
              icon: const Icon(Icons.copy),
              label: const Text('Copy guest code'),
            ),
          if (account.user.tenantId != null)
            PlanningView(
              mode: 'planning',
              initialKind: 'guest',
              tenantId: account.user.tenantId,
            ),
        ],
      );
    },
  );
}

class ClipboardBridge {
  static Future<void> copy(String value) =>
      Clipboard.setData(ClipboardData(text: value));
}

class OrganizerWeddingScreen extends StatelessWidget {
  const OrganizerWeddingScreen({
    super.key,
    required this.id,
    required this.name,
  });
  final String id, name;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(name)),
    body: SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(18),
        child: WeddingDetailView(id: id),
      ),
    ),
  );
}

class WeddingDetailView extends StatelessWidget {
  const WeddingDetailView({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () =>
        workspaceApiOf(context).workspace('GET', '/platform/org/weddings/$id'),
    builder: (raw, refresh) {
      final data = object(raw), wedding = object(data['wedding']);
      final manage = data['canManageBilling'] == true;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          WorkspaceRow(
            title: '${wedding['name']}',
            subtitle:
                '${wedding['weddingDate'] ?? 'Date not set'} | ${wedding['status']}\nGuest code: ${data['guestCode'] ?? 'Not available'}',
          ),
          if (manage)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: () => workspaceForm(
                    context,
                    title: 'Wedding details',
                    fields: [
                      EntryField(
                        'name',
                        'Wedding name',
                        value: '${wedding['name']}',
                      ),
                      EntryField(
                        'weddingDate',
                        'Wedding date',
                        value: '${wedding['weddingDate'] ?? ''}',
                        type: 'date',
                        required: false,
                      ),
                      EntryField(
                        'clientEmail',
                        'Client email',
                        value: '${wedding['clientEmail'] ?? ''}',
                        type: 'email',
                        required: false,
                      ),
                    ],
                    save: (v) async {
                      await workspaceApiOf(context).workspace(
                        'PATCH',
                        '/platform/org/weddings/$id',
                        body: {
                          for (final e in v.entries)
                            if (e.value.isNotEmpty) e.key: e.value,
                        },
                      );
                      refresh();
                    },
                  ),
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Edit wedding'),
                ),
                OutlinedButton(
                  onPressed: () async {
                    final action = wedding['status'] == 'archived'
                        ? 'restore'
                        : 'archive';
                    if (await workspaceConfirm(
                          context,
                          '${pretty(action)} wedding?',
                          'Confirm this change for ${wedding['name']}.',
                        ) &&
                        context.mounted) {
                      await workspaceAction(context, () async {
                        await workspaceApiOf(context).workspace(
                          'POST',
                          '/platform/org/weddings/$id/$action',
                        );
                      }, refresh);
                    }
                  },
                  child: Text(
                    wedding['status'] == 'archived' ? 'Restore' : 'Archive',
                  ),
                ),
              ],
            ),
          const SizedBox(height: 16),
          ExpansionTile(
            title: const Text('People & access'),
            children: [
              if (manage)
                FilledButton.icon(
                  onPressed: () => workspaceForm(
                    context,
                    title: 'Invite wedding member',
                    fields: const [
                      EntryField('email', 'Email', type: 'email'),
                      EntryField('fullName', 'Full name', required: false),
                      EntryField(
                        'access',
                        'Access',
                        value: 'view',
                        options: ['view', 'full'],
                        labels: {
                          'view': 'View only',
                          'full': 'Full wedding access',
                        },
                      ),
                    ],
                    save: (v) async {
                      final result = object(
                        await workspaceApiOf(context).workspace(
                          'POST',
                          '/platform/org/weddings/$id/invite',
                          body: {
                            'email': v['email'],
                            if (v['fullName']!.isNotEmpty)
                              'fullName': v['fullName'],
                            'role': 'client_owner',
                            'access': {'level': v['access']},
                            'returnLink': true,
                          },
                        ),
                      );
                      refresh();
                      if (context.mounted && result['inviteUrl'] != null) {
                        await showDialog(
                          context: context,
                          builder: (_) => AlertDialog(
                            title: const Text('Invitation created'),
                            content: SelectableText('${result['inviteUrl']}'),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(context),
                                child: const Text('Done'),
                              ),
                            ],
                          ),
                        );
                      }
                    },
                  ),
                  icon: const Icon(Icons.person_add_alt),
                  label: const Text('Invite member'),
                ),
              for (final member in rows(data, 'members'))
                WorkspaceRow(
                  title: '${member['fullName'] ?? member['email']}',
                  subtitle:
                      '${member['email']}\n${pretty('${member['access']}')}',
                  trailing: manage && member['userId'] != StudioSession.user?.id
                      ? PopupMenuButton<String>(
                          onSelected: (action) async {
                            if (action == 'remove') {
                              if (await workspaceConfirm(
                                    context,
                                    'Remove wedding access?',
                                    'Remove access for ${member['email']}?',
                                  ) &&
                                  context.mounted) {
                                await workspaceAction(context, () async {
                                  await workspaceApiOf(context).workspace(
                                    'DELETE',
                                    '/platform/org/weddings/$id/members/${member['userId']}',
                                  );
                                }, refresh);
                              }
                            } else {
                              await workspaceAction(context, () async {
                                await workspaceApiOf(context).workspace(
                                  'PATCH',
                                  '/platform/org/weddings/$id/members/${member['userId']}',
                                  body: {'level': action},
                                );
                              }, refresh);
                            }
                          },
                          itemBuilder: (_) => const [
                            PopupMenuItem(
                              value: 'view',
                              child: Text('View only'),
                            ),
                            PopupMenuItem(
                              value: 'full',
                              child: Text('Full wedding access'),
                            ),
                            PopupMenuItem(
                              value: 'remove',
                              child: Text('Remove access'),
                            ),
                          ],
                        )
                      : null,
                ),
              for (final invite in rows(data, 'invites'))
                WorkspaceRow(
                  title: '${invite['email']}',
                  subtitle: 'Invitation pending',
                  trailing: manage
                      ? IconButton(
                          tooltip: 'Revoke invitation',
                          icon: const Icon(Icons.cancel_outlined),
                          onPressed: () async {
                            if (await workspaceConfirm(
                                  context,
                                  'Revoke invitation?',
                                  'Cancel this invitation?',
                                ) &&
                                context.mounted) {
                              await workspaceAction(context, () async {
                                await workspaceApiOf(context).workspace(
                                  'DELETE',
                                  '/platform/org/weddings/$id/invites/${invite['id']}',
                                );
                              }, refresh);
                            }
                          },
                        )
                      : null,
                ),
            ],
          ),
          const SizedBox(height: 12),
          PlanningView(mode: 'planning', tenantId: id),
        ],
      );
    },
  );
}
