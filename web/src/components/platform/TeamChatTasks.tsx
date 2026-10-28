'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, Check, CheckCircle2, Clock, ListTodo, Plus, Send } from 'lucide-react';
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
        <span className="tc-tasks-completed-pill">
          {completed} of {tasks.length} completed
        </span>
      </div>

      {/* Task Creation Form Card (For Organizer / Owner) */}
      {owner && (
        <form className="tc-task-create-card" onSubmit={create}>
          <div className="tc-task-card-head">
            <span className="tc-task-card-head-badge">
              <Plus size={14} strokeWidth={2.5} />
            </span>
            <strong>{isGroup ? 'Assign task to this group' : 'Assign task to member'}</strong>
          </div>

          <div className="tc-task-card-fields">
            {/* Task Description */}
            <div className="tc-task-field-wrap">
              <textarea
                className="tc-task-textarea"
                aria-label="Task description"
                placeholder={isGroup ? 'What needs to be done by this group? (e.g. Review venue seating plan)' : 'What needs to be done? (e.g. Call photographer)'}
                maxLength={500}
                rows={2}
                value={title}
                onChange={event => setTitle(event.target.value)}
                disabled={busy}
                required
              />
            </div>

            {/* Wedding & Deadline Selectors Row */}
            <div className="tc-task-meta-grid">
              <div className="tc-task-field-wrap">
                <label className="tc-task-sublabel" htmlFor="tc-task-wedding-select">
                  <CalendarDays size={13} /> Wedding
                </label>
                <select
                  id="tc-task-wedding-select"
                  className="tc-task-select"
                  aria-label="Task wedding"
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
                  aria-label="Task deadline"
                  required
                  value={deadline}
                  onChange={event => setDeadline(event.target.value)}
                  disabled={busy}
                />
              </div>
            </div>

            {/* Action Bar */}
            <div className="tc-task-action-bar">
              <span className="tc-task-action-note">
                {isGroup ? 'All group members will be notified automatically' : 'Member will be notified automatically'}
              </span>
              <button
                type="submit"
                className="tc-task-submit-button"
                disabled={busy || !title.trim() || !tenantId || !deadline || weddingsLoading}
              >
                <Send size={13} />
                <span>{busy ? 'Assigning…' : isGroup ? 'Assign group task' : 'Assign task'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {error && <p className="pf-error" role="alert">{error}</p>}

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
              {owner ? 'Use the form above to assign a task with wedding details and deadline.' : 'Tasks assigned to you will appear here.'}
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
