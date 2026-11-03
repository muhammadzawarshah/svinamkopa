export type DashboardKind = 'sales' | 'marketing' | 'finance';
export type BusinessReport = {
  kind: DashboardKind; generatedAt: string; from: string; to: string; currency: string; currencies: string[];
  metrics: Array<{ label: string; value: number; format: 'number' | 'money' | 'percent'; hint: string }>;
  trend: Array<{ date: string; value: number }>; trendLabel: string; trendFormat: 'number' | 'money';
  breakdown: Array<{ label: string; value: number }>; breakdownLabel: string;
  tables: Array<{ title: string; columns: string[]; rows: Array<Array<string | number>> }>; notes: string[];
};
/** Neutralise spreadsheet formula prefixes, including whitespace-prefixed cells. */
export function reportCsv(report: BusinessReport): string {
  const cell = (value: string | number) => {
    const raw = String(value), safe = /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows: Array<Array<string | number>> = [
    [report.kind + ' dashboard', report.from, report.to, report.currency, 'UTC'], ['Refreshed', report.generatedAt],
    [], ['Metric', 'Value', 'Unit', 'Definition'],
    ...report.metrics.map(m => [m.label, m.format === 'money' ? m.value / 100 : m.value, m.format === 'money' ? report.currency : m.format, m.hint]),
    [], [report.trendLabel, report.trendFormat === 'money' ? report.currency : 'Count'],
    ...report.trend.map(d => [d.date, report.trendFormat === 'money' ? d.value / 100 : d.value]),
    [], [report.breakdownLabel, report.trendFormat === 'money' ? report.currency : 'Count'],
    ...report.breakdown.map(d => [d.label, report.trendFormat === 'money' ? d.value / 100 : d.value]),
  ];
  for (const table of report.tables) rows.push([], [table.title], table.columns, ...table.rows);
  rows.push([], ['Report definitions'], ...report.notes.map(note => [note]));
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
