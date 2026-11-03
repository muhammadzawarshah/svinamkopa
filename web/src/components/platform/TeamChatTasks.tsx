'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, Check, CheckCircle2, Clock, ListTodo, Plus, Send, X } from 'lucide-react';
import { platformApi, type TeamTask, type TaskWedding } from '@/lib/platform-api';


const NOTIFICATIONS_CHANGED = 'organizer-notifications-changed';

export function TeamChatTasks({
  peerId,
  groupId,
  groupName,
  owner,
  onTaskActivity,
}: {
  peerId?: string;
  groupId?: string;
  groupName?: string;
  owner: boolean;
  onTaskActivity?: () => void;
}) {
  const isGroup = Boolean(groupId);
  const targetId = groupId ?? peerId ?? '';
  const [tasks, setTasks] = useState<TeamTask[]>([]);
  const [weddings, setWeddings] = useState<TaskWedding[]>([]);
  const [tenantId, setTenantId] = useState('');
  const [weddingsLoading, setWeddingsLoading] = useState(owner);
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [clock, setClock] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const alive = useRef(true);
  const locked = useRef(false);
  const version = useRef(0);
  const retry = useRef<{ title: string; tenantId: string; dueAt: string; id: string } | null>(null);

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    platformApi.taskWeddings(controller.signal)
      .then(rows => { if (!controller.signal.aborted) setWeddings(rows); })
      .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load weddings'); })
      .finally(() => { if (!controller.signal.aborted) setWeddingsLoading(false); });
    return () => controller.abort();
  }, [owner]);

  useEffect(() => {
    if (!targetId) return;
    alive.current = true;
    const controller = new AbortController();
    let fetching = false;
    const poll = async () => {
      if (fetching || document.visibilityState === 'hidden') return;
      fetching = true;
      const snapshot = version.current;
      try {
        const rows = isGroup
          ? await platformApi.chatGroupTasks(targetId, controller.signal)
          : await platformApi.chatTasks(targetId, controller.signal);
        if (!controller.signal.aborted && snapshot === version.current) {
          setTasks(rows);
          setClock(Date.now());
          setLoading(false);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Could not load tasks');
          setLoading(false);
        }
      } finally {
        fetching = false;
      }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      alive.current = false;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [targetId, isGroup]);

  useEffect(() => {
    if (!formOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !locked.current) setFormOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [formOpen]);

  function openForm() {
    setError('');
    setFormOpen(true);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!text || !tenantId || !deadline || locked.current || !targetId) return;
    const date = new Date(deadline);
    if (!Number.isFinite(date.getTime())) { setError('Choose a valid deadline.'); return; }
    const dueAt = date.toISOString();
    const sameAttempt = retry.current?.title === text && retry.current.tenantId === tenantId && retry.current.dueAt === dueAt;
    if (!sameAttempt && date.getTime() <= Date.now()) { setError('Choose a deadline in the future.'); return; }
    locked.current = true; setBusy(true); setError(''); version.current++;
    const attempt = sameAttempt && retry.current ? retry.current : { title: text, tenantId, dueAt, id: crypto.randomUUID() };
    retry.current = attempt;
    try {
      const task = isGroup
        ? await platformApi.createChatGroupTask(targetId, attempt.title, attempt.id, attempt.tenantId, attempt.dueAt)
        : await platformApi.createChatTask(targetId, attempt.title, attempt.id, attempt.tenantId, attempt.dueAt);
      if (alive.current) {
        version.current++;
        setTasks(previous => [task, ...previous.filter(row => row.id !== task.id)]);
        setTitle('');
        setDeadline('');
        retry.current = null;
        setFormOpen(false);
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        onTaskActivity?.();
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not assign task');
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function complete(task: TeamTask) {
    if (locked.current || task.completedAt || !targetId) return;
    locked.current = true; setBusy(true); setError(''); version.current++;
    try {
      const updated = isGroup
        ? await platformApi.completeChatGroupTask(targetId, task.id)
        : await platformApi.completeChatTask(targetId, task.id);
      if (alive.current) {
        version.current++;
        setTasks(previous => previous.map(row => row.id === updated.id ? updated : row));
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        onTaskActivity?.();
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not complete task');
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const completed = tasks.filter(task => task.completedAt).length;

  return (
    <section className="tc-tasks" aria-label={isGroup ? 'Group tasks' : 'Assigned tasks'}>
      {/* Top Header Bar */}
      <div className="tc-tasks-header-bar">
        <div className="tc-tasks-header-title">
          <ListTodo size={20} className="tc-tasks-header-icon" />
          <h3>{isGroup ? `Group tasks${groupName ? ` · ${groupName}` : ''}` : 'Assigned tasks'}</h3>
        </div>
        <div className="tc-tasks-header-actions">
          <span className="tc-tasks-completed-pill">
            {completed} of {tasks.length} completed
          </span>
          {owner && (
            <button type="button" className="tc-task-new-btn" onClick={openForm}>
              <Plus size={15} strokeWidth={2.4} />
              Assign task
            </button>
          )}
        </div>
      </div>

      {/* Task creation modal (organiser / owner) */}
      {owner && formOpen && (
        <div
          className="tc-modal-backdrop"
          onMouseDown={event => { if (event.target === event.currentTarget && !busy) setFormOpen(false); }}
        >
          <form className="tc-modal tc-task-modal" role="dialog" aria-modal="true" aria-labelledby="tc-task-modal-title" onSubmit={create}>
            <div className="tc-modal-head">
              <div>
                <h3 id="tc-task-modal-title">{isGroup ? 'Assign group task' : 'Assign task'}</h3>
                <p>{isGroup ? 'All group members will be notified automatically' : 'Member will be notified automatically'}</p>
              </div>
              <button type="button" className="tc-modal-close" onClick={() => setFormOpen(false)} disabled={busy} aria-label="Close"><X size={18} /></button>
            </div>

            <div className="tc-task-field-wrap">
              <label className="tc-task-sublabel" htmlFor="tc-task-title-input">
                <ListTodo size={13} /> Task
              </label>
              <textarea
                id="tc-task-title-input"
                className="tc-task-textarea"
                placeholder={isGroup ? 'What needs to be done by this group? (e.g. Review venue seating plan)' : 'What needs to be done? (e.g. Call photographer)'}
                maxLength={500}
                rows={3}
                value={title}
                onChange={event => setTitle(event.target.value)}
                disabled={busy}
                required
                autoFocus
              />
            </div>

            <div className="tc-task-meta-grid">
              <div className="tc-task-field-wrap">
                <label className="tc-task-sublabel" htmlFor="tc-task-wedding-select">
                  <CalendarDays size={13} /> Wedding
                </label>
                <select
                  id="tc-task-wedding-select"
                  className="tc-task-select"
                  required
                  value={tenantId}
                  onChange={event => setTenantId(event.target.value)}
                  disabled={busy || weddingsLoading}
                >
                  <option value="">{weddingsLoading ? 'Loading weddings…' : 'Select a wedding'}</option>
                  {weddings.map(wedding => (
                    <option key={wedding.id} value={wedding.id}>
                      {wedding.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tc-task-field-wrap">
                <label className="tc-task-sublabel" htmlFor="tc-task-deadline-input">
                  <Clock size={13} /> Deadline
                </label>
                <input
                  id="tc-task-deadline-input"
                  className="tc-task-datetime"
                  type="datetime-local"
                  required
                  value={deadline}
                  onChange={event => setDeadline(event.target.value)}
                  disabled={busy}
                />
              </div>
            </div>

            {error && <p className="pf-error" role="alert">{error}</p>}

            <div className="tc-modal-actions">
              <div className="tc-modal-actions-right">
                <button type="button" className="tc-modal-btn tc-modal-btn-secondary" disabled={busy} onClick={() => setFormOpen(false)}>Cancel</button>
                <button
                  type="submit"
                  className="tc-modal-btn tc-modal-btn-primary"
                  disabled={busy || !title.trim() || !tenantId || !deadline || weddingsLoading}
                >
                  <Send size={14} />
                  {busy ? 'Assigning…' : isGroup ? 'Assign group task' : 'Assign task'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {error && !formOpen && <p className="pf-error" role="alert">{error}</p>}

      {/* Task List Section */}
      <div className="tc-task-list-container">
        {loading ? (
          <p className="tc-task-empty" role="status">Loading tasks…</p>
        ) : !tasks.length ? (
          <div className="tc-task-empty-card">
            <CheckCircle2 size={32} strokeWidth={1.5} className="tc-task-empty-icon" />
            <p className="tc-task-empty-title">
              {isGroup ? 'No group tasks assigned yet' : 'No tasks assigned yet'}
            </p>
            <p className="tc-task-empty-sub">
              {owner ? 'Use Assign task to add one with a wedding and a deadline.' : 'Tasks assigned to you will appear here.'}
            </p>
          </div>
        ) : (
          <ul className="tc-task-list">
            {tasks.map(task => (
              <li
                key={task.id}
                className={`tc-task-item ${
                  task.completedAt
                    ? 'is-complete'
                    : task.dueAt && new Date(task.dueAt).getTime() <= clock
                      ? 'is-overdue'
                      : ''
                }`}
              >
                <label className="tc-task-checkbox-wrap">
                  <input
                    type="checkbox"
                    className="tc-task-checkbox"
                    aria-label={`Complete task: ${task.title}`}
                    checked={!!task.completedAt}
                    disabled={(!isGroup && owner) || busy || !!task.completedAt}
                    onChange={() => void complete(task)}
                  />
                  <span className="tc-task-custom-check" aria-hidden="true">
                    {task.completedAt && <Check size={13} strokeWidth={3} />}
                  </span>
                </label>
                <div className="tc-task-item-content">
                  <div className="tc-task-item-top">
                    {task.weddingName && (
                      <span className="tc-task-wedding-pill">
                        <CalendarDays size={11} /> {task.weddingName}
                      </span>
                    )}
                    {task.dueAt && (
                      <time className="tc-task-due" dateTime={task.dueAt}>
                        <Clock size={11} />
                        Due {new Date(task.dueAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                        {!task.completedAt && new Date(task.dueAt).getTime() <= clock && (
                          <strong className="tc-task-overdue-tag">Overdue</strong>
                        )}
                      </time>
                    )}
                  </div>
                  <p className="tc-task-item-title">{task.title}</p>
                  <small className="tc-task-item-meta">
                    {task.completedAt
                      ? `Completed${task.completedByName ? ` by ${task.completedByName}` : ''} · ${new Date(task.completedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`
                      : 'Pending completion'}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
