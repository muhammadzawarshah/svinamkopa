import 'package:file_picker/file_picker.dart';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import '../../config/app_config.dart';
import '../../config/studio_session.dart';
import '../../widgets/workspace_ui.dart';
import '../../l10n/i18n.dart';
import '../../widgets/studio/organizer_plans.dart';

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
            WorkspaceEmpty(tr('Create a wedding to set its budget.')),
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
                        ? tr('Not set')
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
                              ? tr('Set budget')
                              : tr('Edit budget'),
                          fields: [
                            EntryField(
                              'total',
                              tr('Total budget (EUR)'),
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
                              ? tr('Set budget')
                              : tr('Edit budget'),
                        ),
                      ),
                      FilledButton.icon(
                        onPressed: wedding['total'] == null
                            ? null
                            : () {
                                final attempt = WorkspaceAttempt();
                                workspaceForm(
                                  context,
                                  title: tr('Record payment'),
                                  fields: [
                                    EntryField(
                                      'kind',
                                      tr('Entry type'),
                                      value: 'payment',
                                      options: ['payment', 'refund'],
                                    ),
                                    EntryField(
                                      'amount',
                                      tr('Amount (EUR)'),
                                      type: 'money',
                                    ),
                                    EntryField(
                                      'paidOn',
                                      tr('Payment date'),
                                      value: day(DateTime.now()),
                                      type: 'date',
                                    ),
                                    EntryField(
                                      'method',
                                      tr('Method'),
                                      value: 'bank',
                                      options: [
                                        'bank',
                                        'cash',
                                        'card',
                                        'other',
                                      ],
                                    ),
                                    EntryField(
                                      'note',
                                      tr('Note'),
                                      required: false,
                                    ),
                                  ],
                                  save: (v) async {
                                    final body = <String, dynamic>{
                                      ...v,
                                      'amount': euroCents(v['amount']!),
                                    };
                                    if (body['amount'] == 0) {
                                      throw FormatException(
                                        tr('Enter an amount greater than zero.'),
                                      );
                                    }
                                    if (v['paidOn']!.compareTo(
                                          day(DateTime.now().toUtc()),
                                        ) >
                                        0) {
                                      throw FormatException(
                                        tr('Payment date cannot be in the future.'),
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
                        label: Text(tr('Record payment')),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ExpansionTile(
                    tilePadding: EdgeInsets.zero,
                    title: Text(tr('Payment history')),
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
                              Text(tr('No payments recorded.')),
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
                                        tooltip: tr('Void payment'),
                                        icon: const Icon(Icons.undo),
                                        onPressed: () async {
                                          if (await workspaceConfirm(
                                                context,
                                                tr('Void payment?'),
                                                tr('This entry will be excluded from totals. Its audit history is retained.'),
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
                title: tr('Schedule meeting'),
                fields: [
                  EntryField('email', tr('Invitee email'), type: 'email'),
                  EntryField('title', tr('Meeting title')),
                  EntryField(
                    'startsAt',
                    tr('Meeting time (device local)'),
                    value: DateTime.now()
                        .add(const Duration(days: 1))
                        .toIso8601String(),
                    type: 'datetime',
                  ),
                  EntryField(
                    'timeZone',
                    tr('Email display timezone'),
                    value: 'Europe/Riga',
                  ),
                  EntryField(
                    'language',
                    tr('Email language'),
                    value: 'en',
                    options: ['en', 'lv'],
                  ),
                ],
                save: (v) async {
                  final startsAt = DateTime.tryParse(v['startsAt']!);
                  if (startsAt == null || !startsAt.isAfter(DateTime.now())) {
                    throw FormatException(
                      tr('Choose a future meeting time.'),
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
            label: Text(tr('Schedule meeting')),
          ),
          const SizedBox(height: 14),
          if (d['emailConfigured'] == false)
            WorkspaceRow(
              title: tr('Email delivery is not configured'),
              subtitle:
                  tr('Meetings can be saved; email reminders need a configured mail provider.'),
            ),
          if (rows(d, 'meetings').isEmpty)
            WorkspaceEmpty(tr('No meetings scheduled.')),
          for (final m in rows(d, 'meetings'))
            WorkspaceRow(
              title: '${m['title']}',
              subtitle:
                  trArgs('{0}\n{1} (device local)\nEmail timezone: {2} | {3}{4}', [m['email'], when(m['startsAt']), m['timeZone'], m['status'], m['reminderSentAt'] != null ? '\nReminder sent' : '']),
              trailing:
                  m['status'] == 'scheduled' &&
                      (DateTime.tryParse(
                            '${m['startsAt']}',
                          )?.isAfter(DateTime.now()) ??
                          false)
                  ? IconButton(
                      tooltip: tr('Cancel meeting'),
                      icon: const Icon(Icons.event_busy_outlined),
                      onPressed: () async {
                        if (await workspaceConfirm(
                              context,
                              tr('Cancel meeting?'),
                              tr('Cancel this scheduled meeting?'),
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
        ? tr('Guest name')
        : kind == 'lead'
        ? tr('Couple / enquiry name')
        : tr('Title'),
    value: '${data['title'] ?? ''}',
  ),
  if (_planningOptions.containsKey(kind))
    EntryField(
      kind == 'lead'
          ? 'stage'
          : kind == 'guest'
          ? 'rsvp'
          : 'status',
      tr('Status'),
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
      tr('Description'),
      value: '${data['description'] ?? ''}',
      type: 'multiline',
      required: false,
    ),
  if (kind == 'task')
    EntryField(
      'priority',
      tr('Priority'),
      value: '${data['priority'] ?? 'normal'}',
      options: const ['low', 'normal', 'high'],
    ),
  if (['vendor', 'budget', 'task'].contains(kind))
    EntryField(
      'category',
      tr('Category'),
      value: '${data['category'] ?? ''}',
      required: false,
    ),
  if (['vendor', 'guest', 'lead'].contains(kind)) ...[
    EntryField(
      'email',
      tr('Email'),
      value: '${data['email'] ?? ''}',
      type: 'email',
      required: false,
    ),
    EntryField(
      'phone',
      tr('Phone'),
      value: '${data['phone'] ?? ''}',
      required: false,
    ),
  ],
  if (kind == 'vendor')
    EntryField(
      'contactName',
      tr('Contact name'),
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
      tr('Currency'),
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
      tr('Starts (device local)'),
      value:
          DateTime.tryParse(
            '${data['startAt']}',
          )?.toLocal().toIso8601String() ??
          DateTime.now().add(const Duration(days: 1)).toIso8601String(),
      type: 'datetime',
    ),
    EntryField(
      'endAt',
      tr('Ends (device local)'),
      value:
          DateTime.tryParse('${data['endAt']}')?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
    EntryField(
      'location',
      tr('Location'),
      value: '${data['location'] ?? ''}',
      required: false,
    ),
  ],
  if (['task', 'vendor', 'budget', 'document', 'decision'].contains(kind))
    EntryField(
      'dueAt',
      tr('Due (device local)'),
      value:
          DateTime.tryParse('${data['dueAt']}')?.toLocal().toIso8601String() ??
          '',
      type: 'datetime',
      required: false,
    ),
  if (kind == 'lead') ...[
    EntryField(
      'weddingDate',
      tr('Wedding date'),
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
      tr('Next follow-up'),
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
      tr('Document type'),
      value: '${data['documentType'] ?? 'proposal'}',
      options: const ['proposal', 'contract', 'invoice'],
    ),
    EntryField(
      'content',
      tr('Content'),
      value: '${data['content'] ?? ''}',
      type: 'multiline',
    ),
    EntryField(
      'invoiceNumber',
      tr('Invoice number'),
      value: '${data['invoiceNumber'] ?? ''}',
      required: false,
    ),
  ],
  if (!['task', 'decision', 'document'].contains(kind))
    EntryField(
      'notes',
      tr('Notes'),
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
              decoration: InputDecoration(labelText: tr('Wedding')),
              items: [
                DropdownMenuItem(
                  value: '',
                  child: Text(tr('All assigned weddings')),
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
              decoration: InputDecoration(
                labelText: tr('Search'),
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
                  kind == 'lead' ? tr('Add enquiry') : trArgs('Add {0}', [pretty(kind)]),
                ),
              ),
            if (kind != 'lead' && tenantId == null && canEdit)
              Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Text(tr('Choose one wedding to add planning items.')),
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
                    title: tr('Upload document'),
                    fields: [
                      EntryField('title', tr('Title'), value: file.name),
                      EntryField(
                        'description',
                        tr('Description'),
                        required: false,
                        type: 'multiline',
                      ),
                      EntryField(
                        'shared',
                        tr('Visibility'),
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
                label: Text(tr('Upload document')),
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
                label: Text(tr('Add wedding checklist')),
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
                trArgs('No {0} yet.', [kind == 'lead' ? 'enquiries' : '${pretty(kind)} items']),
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
              Text(
                tr('Showing the first 2,000 items. Select a wedding to narrow the results.'),
              ),
            if (kind == 'guest' && tenantId != null && canEdit)
              OutlinedButton.icon(
                onPressed: () => workspaceForm(
                  context,
                  title: tr('Import guests CSV'),
                  fields: [
                    EntryField(
                      'csv',
                      tr('CSV with name, email, phone columns'),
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
                label: Text(tr('Import guests CSV')),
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
      title: record == null ? trArgs('Add {0}', [pretty(kind)]) : trArgs('Edit {0}', [pretty(kind)]),
      fields: [
        ...planningFields(kind, data),
        if (kind != 'lead')
          EntryField(
            'visibility',
            tr('Visibility'),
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
              throw FormatException(tr('Choose a valid date and time.'));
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
                  label: Text(tr('Edit')),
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
                  child: Text(tr('Download')),
                ),
              if (edit)
                TextButton(
                  onPressed: () async {
                    if (await workspaceConfirm(
                          context,
                          tr('Delete item?'),
                          tr('Remove this planning item?'),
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
                  child: Text(tr('Delete')),
                ),
            ],
          ),
          for (final response in rows(
            snapshot,
            'responses',
          ).where((s) => s['recordId'] == r['id']))
            Text(
              '${pretty('${response['action']}')} | ${when(response['createdAt'])}',
              style: const TextStyle(fontSize: 13.5, color: workspaceGreen),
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
                  tooltip: tr('Previous month'),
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
                  tooltip: tr('Next month'),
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
                                    ? trArgs('{0}: No events', [day(date)])
                                    : '${day(date)}\n${items.map((e) => '${tr('${e['type']}')}: ${e['title']}').join('\n')}',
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
                                              fontSize: 11,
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
        WorkspaceEmpty(tr('No tasks or events on this date.')),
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
              title: tr('Invite team member'),
              fields: [
                EntryField('email', tr('Email'), type: 'email'),
                EntryField('fullName', tr('Full name')),
                EntryField(
                  'jobRole',
                  tr('Team role'),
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
                refresh();
                if (context.mounted) await showInviteResult(context, result);
              },
            ),
            icon: const Icon(Icons.person_add_outlined),
            label: Text(tr('Invite member')),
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
                        tooltip: tr('Remove wedding assignment'),
                        icon: const Icon(Icons.remove_circle_outline),
                        onPressed: () async {
                          if (await workspaceConfirm(
                                context,
                                tr('Remove assignment?'),
                                trArgs('Remove access to {0}?', [w['name']]),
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
                          title: tr('Assign wedding'),
                          fields: [
                            EntryField(
                              'weddingId',
                              tr('Wedding'),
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
                        child: Text(tr('Assign wedding')),
                      ),
                      TextButton(
                        onPressed: () async {
                          if (await workspaceConfirm(
                                context,
                                tr('Remove team member?'),
                                tr('Revoke organizer access for this member?'),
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
                        child: Text(tr('Remove')),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          if (rows(d, 'members').isEmpty)
            WorkspaceEmpty(tr('No team members yet.')),
          for (final invite in rows(d, 'invites'))
            WorkspaceRow(
              title: '${invite['email']}',
              subtitle: trArgs('Invitation pending ? {0}', [when(invite['expiresAt'])]),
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
                title: tr('Business details'),
                fields: [
                  EntryField('name', tr('Business name'), value: '${d['name']}'),
                  EntryField(
                    'billingEmail',
                    tr('Billing email'),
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
              child: Text(tr('Edit business')),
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
              label: Text(tr('Change logo')),
            ),
            if (d['logoUrl'] != null)
              TextButton(
                onPressed: () => workspaceAction(context, () async {
                  await workspaceApiOf(
                    context,
                  ).workspace('DELETE', '/platform/org/logo');
                }, refresh),
                child: Text(tr('Reset logo')),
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
                title: tr('Dashboard colors'),
                fields: [
                  for (final e in _colors(d).entries)
                    EntryField(e.key, pretty(e.key), value: e.value),
                ],
                save: (v) async {
                  if (v.values.any(
                    (c) => !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(c),
                  )) {
                    throw FormatException(
                      tr('Use six-digit hex colors, for example #455c48.'),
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
              label: Text(tr('Edit colors')),
            ),
            TextButton(
              onPressed: () => workspaceAction(context, () async {
                await workspaceApiOf(
                  context,
                ).workspace('DELETE', '/platform/workspace-theme');
              }, refresh),
              child: Text(tr('Restore default colors')),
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
        api.workspace('GET', '/organizer-packages/purchases'),
      ]);
      return {'summary': result[0], 'purchases': result[1]};
    },
    builder: (raw, refresh) {
      final d = object(raw), s = object(d['summary']);
      final unlimited = s['unlimited'] == true;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          WorkspaceMetrics(unlimited
              ? {
                  'Weddings': 'Unlimited',
                  'Weddings created': '${s['weddings'] ?? s['creditsUsed']}',
                  'Package rewards': '${s['referrals']}',
                }
              : {
                  'Available credits': '${s['balance']}',
                  'Weddings created': '${s['weddings'] ?? s['creditsUsed']}',
                  'Package rewards': '${s['referrals']}',
                  'Starting credits': '${s['initialCredits']}',
                }),
          unlimited
              ? WorkspaceRow(
                  title: tr('Unlimited weddings'),
                  subtitle:
                      tr('Your monthly plan includes unlimited weddings. Creating a wedding uses no credits.'),
                )
              : WorkspaceRow(
                  title: tr('1 credit = 1 wedding'),
                  subtitle:
                      tr('Creating a wedding uses one credit. Its first qualifying package purchase returns one credit.'),
                ),
          const SizedBox(height: 6),
          if (AppConfig.externalPurchasesEnabled) const OrganizerPlans(),
          const SizedBox(height: 18),
          Text(
            tr('Purchases'),
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          for (final p in rows(d['purchases']))
            WorkspaceRow(
              title: '${p['packageName']}',
              subtitle:
                  '${p['unlimited'] == true ? tr('Unlimited weddings') : trArgs('{0} credits', [p['credits']])} · ${money(p['amount'], p['currency'] ?? 'EUR')}\n${pretty('${p['status']}')} | ${when(p['createdAt'])}',
              trailing: p['status'] == 'pending'
                  ? TextButton(
                      onPressed: () => workspaceAction(context, () async {
                        await workspaceApiOf(context).workspace(
                          'POST',
                          '/organizer-packages/confirm',
                          body: {'purchaseId': p['id']},
                        );
                      }, refresh),
                      child: Text(tr('Check payment')),
                    )
                  : null,
            ),
          Text(
            tr('Credit history'),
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
            title: tr('Wedding guest code'),
            subtitle: account.guestCode ?? tr('Guest code is not available.'),
          ),
          if (account.guestCode != null)
            OutlinedButton.icon(
              onPressed: () => ClipboardBridge.copy('${account.guestCode}'),
              icon: const Icon(Icons.copy),
              label: Text(tr('Copy guest code')),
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
                trArgs('{0} | {1}\nGuest code: {2}', [wedding['weddingDate'] ?? 'Date not set', wedding['status'], data['guestCode'] ?? 'Not available']),
          ),
          if (manage)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: () => workspaceForm(
                    context,
                    title: tr('Wedding details'),
                    fields: [
                      EntryField(
                        'name',
                        tr('Wedding name'),
                        value: '${wedding['name']}',
                      ),
                      EntryField(
                        'weddingDate',
                        tr('Wedding date'),
                        value: '${wedding['weddingDate'] ?? ''}',
                        type: 'date',
                        required: false,
                      ),
                      EntryField(
                        'clientEmail',
                        tr('Client email'),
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
                  label: Text(tr('Edit wedding')),
                ),
                OutlinedButton(
                  onPressed: () async {
                    final action = wedding['status'] == 'archived'
                        ? 'restore'
                        : 'archive';
                    if (await workspaceConfirm(
                          context,
                          '${pretty(action)} wedding?',
                          trArgs('Confirm this change for {0}.', [wedding['name']]),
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
                    wedding['status'] == 'archived' ? tr('Restore') : tr('Archive'),
                  ),
                ),
              ],
            ),
          const SizedBox(height: 16),
          ExpansionTile(
            title: Text(tr('People & access')),
            children: [
              if (manage)
                FilledButton.icon(
                  onPressed: () => workspaceForm(
                    context,
                    title: tr('Invite wedding member'),
                    fields: [
                      EntryField('email', tr('Email'), type: 'email'),
                      EntryField('fullName', tr('Full name'), required: false),
                      EntryField(
                        'access',
                        tr('Access'),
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
                      if (context.mounted) {
                        await showInviteResult(context, result);
                      }
                    },
                  ),
                  icon: const Icon(Icons.person_add_alt),
                  label: Text(tr('Invite member')),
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
                                    tr('Remove wedding access?'),
                                    trArgs('Remove access for {0}?', [member['email']]),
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
                          itemBuilder: (_) => [
                            PopupMenuItem(
                              value: 'view',
                              child: Text(tr('View only')),
                            ),
                            PopupMenuItem(
                              value: 'full',
                              child: Text(tr('Full wedding access')),
                            ),
                            PopupMenuItem(
                              value: 'remove',
                              child: Text(tr('Remove access')),
                            ),
                          ],
                        )
                      : null,
                ),
              for (final invite in rows(data, 'invites'))
                WorkspaceRow(
                  title: '${invite['email']}',
                  subtitle: tr('Invitation pending'),
                  trailing: manage
                      ? IconButton(
                          tooltip: tr('Revoke invitation'),
                          icon: const Icon(Icons.cancel_outlined),
                          onPressed: () async {
                            if (await workspaceConfirm(
                                  context,
                                  tr('Revoke invitation?'),
                                  tr('Cancel this invitation?'),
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

/// Tells the organiser what happened to an invitation: emailed with its link,
/// joined straight away (an existing account), or not emailed — then the link
/// is there to copy or share by WhatsApp, so nobody is left without a way in.
Future<void> showInviteResult(BuildContext context, Json result) async {
  final email = '${result['email'] ?? ''}';
  final url = result['inviteUrl'] == null ? null : '${result['inviteUrl']}';
  final emailed = result['emailed'] == true;
  final joined = result['joined'] == true;
  final String title;
  final String body;
  if (joined) {
    title = tr('Added to the wedding');
    body = emailed
        ? trArgs('{0} already has an account, so they were added straight away. We emailed them to let them know.', [email])
        : trArgs('{0} already has an account, so they were added straight away. They can sign in with that email.', [email]);
  } else if (emailed) {
    title = tr('Invitation sent');
    body = trArgs('We emailed an invitation link to {0}. You can also share the link yourself:', [email]);
  } else {
    title = tr('Email could not be sent');
    body = trArgs('The invitation for {0} is ready, but the email did not go out. Send them this link by WhatsApp or email:', [email]);
  }
  await showDialog<void>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      icon: Icon(
        emailed || joined
            ? Icons.mark_email_read_outlined
            : Icons.link_rounded,
        color: workspaceGreen,
      ),
      title: Text(title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(body),
          if (url != null) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFF2F3EE),
                borderRadius: BorderRadius.circular(10),
              ),
              child: SelectableText(url, style: const TextStyle(fontSize: 14)),
            ),
          ],
        ],
      ),
      actions: [
        if (url != null) ...[
          TextButton.icon(
            onPressed: () async {
              await ClipboardBridge.copy(url);
              if (dialogContext.mounted) {
                ScaffoldMessenger.maybeOf(dialogContext)?.showSnackBar(
                  SnackBar(content: Text(tr('Invite link copied'))),
                );
              }
            },
            icon: const Icon(Icons.copy_rounded, size: 18),
            label: Text(tr('Copy')),
          ),
          TextButton.icon(
            onPressed: () => SharePlus.instance.share(
              ShareParams(
                text: trArgs('You are invited to Svinamkopa: {0}', [url]),
                subject: tr('Your Svinamkopa invitation'),
              ),
            ),
            icon: const Icon(Icons.ios_share_rounded, size: 18),
            label: Text(tr('Share')),
          ),
        ],
        FilledButton(
          onPressed: () => Navigator.pop(dialogContext),
          child: Text(tr('Done')),
        ),
      ],
    ),
  );
}
