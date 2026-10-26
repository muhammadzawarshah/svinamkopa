'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, CheckCheck, LockKeyhole, MessageCircle, Search, Send, Users } from 'lucide-react';
import { TeamChatTasks } from './TeamChatTasks';
import { PlatformShell } from './PlatformShell';
import { platformApi, type TeamChatContact, type TeamChatMessage } from '@/lib/platform-api';
import { isOrganizer, PLATFORM_SESSION_EVENT, readPlatformToken, readPlatformUser, type PlatformUser } from '@/lib/platform-session';
import { staffJobRoleLabel } from '@/lib/staff-job-roles';
import '@/styles/team-chat.css';

const roleLabel = (contact: TeamChatContact) => contact.role === 'organizer_owner' ? 'Organizer' : staffJobRoleLabel(contact.jobRole);
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || '?';
const messageTime = (date: string) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const messageDate = (date: string) => new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
function mergeMessages(previous: TeamChatMessage[], incoming: TeamChatMessage[]) {
  const unique = new Map(previous.map(message => [message.id, message]));
  incoming.forEach(message => unique.set(message.id, message));
  return [...unique.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}
function newMessageId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, char =>
    (Number(char) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(char) / 4).toString(16));
}

export function TeamChatApp() {
  const router = useRouter();
  const params = useSearchParams();
  const [user, setUser] = useState<PlatformUser | null>(null);
  useEffect(() => {
    const sync = () => {
      const current = readPlatformUser();
      if (!readPlatformToken() || !current) { setUser(null); router.replace('/login?next=%2Forganizer%2Fmessages'); return; }
      if (!isOrganizer(current)) { setUser(null); router.replace('/dashboard'); return; }
      setUser(current);
    };
    sync();
    window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(PLATFORM_SESSION_EVENT, sync); window.removeEventListener('storage', sync); };
  }, [router]);
  if (!user) return <PlatformShell><p className="pf-empty">Loading your messages?</p></PlatformShell>;
  const initialPeer = params.get('member');
  return <PlatformShell><ChatWorkspace key={`${user.id}:${user.organizationId}:${initialPeer ?? ''}`} user={user} initialPeer={initialPeer} /></PlatformShell>;
}

function ChatWorkspace({ user, initialPeer }: { user: PlatformUser; initialPeer: string | null }) {
  const [contacts, setContacts] = useState<TeamChatContact[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialPeer);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const data = await platformApi.chatContacts(signal);
    if (!signal?.aborted) { setContacts(data); setError(''); setLoading(false); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    const poll = async () => {
      if (fetching || controller.signal.aborted || document.visibilityState === 'hidden') return;
      fetching = true;
      try { await refresh(controller.signal); }
      catch (e) { if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Could not load your team'); setLoading(false); } }
      finally { fetching = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 6000);
    document.addEventListener('visibilitychange', poll);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [refresh]);
  const onActivity = useCallback(() => { void refresh().catch(() => undefined); }, [refresh]);
  const selected = contacts.find(contact => contact.id === selectedId);
  const filtered = contacts.filter(contact => `${contact.fullName} ${contact.email} ${roleLabel(contact)}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <div className="tc-page">
    {error && <p className="pf-error" role="alert">{error}</p>}
    <section className="team-chat" data-conversation={!!selected} aria-label="Team direct messages">
      <aside className="tc-sidebar" aria-label="Conversations">
        <div className="tc-sidebar-head"><h2>Conversations</h2><span>{contacts.length}</span></div>
        <label className="tc-search"><Search size={16} aria-hidden="true" /><input aria-label="Search team members by name or role" placeholder="Search name or role?" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <div className="tc-contacts">
          {loading ? <p className="tc-list-note" role="status">Loading your team?</p> : filtered.length ? filtered.map(contact => <button type="button" key={contact.id} className={`tc-contact${selectedId === contact.id ? ' is-selected' : ''}`} aria-current={selectedId === contact.id ? 'true' : undefined} onClick={() => setSelectedId(contact.id)}>
            <span className="tc-avatar">{initials(contact.fullName || contact.email)}</span><span className="tc-contact-copy"><strong>{contact.fullName || contact.email}</strong><span className="tc-contact-role">{roleLabel(contact)}</span><span className="tc-preview">{contact.lastMessage ? `${contact.lastMessage.senderId === user.id ? 'You: ' : ''}${contact.lastMessage.body}` : 'Start a conversation'}</span></span><span className="tc-contact-meta">{contact.lastMessage && <time dateTime={contact.lastMessage.createdAt}>{messageTime(contact.lastMessage.createdAt)}</time>}{contact.unreadCount > 0 && <span className="tc-unread" aria-label={`${contact.unreadCount} unread messages`}>{contact.unreadCount}</span>}</span>
          </button>) : <div className="tc-list-note"><Users size={25} /><p>{query ? 'No team members match your search.' : user.role === 'organizer_owner' ? 'Your accepted team members will appear here.' : 'Your organizer is not available right now.'}</p>{!query && user.role === 'organizer_owner' && <Link href="/organizer/team" className="pf-btn pf-btn-sm">Invite a team member</Link>}</div>}
        </div>
      </aside>
      {selected ? <Conversation key={selected.id} user={user} peer={selected} onBack={() => setSelectedId(null)} onActivity={onActivity} /> : <div className="tc-empty"><span><MessageCircle size={34} strokeWidth={1.3} /></span><h2>{selectedId && !loading ? 'This conversation is not available' : 'A little conversation. A smoother wedding.'}</h2><p>{selectedId && !loading ? 'Choose a current team member to start chatting.' : 'Choose someone from your team to share an update, ask a question, or plan the next detail.'}</p><small><LockKeyhole size={12} />Only you and the person you message can read the conversation.</small></div>}
    </section>
  </div>;
}

function Conversation({ user, peer, onBack, onActivity }: { user: PlatformUser; peer: TeamChatContact; onBack: () => void; onActivity: () => void }) {
  const [tab, setTab] = useState<'messages' | 'tasks'>('messages');
  const [messages, setMessages] = useState<TeamChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const preserveScroll = useRef<{ height: number; top: number } | null>(null);
  const sendingRef = useRef(false);
  const retry = useRef<{ body: string; id: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    const controller = new AbortController();
    let first = true, fetching = false;
    let lastReadId: string | null = null;
    const poll = async () => {
      if (fetching || controller.signal.aborted || document.visibilityState === 'hidden') return;
      fetching = true;
      try {
        const page = await platformApi.chatMessages(peer.id, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setMessages(previous => mergeMessages(previous, page.messages));
        if (first) { setHasMore(page.hasMore); first = false; }
        setLoading(false); setRefreshError('');
        const incoming = [...page.messages].reverse().find(message => message.recipientId === user.id && !message.readAt);
        if (tab === 'messages' && incoming && incoming.id !== lastReadId) {
          await platformApi.readChatMessages(peer.id, incoming.id, controller.signal);
          if (!controller.signal.aborted) { lastReadId = incoming.id; onActivity(); }
        }
      } catch (e) {
        if (!controller.signal.aborted) { setRefreshError(e instanceof Error ? e.message : 'Could not refresh messages'); setLoading(false); }
      } finally { fetching = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [peer.id, user.id, onActivity, tab]);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    if (preserveScroll.current) { element.scrollTop = preserveScroll.current.top + element.scrollHeight - preserveScroll.current.height; preserveScroll.current = null; }
    else if (stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [messages.length, loading]);

  useLayoutEffect(() => {
    const input = composerInput.current;
    if (!input || tab !== 'messages') return;
    input.style.height = '0px';
    input.style.height = `${Math.min(input.scrollHeight, 128)}px`;
  }, [draft, tab]);

  async function older() {
    if (!messages.length || olderBusy) return;
    setOlderBusy(true);
    try {
      const page = await platformApi.chatMessages(peer.id, messages[0].id);
      if (!alive.current) return;
      if (viewport.current) preserveScroll.current = { height: viewport.current.scrollHeight, top: viewport.current.scrollTop };
      setMessages(previous => mergeMessages(previous, page.messages)); setHasMore(page.hasMore); setError('');
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Could not load earlier messages'); }
    finally { if (alive.current) setOlderBusy(false); }
  }
  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || body.length > 4000 || sendingRef.current) return;
    sendingRef.current = true; setSending(true); setError('');
    const attempt = retry.current?.body === body ? retry.current : { body, id: newMessageId() };
    retry.current = attempt;
    try {
      const message = await platformApi.sendChatMessage(peer.id, body, attempt.id);
      if (!alive.current) return;
      stickToBottom.current = true;
      setMessages(previous => mergeMessages(previous, [message])); setDraft(''); retry.current = null; onActivity();
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Your message could not be sent. Try again.'); }
    finally { sendingRef.current = false; if (alive.current) setSending(false); }
  }
  return <div className="tc-thread">
    <header className="tc-thread-head"><button type="button" className="tc-back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={20} /></button><span className="tc-avatar">{initials(peer.fullName || peer.email)}</span><div><h2>{peer.fullName || peer.email}</h2><p>{roleLabel(peer)}</p></div><LockKeyhole size={15} className="tc-thread-lock" aria-label="Private conversation" /></header>
    <div className="tc-tabs" role="tablist" aria-label="Conversation view"><button type="button" role="tab" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Messages</button><button type="button" role="tab" aria-selected={tab === 'tasks'} onClick={() => setTab('tasks')}>Tasks</button></div>
    {tab === 'tasks' && <TeamChatTasks peerId={peer.id} owner={user.role === 'organizer_owner'} />}
    <div className="tc-chat-content" hidden={tab !== 'messages'}>
    {refreshError && <p className="tc-refresh-error" role="status">{refreshError}. Retrying automatically.</p>}
    <div className="tc-message-scroll" ref={viewport} onScroll={() => { const element = viewport.current; if (element) stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100; }}>
      {hasMore && <button type="button" className="tc-older" onClick={() => void older()} disabled={olderBusy}>{olderBusy ? 'Loading?' : 'Load earlier messages'}</button>}
      {loading ? <p className="tc-conversation-note" role="status">Loading your conversation?</p> : messages.length === 0 && <div className="tc-conversation-note"><MessageCircle size={28} /><h3>Say hello to {peer.fullName?.split(' ')[0] || 'your teammate'}</h3><p>Start with a quick update or a question about the big day.</p></div>}
      <div className="tc-message-list" role="log" aria-label={`Messages with ${peer.fullName || peer.email}`} aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => {
          const own = message.senderId === user.id;
          const showDate = index === 0 || messageDate(messages[index - 1].createdAt) !== messageDate(message.createdAt);
          return <div key={message.id}>{showDate && <div className="tc-date"><span>{messageDate(message.createdAt)}</span></div>}<article className={`tc-message${own ? ' is-own' : ''}`} aria-label={`${own ? 'You' : peer.fullName}, ${messageTime(message.createdAt)}`}><p>{message.body}</p><div className="tc-message-meta"><time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>{own && <span className={message.readAt ? 'tc-seen' : ''} aria-label={message.readAt ? 'Read' : 'Sent'} title={message.readAt ? 'Read' : 'Sent'}>{message.readAt ? <CheckCheck size={14} /> : <Check size={14} />}</span>}</div></article></div>;
        })}
      </div>
    </div>
    <form className="tc-composer" onSubmit={send}>
      {error && <p className="pf-error" role="alert">{error}</p>}
      <div className="tc-compose-row">
        <textarea ref={composerInput} aria-label={`Message ${peer.fullName || peer.email}`} aria-describedby="tc-keyboard-help" placeholder="Message..." rows={1} maxLength={4000} value={draft} disabled={sending} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        {draft.length > 3500 && <span className="tc-draft-count">{4000 - draft.length}</span>}
        <button type="submit" disabled={sending || !draft.trim()} aria-label={sending ? 'Sending message' : 'Send message'} title="Send message"><Send size={19} strokeWidth={1.8} /></button>
      </div>
      <span id="tc-keyboard-help" className="tc-sr-only">Enter to send. Shift + Enter for a new line.</span>
    </form>
    </div>
  </div>;
}
