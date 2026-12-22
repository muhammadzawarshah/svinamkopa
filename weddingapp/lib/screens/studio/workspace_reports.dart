import '../../widgets/studio/admin_policy_panel.dart';
import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../config/app_config.dart';
import '../../widgets/workspace_ui.dart';
import '../../l10n/i18n.dart';

String reportValue(Json metric, String currency) => metric['format'] == 'money'
    ? money(metric['value'], currency)
    : metric['format'] == 'percent'
    ? '${(num.tryParse('${metric['value']}') ?? 0).toStringAsFixed(1)}%'
    : '${metric['value'] ?? 0}';

class BusinessReportView extends StatefulWidget {
  const BusinessReportView({super.key, required this.kind});
  final String kind;
  @override
  State<BusinessReportView> createState() => _BusinessReportViewState();
}

class _BusinessReportViewState extends State<BusinessReportView> {
  DateTime end = DateTime.now().toUtc();
  late DateTime start = end.subtract(const Duration(days: 29));
  String currency = 'EUR';
  int revision = 0;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      WorkspaceCard(
        child: Wrap(
          spacing: 10,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: () async {
                final range = await showDateRangePicker(
                  context: context,
                  firstDate: DateTime(2020),
                  lastDate: DateTime.now(),
                  initialDateRange: DateTimeRange(start: start, end: end),
                );
                if (range != null && context.mounted) {
                  if (range.duration.inDays > 365) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(tr('Choose up to 366 days.'))),
                    );
                    return;
                  }
                  setState(() {
                    start = range.start;
                    end = range.end;
                    revision++;
                  });
                }
              },
              icon: const Icon(Icons.date_range),
              label: Text('${day(start)} | ${day(end)}'),
            ),
            if (widget.kind != 'marketing')
              DropdownButton<String>(
                value: currency,
                items: ['EUR', 'USD', 'GBP', 'PKR']
                    .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                    .toList(),
                onChanged: (v) => setState(() {
                  currency = v!;
                  revision++;
                }),
              ),
          ],
        ),
      ),
      WorkspaceRemote(
        key: ValueKey('${widget.kind}-$revision'),
        load: () => workspaceApiOf(context).workspace(
          'GET',
          '/platform/admin/dashboards/${widget.kind}?from=${day(start)}&to=${day(end)}&currency=$currency',
        ),
        builder: (raw, refresh) {
          final report = object(raw),
              metrics = rows(report, 'metrics'),
              trend = rows(report, 'trend');
          final cur = '${report['currency'] ?? currency}';
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              WorkspaceMetrics({
                for (final m in metrics) '${m['label']}': reportValue(m, cur),
              }),
              WorkspaceCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${report['trendLabel'] ?? 'Daily activity'}',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 20),
                    if (trend.every(
                      (d) => (num.tryParse('${d['value']}') ?? 0) == 0,
                    ))
                      Padding(
                        padding: EdgeInsets.all(24),
                        child: Text(tr('No activity in this period.')),
                      )
                    else
                      SizedBox(
                        height: 150,
                        child: LayoutBuilder(
                          builder: (context, c) {
                            final max = trend.fold<double>(
                              1,
                              (a, d) => math.max(
                                a,
                                (num.tryParse('${d['value']}') ?? 0).toDouble(),
                              ),
                            );
                            return Row(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                for (final d in trend)
                                  Expanded(
                                    child: Tooltip(
                                      message:
                                          '${d['date']}: ${reportValue({'value': d['value'], 'format': report['trendFormat']}, cur)}',
                                      triggerMode: TooltipTriggerMode.tap,
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 1,
                                        ),
                                        child: Container(
                                          height: math.max(
                                            2,
                                            (num.tryParse('${d['value']}') ??
                                                    0) /
                                                max *
                                                150,
                                          ),
                                          decoration: BoxDecoration(
                                            color: workspaceGreen,
                                            borderRadius: BorderRadius.circular(
                                              3,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            );
                          },
                        ),
                      ),
                    const SizedBox(height: 12),
                    Text(
                      '${report['from']} | ${report['to']}',
                      style: const TextStyle(fontSize: 13.5),
                    ),
                  ],
                ),
              ),
              WorkspaceCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${report['breakdownLabel'] ?? 'Breakdown'}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 17,
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (rows(report, 'breakdown').isEmpty)
                      Text(tr('No records in this period.')),
                    for (final b in rows(report, 'breakdown'))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 7),
                        child: Row(
                          children: [
                            Expanded(child: Text('${b['label']}')),
                            Text(
                              reportValue({
                                'value': b['value'],
                                'format': report['trendFormat'],
                              }, cur),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              for (final table in rows(report, 'tables'))
                WorkspaceCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${table['title']}',
                        style: const TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 17,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if ((table['rows'] as List? ?? []).isEmpty)
                        Text(tr('No records in this period.'))
                      else
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: DataTable(
                            columns: [
                              for (final col in table['columns'] as List)
                                DataColumn(label: Text('$col')),
                            ],
                            rows: [
                              for (final row in table['rows'] as List)
                                DataRow(
                                  cells: [
                                    for (final cell in row as List)
                                      DataCell(Text('$cell')),
                                  ],
                                ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              OutlinedButton.icon(
                icon: const Icon(Icons.ios_share),
                label: Text(tr('Export report CSV')),
                onPressed: () async {
                  String cell(dynamic v) => '"${'$v'.replaceAll('"', '""')}"';
                  final csv = <String>[
                    tr('Date,Value'),
                    for (final r in trend)
                      '${cell(r['date'])},${cell(r['value'])}',
                    for (final t in rows(report, 'tables')) ...[
                      '',
                      cell(t['title']),
                      (t['columns'] as List).map(cell).join(','),
                      for (final r in t['rows'] as List)
                        (r as List).map(cell).join(','),
                    ],
                  ].join('\n');
                  await workspaceShareBytes(
                    context,
                    utf8.encode(csv),
                    '${widget.kind}-report.csv',
                    'text/csv',
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(tr('Report export opened.'))),
                    );
                  }
                },
              ),
            ],
          );
        },
      ),
    ],
  );
}

class AdminOverviewView extends StatelessWidget {
  const AdminOverviewView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () =>
        workspaceApiOf(context).workspace('GET', '/platform/admin/overview'),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        children: [
          WorkspaceMetrics({
            for (final key in [
              'accounts',
              'users',
              'organizers',
              'activeSubscriptions',
              'trials',
              'newAccountsLast30Days',
            ])
              pretty(key): '${d[key] ?? 0}',
          }),
          WorkspaceMetrics({
            for (final e in object(d['revenueByCurrency']).entries)
              'Revenue ${e.key}': money(e.value, e.key),
          }),
        ],
      );
    },
  );
}

class DeveloperView extends StatelessWidget {
  const DeveloperView({super.key, required this.section});
  final String section;
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(
      context,
    ).workspace('GET', '/platform/developer/overview'),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (section == 'monitoring') ...[
            WorkspaceMetrics({
              'API': '${object(d['api'])['status'] ?? 'Unknown'}',
              'Database': '${object(d['database'])['status'] ?? 'Unknown'}',
              'Latency': '${object(d['database'])['latencyMs'] ?? '--'} ms',
              'Memory': '${object(d['runtime'])['memoryMb'] ?? '--'} MB',
            }),
            WorkspaceMetrics({
              for (final e in object(d['metrics']).entries)
                pretty(e.key): '${e.value}',
            }),
            WorkspaceRow(
              title: tr('Runtime'),
              subtitle:
                  trArgs('{0} | {1}\nUptime: {2} seconds\nChecked: {3}', [object(d['runtime'])['environment'], object(d['runtime'])['nodeVersion'], object(d['runtime'])['uptimeSeconds'], when(d['checkedAt'])]),
            ),
          ],
          if (section == 'services')
            for (final s in rows(d, 'services'))
              WorkspaceRow(
                title: '${s['name']}',
                subtitle: s['configured'] == true
                    ? tr('Configured')
                    : tr('Not configured'),
                trailing: Icon(
                  s['configured'] == true
                      ? Icons.check_circle_outline
                      : Icons.warning_amber_rounded,
                  color: workspaceGreen,
                ),
              ),
          if (d['monitoringAvailable'] == false)
            WorkspaceEmpty(
              tr('Database monitoring is temporarily unavailable.'),
            ),
          if (section == 'credit-monitoring') ...[
            WorkspaceMetrics({
              for (final e in object(d['credits']).entries)
                pretty(e.key): '${e.value}',
            }),
            for (final org in rows(d, 'organizations'))
              WorkspaceRow(
                title: '${org['name']}',
                subtitle: '${org['status']}',
                trailing: Text('${org['balance']} credits'),
              ),
          ],
          if (section == 'activity') ...[
            for (final a in rows(d, 'activity'))
              WorkspaceRow(
                title: a['success'] == true
                    ? tr('Successful sign-in')
                    : tr('Failed sign-in'),
                subtitle:
                    '${a['role'] ?? 'Unknown role'} | ${when(a['createdAt'])}',
              ),
            if (rows(d, 'activity').isEmpty)
              WorkspaceEmpty(tr('No recent sign-ins.')),
          ],
        ],
      );
    },
  );
}

class AdminDirectoryView extends StatefulWidget {
  const AdminDirectoryView({super.key, required this.kind});
  final String kind;
  @override
  State<AdminDirectoryView> createState() => _AdminDirectoryViewState();
}

class _AdminDirectoryViewState extends State<AdminDirectoryView> {
  String search = '';
  int offset = 0, revision = 0;
  String get resource =>
      widget.kind == 'organizers' ? 'organizations' : widget.kind;
  @override
  Widget build(BuildContext context) => Column(
    children: [
      TextField(
        decoration: InputDecoration(
          labelText: trArgs('Search {0}', [widget.kind]),
          prefixIcon: const Icon(Icons.search),
        ),
        onSubmitted: (v) => setState(() {
          search = v.trim();
          offset = 0;
          revision++;
        }),
      ),
      const SizedBox(height: 12),
      WorkspaceRemote(
        key: ValueKey('$resource-$offset-$revision'),
        load: () => workspaceApiOf(context).workspace(
          'GET',
          '/platform/admin/$resource?${Uri(queryParameters: {'limit': '25', 'offset': '$offset', 'search': search}).query}',
        ),
        builder: (raw, refresh) {
          final data = object(raw), list = rows(raw);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                '${data['total'] ?? list.length} records',
                style: const TextStyle(color: workspaceGreen),
              ),
              const SizedBox(height: 12),
              if (list.isEmpty) WorkspaceEmpty(tr('No matching records.')),
              for (final row in list)
                WorkspaceRow(
                  title:
                      '${row['name'] ?? row['email'] ?? object(row['tenant'])['name'] ?? object(row['user'])['email'] ?? row['provider'] ?? 'Record'}',
                  subtitle: _description(row),
                  trailing:
                      resource == 'accounts' || resource == 'organizations'
                      ? const Icon(Icons.chevron_right)
                      : null,
                  onTap: resource == 'accounts' || resource == 'organizations'
                      ? () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => AdminDetailScreen(
                              resource: resource,
                              id: '${row['id']}',
                              name: '${row['name']}',
                            ),
                          ),
                        )
                      : null,
                ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton(
                    onPressed: offset == 0
                        ? null
                        : () =>
                              setState(() => offset = math.max(0, offset - 25)),
                    child: Text(tr('Previous')),
                  ),
                  Text(trArgs('Page {0}', [offset ~/ 25 + 1])),
                  TextButton(
                    onPressed:
                        offset + list.length >=
                            (num.tryParse('${data['total']}') ?? 0)
                        ? null
                        : () => setState(() => offset += 25),
                    child: Text(tr('Next')),
                  ),
                ],
              ),
            ],
          );
        },
      ),
    ],
  );
  String _description(Json r) {
    if (resource == 'accounts') {
      return trArgs('{0}\n{1} | {2} | {3} memories', [object(r['owner'])['email'] ?? 'No owner', r['status'], object(r['plan'])['key'] ?? 'No package', r['memories'] ?? 0]);
    }
    if (resource == 'organizations') {
      return trArgs('{0}\n{1} | {2} weddings ? {3} members', [r['billingEmail'] ?? object(r['owner'])['email'] ?? '', r['status'], r['weddings'], r['teamSize']]);
    }
    if (resource == 'payments') {
      return '${money(r['amount'], r['currency'] ?? 'EUR')} | ${r['status']}\n${when(r['createdAt'])}';
    }
    return '${r['success'] == true ? 'Success' : 'Failed'} | ${r['role'] ?? object(r['user'])['role'] ?? ''}\n${when(r['createdAt'])}';
  }
}

class AdminDetailScreen extends StatelessWidget {
  const AdminDetailScreen({
    super.key,
    required this.resource,
    required this.id,
    required this.name,
  });
  final String resource, id, name;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(name)),
    body: SingleChildScrollView(
      padding: const EdgeInsets.all(18),
      child: WorkspaceRemote(
        load: () => workspaceApiOf(
          context,
        ).workspace('GET', '/platform/admin/$resource/$id'),
        builder: (raw, refresh) {
          final d = object(raw),
              entity = object(
                d[resource == 'accounts' ? 'tenant' : 'organization'],
              );
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              WorkspaceRow(
                title: '${entity['name'] ?? name}',
                subtitle:
                    '${entity['status'] ?? ''}\n${object(d['owner'])['email'] ?? entity['billingEmail'] ?? ''}',
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton(
                    onPressed: () async {
                      final status = entity['status'] == 'active'
                          ? 'suspended'
                          : 'active';
                      if (await workspaceConfirm(
                            context,
                            tr('Change account status?'),
                            trArgs('Set {0} to {1}?', [name, status]),
                          ) &&
                          context.mounted) {
                        await workspaceAction(context, () async {
                          await workspaceApiOf(context).workspace(
                            'PATCH',
                            '/platform/admin/$resource/$id/status',
                            body: {'status': status},
                          );
                        }, refresh);
                      }
                    },
                    child: Text(
                      entity['status'] == 'active' ? tr('Suspend') : tr('Activate'),
                    ),
                  ),
                  if (resource == 'accounts')
                    FilledButton(
                      onPressed: () => workspaceForm(
                        context,
                        title: tr('Grant package'),
                        fields: [
                          EntryField(
                            'planKey',
                            tr('Package'),
                            options: ['memories', 'website', 'complete'],
                          ),
                          EntryField(
                            'billingCycle',
                            tr('Billing cycle'),
                            value: 'monthly',
                            options: ['monthly', 'yearly'],
                          ),
                        ],
                        save: (v) async {
                          await workspaceApiOf(context).workspace(
                            'POST',
                            '/platform/admin/accounts/$id/grant',
                            body: v,
                          );
                          refresh();
                        },
                      ),
                      child: Text(tr('Grant package')),
                    ),
                  if (resource == 'organizations')
                    OutlinedButton(
                      onPressed: () => workspaceForm(
                        context,
                        title: tr('Commission'),
                        fields: [
                          EntryField(
                            'commissionPercent',
                            tr('Commission (%)'),
                            value: '${object(d['commission'])['percent'] ?? 0}',
                            type: 'number',
                          ),
                        ],
                        save: (v) async {
                          final percent = double.tryParse(
                            v['commissionPercent']!,
                          );
                          if (percent == null || percent < 0 || percent > 100) {
                            throw FormatException(tr('Choose 0 to 100%.'));
                          }
                          await workspaceApiOf(context).workspace(
                            'PATCH',
                            '/platform/admin/organizations/$id/commission',
                            body: {'commissionPercent': percent},
                          );
                          refresh();
                        },
                      ),
                      child: Text(tr('Edit commission')),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              if (resource == 'organizations')
                WorkspaceRemote(
                  load: () => workspaceApiOf(context).workspace(
                    'GET',
                    '/platform/admin/organizations/$id/credits',
                  ),
                  builder: (raw, reload) {
                    final c = object(raw);
                    return Column(
                      children: [
                        WorkspaceMetrics({
                          'Credits': '${c['balance']}',
                          'Used': '${c['creditsUsed']}',
                        }),
                        FilledButton.icon(
                          onPressed: () {
                            final requestId = workspaceRequestId();
                            workspaceForm(
                              context,
                              title: tr('Adjust organizer credits'),
                              fields: [
                                EntryField(
                                  'amount',
                                  tr('Credits (positive or negative)'),
                                  type: 'number',
                                ),
                                EntryField('note', tr('Reason')),
                              ],
                              save: (v) async {
                                final amount = int.tryParse(v['amount']!);
                                if (amount == null || amount == 0) {
                                  throw FormatException(
                                    tr('Enter a nonzero whole number.'),
                                  );
                                }
                                await workspaceApiOf(context).workspace(
                                  'POST',
                                  '/platform/admin/organizations/$id/credits/adjust',
                                  body: {
                                    'amount': amount,
                                    'note': v['note'],
                                    'expectedBalance': c['balance'],
                                    'requestId': requestId,
                                  },
                                );
                                reload();
                              },
                            );
                          },
                          icon: const Icon(Icons.edit_outlined),
                          label: Text(tr('Adjust credits')),
                        ),
                        const SizedBox(height: 14),
                        for (final h in rows(c, 'history'))
                          WorkspaceRow(
                            title:
                                '${h['amount']} | ${pretty('${h['reason']}')}',
                            subtitle:
                                '${h['note'] ?? ''}\n${when(h['createdAt'])}',
                          ),
                      ],
                    );
                  },
                ),
              for (final key in [
                'weddings',
                'team',
                'payments',
                'subscriptions',
                'logins',
              ])
                if (rows(d, key).isNotEmpty) ...[
                  Text(
                    pretty(key),
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 10),
                  for (final r in rows(d, key))
                    WorkspaceRow(
                      title:
                          '${r['name'] ?? r['fullName'] ?? r['planKey'] ?? r['email'] ?? r['status'] ?? 'Sign-in'}',
                      subtitle:
                          '${r['status'] ?? ''} ${r['amount'] != null ? money(r['amount'], r['currency'] ?? 'EUR') : ''}\n${r['email'] ?? when(r['createdAt'])}',
                    ),
                ],
            ],
          );
        },
      ),
    ),
  );
}

class AnnouncementView extends StatelessWidget {
  const AnnouncementView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () => workspaceApiOf(
      context,
    ).workspace('GET', '/platform/notifications/admin/batches'),
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.icon(
            onPressed: () => workspaceForm(
              context,
              title: tr('Send announcement'),
              fields: [
                EntryField('title', tr('Title')),
                EntryField('body', tr('Message'), type: 'multiline'),
                EntryField(
                  'audience',
                  tr('Audience'),
                  value: 'all',
                  options: ['all', 'couples', 'organizers', 'email', 'wedding'],
                ),
                EntryField('target', tr('Email or wedding ID'), required: false),
              ],
              save: (v) async {
                if (['email', 'wedding'].contains(v['audience']) &&
                    v['target']!.isEmpty) {
                  throw FormatException(
                    tr('Enter the target email or wedding ID.'),
                  );
                }
                if (!await workspaceConfirm(
                  context,
                  tr('Send announcement?'),
                  tr('This message will be sent to the selected audience.'),
                )) {
                  return;
                }
                if (!context.mounted) return;
                await workspaceApiOf(context).workspace(
                  'POST',
                  '/platform/notifications/admin/send',
                  body: {...v, if (v['target']!.isEmpty) 'target': null},
                );
                refresh();
              },
            ),
            icon: const Icon(Icons.send_outlined),
            label: Text(tr('New announcement')),
          ),
          const SizedBox(height: 16),
          if (d['pushConfigured'] == false)
            WorkspaceRow(
              title: tr('Push delivery is not configured'),
              subtitle: tr('Announcements remain available in the app inbox.'),
            ),
          for (final b in rows(d, 'batches'))
            WorkspaceRow(
              title: '${b['title']}',
              subtitle:
                  '${b['body']}\n${b['audience']} | ${when(b['createdAt'])}',
            ),
          if (rows(d, 'batches').isEmpty)
            WorkspaceEmpty(tr('No announcements yet.')),
        ],
      );
    },
  );
}

class PackageManagementView extends StatelessWidget {
  const PackageManagementView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () async {
      final api = workspaceApiOf(context);
      final result = await Future.wait([
        api.workspace('GET', '/plans/all'),
        api.workspace('GET', '/organizer-packages/all'),
      ]);
      return {'couple': result[0], 'organizer': result[1]};
    },
    builder: (raw, refresh) {
      final d = object(raw);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final kind in ['couple', 'organizer']) ...[
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(
                kind == 'couple'
                    ? tr('Couple packages')
                    : tr('Organizer credit packages'),
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            for (final p in rows(d[kind]))
              WorkspaceRow(
                title: '${p['name']}',
                subtitle: kind == 'couple'
                    ? trArgs('{0} monthly ? {1} yearly', [money(p['priceMonthly'], p['currency'] ?? 'EUR'), money(p['priceYearly'], p['currency'] ?? 'EUR')])
                    : trArgs('{0} credits ? {1}', [p['credits'], p['price'] == null ? 'Not priced' : money(p['price'], p['currency'] ?? 'EUR')]),
                trailing: IconButton(
                  tooltip: tr('Edit package'),
                  icon: const Icon(Icons.edit_outlined),
                  onPressed: () => workspaceForm(
                    context,
                    title: trArgs('Edit {0}', [p['name']]),
                    fields: [
                      EntryField('name', tr('Name'), value: '${p['name']}'),
                      EntryField(
                        'active',
                        tr('Availability'),
                        value: p['active'] == true ? 'active' : 'inactive',
                        options: const ['active', 'inactive'],
                      ),
                      if (kind == 'couple') ...[
                        EntryField(
                          'priceMonthly',
                          trArgs('Monthly price ({0})', [p['currency']]),
                          value:
                              ((num.tryParse('${p['priceMonthly']}') ?? 0) /
                                      100)
                                  .toStringAsFixed(2),
                          type: 'money',
                        ),
                        EntryField(
                          'priceYearly',
                          trArgs('Yearly price ({0})', [p['currency']]),
                          value:
                              ((num.tryParse('${p['priceYearly']}') ?? 0) / 100)
                                  .toStringAsFixed(2),
                          type: 'money',
                        ),
                      ] else ...[
                        EntryField(
                          'price',
                          trArgs('Price ({0})', [p['currency']]),
                          value: p['price'] == null
                              ? ''
                              : ((num.tryParse('${p['price']}') ?? 0) / 100)
                                    .toStringAsFixed(2),
                          type: 'money',
                        ),
                        EntryField(
                          'credits',
                          tr('Credits'),
                          value: '${p['credits']}',
                          type: 'number',
                        ),
                      ],
                    ],
                    save: (v) async {
                      final body = <String, dynamic>{
                        'name': v['name'],
                        'active': v['active'] == 'active',
                      };
                      if (kind == 'couple') {
                        body['priceMonthly'] = euroCents(v['priceMonthly']!);
                        body['priceYearly'] = euroCents(v['priceYearly']!);
                      } else {
                        final credits = int.tryParse(v['credits']!);
                        if (credits == null || credits < 1) {
                          throw FormatException(
                            tr('Enter a positive whole credit count.'),
                          );
                        }
                        body['price'] = euroCents(v['price']!);
                        body['credits'] = credits;
                      }
                      await workspaceApiOf(context).workspace(
                        'PATCH',
                        '/${kind == 'couple' ? 'plans' : 'organizer-packages'}/${p['id']}',
                        body: body,
                      );
                      refresh();
                    },
                  ),
                ),
              ),
          ],
          const SizedBox(height: 16),
          const AdminPolicyPanel(),
        ],
      );
    },
  );
}

class MarketingImagesView extends StatelessWidget {
  const MarketingImagesView({super.key});
  @override
  Widget build(BuildContext context) => WorkspaceRemote(
    load: () =>
        workspaceApiOf(context).workspace('GET', '/platform/marketing/slots'),
    builder: (raw, refresh) => Column(
      children: [
        for (final slot in rows(raw))
          WorkspaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '${slot['label'] ?? slot['key']}',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                if (slot['url'] != null)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: Image.network(
                      '${Uri.parse(AppConfig.apiBaseUrl).origin}${slot['url']}',
                      height: 150,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          Text(tr('Preview unavailable')),
                    ),
                  ),
                Wrap(
                  spacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => workspaceAction(context, () async {
                        final file = await ImagePicker().pickImage(
                          source: ImageSource.gallery,
                          maxWidth: 2000,
                          imageQuality: 88,
                        );
                        if (file != null && context.mounted) {
                          await workspaceApiOf(context).uploadWorkspaceImage(
                            '/platform/marketing/images/${slot['key']}',
                            await file.readAsBytes(),
                            file.name,
                          );
                        }
                      }, refresh),
                      icon: const Icon(Icons.add_photo_alternate_outlined),
                      label: Text(tr('Replace image')),
                    ),
                    if (slot['url'] != null)
                      TextButton(
                        onPressed: () async {
                          if (await workspaceConfirm(
                                context,
                                tr('Reset image?'),
                                tr('Restore the default website image.'),
                              ) &&
                              context.mounted) {
                            await workspaceAction(context, () async {
                              await workspaceApiOf(context).workspace(
                                'DELETE',
                                '/platform/marketing/images/${slot['key']}',
                              );
                            }, refresh);
                          }
                        },
                        child: Text(tr('Reset')),
                      ),
                  ],
                ),
              ],
            ),
          ),
      ],
    ),
  );
}
