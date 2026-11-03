import type { TeamTask } from './platform-api';

export type TaskAssignment = Pick<TeamTask, 'id' | 'title' | 'createdAt' | 'dueAt' | 'completedAt' | 'weddingName'>;

// Assignment days follow the viewer's local calendar, just like the displayed task dates.
export function assignmentDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function groupTaskAssignments(tasks: TaskAssignment[]): Map<string, TaskAssignment[]> {
  const days = new Map<string, TaskAssignment[]>();
  const seen = new Set<string>();
  for (const task of tasks) {
    const date = new Date(task.createdAt);
    if (!Number.isFinite(date.getTime()) || seen.has(task.id)) continue;
    seen.add(task.id);
    const key = assignmentDayKey(date);
    days.set(key, [...(days.get(key) ?? []), task]);
  }
  for (const tasks of days.values()) tasks.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
  return days;
}
export function assignmentYearDays(year: number): Array<Date | null> {
  const start = new Date(year, 0, 1);
  const offset = (start.getDay() + 6) % 7; // Monday first.
  const count = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) =>
    index < offset || index >= offset + count ? null : new Date(year, 0, index - offset + 1));
}
export function assignmentLevel(count: number): number {
  return count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
}

/** Monday-first six-row month; null padding never represents an assignment date. */
export function assignmentMonthDays(year: number, month: number): Array<Date | null> {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: 42 }, (_, i) => i < offset || i >= offset + count ? null : new Date(year, month, i - offset + 1));
}
export type CalendarEntry = { id: string; title: string; at: string; type: string; wedding: string; allDay?: boolean };
export function groupCalendarEntries(entries: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const grouped = new Map<string, CalendarEntry[]>();
  const seen = new Set<string>();
  for (const entry of entries) {
    const date = new Date(entry.at);
    if (!Number.isFinite(date.getTime()) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const key = assignmentDayKey(date);
    grouped.set(key, [...(grouped.get(key) ?? []), entry]);
  }
  for (const rows of grouped.values()) rows.sort((a,b) => Date.parse(a.at)-Date.parse(b.at) || a.id.localeCompare(b.id));
  return grouped;
}
