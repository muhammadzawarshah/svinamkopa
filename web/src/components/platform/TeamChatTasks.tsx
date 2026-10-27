'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { platformApi, type TeamTask, type TaskWedding } from '@/lib/platform-api';

export function TeamChatTasks({ peerId, owner }: { peerId: string; owner: boolean }) {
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
    platformApi.taskWeddings(controller.signal).then(rows => { if (!controller.signal.aborted) setWeddings(rows); })
      .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load weddings'); })
      .finally(() => { if (!controller.signal.aborted) setWeddingsLoading(false); });
    return () => controller.abort();
  }, [owner]);
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    let fetching = false;
    const poll = async () => {
      if (fetching || document.visibilityState === 'hidden') return;
      fetching = true;
      const snapshot = version.current;
      try {
        const rows = await platformApi.chatTasks(peerId, controller.signal);
        if (!controller.signal.aborted && snapshot === version.current) { setTasks(rows); setClock(Date.now()); setLoading(false); }
      } catch (e) { if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Could not load tasks'); setLoading(false); } }
      finally { fetching = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => { alive.current = false; controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [peerId]);
  async function create(event: FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!text || !tenantId || !deadline || locked.current) return;
    const date = new Date(deadline);
    if (!Number.isFinite(date.getTime())) { setError('Choose a valid deadline.'); return; }
    const dueAt = date.toISOString();
    const sameAttempt = retry.current?.title === text && retry.current.tenantId === tenantId && retry.current.dueAt === dueAt;
    if (!sameAttempt && date.getTime() <= Date.now()) { setError('Choose a deadline in the future.'); return; }
    locked.current = true; setBusy(true); setError(''); version.current++;
    const attempt = sameAttempt && retry.current ? retry.current : { title: text, tenantId, dueAt, id: crypto.randomUUID() };
    retry.current = attempt;
    try {
      const task = await platformApi.createChatTask(peerId, attempt.title, attempt.id, attempt.tenantId, attempt.dueAt);
      if (alive.current) { version.current++; setTasks(previous => [task, ...previous.filter(row => row.id !== task.id)]); setTitle(''); setDeadline(''); retry.current = null; }
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Could not assign task'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  async function complete(task: TeamTask) {
    if (locked.current || task.completedAt) return;
    locked.current = true; setBusy(true); setError(''); version.current++;
    try {
      const updated = await platformApi.completeChatTask(peerId, task.id);
      if (alive.current) { version.current++; setTasks(previous => previous.map(row => row.id === updated.id ? updated : row)); }
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Could not complete task'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  const completed = tasks.filter(task => task.completedAt).length;
  return <section className="tc-tasks" aria-label="Assigned tasks">
    <div className="tc-tasks-heading"><h3>Assigned tasks</h3><span>{completed}/{tasks.length} completed</span></div>
    <p className="tc-task-note">{owner ? 'Assign tasks to this team member. They can tick each one when finished.' : 'Tick a task when you have finished it.'} Tasks stay on record and cannot be deleted.</p>
    {owner && <form className="tc-task-form" onSubmit={create}><label className="tc-task-wedding">Wedding<select aria-label="Task wedding" required value={tenantId} onChange={event => setTenantId(event.target.value)} disabled={busy || weddingsLoading}><option value="">{weddingsLoading ? 'Loading weddings...' : 'Select a wedding'}</option>{weddings.map(wedding => <option key={wedding.id} value={wedding.id}>{wedding.name}</option>)}</select></label><label className="tc-task-deadline">Deadline<input type="datetime-local" aria-label="Task deadline" required value={deadline} onChange={event => setDeadline(event.target.value)} disabled={busy} /><span>Choose a date and time in your local time zone.</span></label>{!weddingsLoading && !weddings.length && <p className="tc-task-note">Create a wedding before assigning tasks.</p>}<textarea aria-label="New task" placeholder="What needs to be done?" maxLength={500} rows={2} value={title} onChange={event => setTitle(event.target.value)} disabled={busy} /><button type="submit" className="pf-btn pf-btn-primary" disabled={busy || !title.trim() || !tenantId || !deadline || weddingsLoading}>Assign task</button></form>}
    {error && <p className="pf-error" role="alert">{error}</p>}
    {loading ? <p role="status">Loading tasks...</p> : !tasks.length ? <p className="tc-task-note">No tasks assigned yet.</p> : <ul className="tc-task-list">{tasks.map(task => <li key={task.id} className={task.completedAt ? 'is-complete' : task.dueAt && new Date(task.dueAt).getTime() <= clock ? 'is-overdue' : ''}><input type="checkbox" aria-label={`Complete task: ${task.title}`} checked={!!task.completedAt} disabled={owner || busy || !!task.completedAt} onChange={() => void complete(task)} /><div><span className="tc-task-wedding-name">{task.weddingName ?? 'Earlier task - wedding not specified'}</span><p>{task.title}</p>{task.dueAt && <time className="tc-task-due" dateTime={task.dueAt}>Deadline: {new Date(task.dueAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{!task.completedAt && new Date(task.dueAt).getTime() <= clock && <strong>Overdue</strong>}</time>}<small>{task.completedAt ? `Completed ${new Date(task.completedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : 'To do'}</small></div></li>)}</ul>}
  </section>;
}
