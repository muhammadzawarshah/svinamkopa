'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '@/components/LanguageProvider';
import { assignmentDayKey, assignmentLevel, assignmentYearDays, groupTaskAssignments, type TaskAssignment } from '@/lib/task-assignment-calendar';
import styles from './TaskAssignmentCalendar.module.css';

type ActiveDay = { key: string; date: Date; left: number; top: number; maxHeight: number };
export function TaskAssignmentCalendar({ tasks, now }: { tasks: TaskAssignment[]; now: number }) {
  const { lang } = useLang();
  const lv = lang === 'lv';
  const locale = lv ? 'lv-LV' : 'en-GB';
  const today = new Date(now);
  const currentYear = today.getFullYear();
  const todayKey = assignmentDayKey(today);
  const [year, setYear] = useState(currentYear);
  const [active, setActive] = useState<ActiveDay | null>(null);
  const [pinned, setPinned] = useState(false);
  const [focusDay, setFocusDay] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();
  const byDay = useMemo(() => groupTaskAssignments(tasks), [tasks]);
  const days = useMemo(() => assignmentYearDays(year), [year]);
  const weeks = days.length / 7;
  const years = [...new Set([currentYear, ...[...byDay.keys()].map(key => Number(key.slice(0, 4)))])].sort((a, b) => b - a);
  const focusKey = focusDay.startsWith(`${year}-`) ? focusDay : year === currentYear ? todayKey : `${year}-01-01`;
  const dateLabel = (date: Date) => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const dateTime = (value: string) => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const countLabel = (n: number) => lv ? `${n} uzdevumi` : `${n} task${n === 1 ? '' : 's'}`;
  function cancelClose() { if (closeTimer.current) clearTimeout(closeTimer.current); }
  function close() { cancelClose(); setActive(null); setPinned(false); }
  function scheduleClose() { if (!pinned) { cancelClose(); closeTimer.current = setTimeout(() => setActive(null), 140); } }
  function show(date: Date, element: HTMLElement) {
    cancelClose();
    const rect = element.getBoundingClientRect();
    const width = Math.min(370, window.innerWidth - 24);
    const below = window.innerHeight - rect.bottom - 20;
    const above = rect.top - 20;
    const onTop = below < 230 && above > below;
    const height = Math.min(320, onTop ? above : below);
    setActive({ key: assignmentDayKey(date), date,
      left: Math.max(12, Math.min(rect.left - width / 2 + rect.width / 2, window.innerWidth - width - 12)),
      top: onTop ? rect.top - height - 10 : rect.bottom + 10, maxHeight: Math.max(100, height) });
  }
  useEffect(() => {
    if (!active) return;
    const dismiss = (event: PointerEvent) => {
      if (!popup.current?.contains(event.target as Node) && !(event.target as Element).closest?.('[data-assignment-day]')) { setActive(null); setPinned(false); }
    };
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { setActive(null); setPinned(false); } };
    const scroll = (event: Event) => { if (!(event.target instanceof Node) || !popup.current?.contains(event.target)) { setActive(null); setPinned(false); } };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', scroll);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); window.removeEventListener('resize', scroll); window.removeEventListener('scroll', scroll, true); };
  }, [active]);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    const offset: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -((date.getDay() + 6) % 7), End: 6 - ((date.getDay() + 6) % 7) };
    if (!(event.key in offset)) return;
    event.preventDefault();
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset[event.key]);
    if (next.getFullYear() !== year || assignmentDayKey(next) > todayKey) return;
    setPinned(false);
    const button = root.current?.querySelector<HTMLButtonElement>(`[data-assignment-day="${assignmentDayKey(next)}"]`);
    button?.focus();
    if (button) show(next, button);
  }
  const selectedTasks = active ? byDay.get(active.key) ?? [] : [];
  return <section className={styles.calendar} aria-label={lv ? 'Uzdevumu pie\u0161\u0137ir\u0161anas kalend\u0101rs' : 'Task assignment calendar'} data-no-translate="true">
    <header className={styles.heading}><h4>{lv ? 'Pie\u0161\u0137irtie uzdevumi' : 'Task assignments'}</h4>
      <select aria-label={lv ? 'Gads' : 'Calendar year'} value={year} onChange={event => { setYear(Number(event.target.value)); close(); }}>
        {years.map(value => <option key={value} value={value}>{value}</option>)}
      </select>
    </header>
    <div className={styles.scroll} onMouseLeave={scheduleClose}>
      <div className={styles.chart} style={{ '--weeks': weeks } as React.CSSProperties}>
        <div className={styles.months} aria-hidden="true">{Array.from({ length: weeks }, (_, week) => {
          const first = days.slice(week * 7, week * 7 + 7).find(date => date?.getDate() === 1);
          return first ? <span key={week} style={{ gridColumn: week + 1 }}>{first.toLocaleDateString(locale, { month: 'short' })}</span> : null;
        })}</div>

        <div ref={root} className={styles.grid} aria-label={lv ? 'Pie\u0161\u0137ir\u0161anas datumi' : 'Assignment dates'}>
          {days.map((date, index) => {
            if (!date) return <span key={`blank-${index}`} className={styles.blank} />;
            const key = assignmentDayKey(date), count = byDay.get(key)?.length ?? 0;
            const future = key > todayKey;
            return <button type="button" key={key} className={styles.day} data-assignment-day={key} data-level={assignmentLevel(count)}
              disabled={future} tabIndex={key === focusKey ? 0 : -1} aria-label={`${dateLabel(date)}: ${countLabel(count)}`}
              aria-describedby={active?.key === key ? tooltipId : undefined} aria-pressed={pinned && active?.key === key}
              onMouseEnter={event => { if (!pinned) show(date, event.currentTarget); }}
              onFocus={event => { setFocusDay(key); if (!pinned) show(date, event.currentTarget); }}
              onBlur={scheduleClose} onKeyDown={event => navigate(event, date)}
              onClick={event => { if (pinned && active?.key === key) close(); else { setPinned(true); show(date, event.currentTarget); } }}><span aria-hidden="true">{date.getDate()}</span></button>;
          })}
        </div>
      </div>
    </div>
    <div className={styles.caption}><span>{lv ? 'P\u0113c pie\u0161\u0137ir\u0161anas datuma' : 'By assignment date'}</span><span className={styles.legend}>{lv ? 'Maz\u0101k' : 'Less'}{[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} />)}{lv ? 'Vair\u0101k' : 'More'}</span></div>
    {active && createPortal(<div ref={popup} id={tooltipId} role="tooltip" className={styles.popup} data-no-translate="true"
      style={{ left: active.left, top: active.top, maxHeight: active.maxHeight }} onMouseEnter={cancelClose} onMouseLeave={scheduleClose}>
      <header><strong>{dateLabel(active.date)}</strong><span>{countLabel(selectedTasks.length)}</span></header>
      {!selectedTasks.length ? <p>{lv ? '\u0160aj\u0101 dien\u0101 uzdevumi nav pie\u0161\u0137irti.' : 'No tasks assigned on this date.'}</p> : <ul>{selectedTasks.map(task => <li key={task.id}>
        <strong>{task.title}</strong>{task.weddingName && <span>{task.weddingName}</span>}
        <small>{lv ? 'Pie\u0161\u0137irts' : 'Assigned'}: {dateTime(task.createdAt)}</small>
        {task.dueAt && <small>{lv ? 'Termi\u0146\u0161' : 'Due'}: {dateTime(task.dueAt)}</small>}
        <small className={task.completedAt ? styles.done : ''}>{task.completedAt ? (lv ? 'Pabeigts' : 'Completed') : (lv ? 'Gaida izpildi' : 'Pending')}</small>
      </li>)}</ul>}
    </div>, document.body)}
  </section>;
}
