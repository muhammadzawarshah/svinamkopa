'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Headset,
  LockKeyhole,
  MessageCircle,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { TeamChatTasks } from './TeamChatTasks';
import { PlatformShell } from './PlatformShell';
import {
  platformApi,
  notifyChatUnreadChanged,
  type TeamChatContact,
  type TeamChatGroup,
  type TeamChatGroupMessage,
  type TeamChatMessage,
} from '@/lib/platform-api';
import {
  canAccessTeamChat,
  PLATFORM_SESSION_EVENT,
  readPlatformToken,
  readPlatformUser,
  type PlatformUser,
} from '@/lib/platform-session';
import { staffJobRoleLabel, type StaffJobRole } from '@/lib/staff-job-roles';
import '@/styles/team-chat.css';

const roleLabel = (contact: {
  role: string;
  jobRole: StaffJobRole;
  organizationName?: string | null;
}) => {
  if (contact.role === 'platform_super_admin') return 'Platform Admin';
  if (contact.role === 'platform_support') return 'Support Team';
  if (contact.role === 'organizer_owner') {
    return contact.organizationName ? `Organizer · ${contact.organizationName}` : 'Wedding Organizer';
  }
  return staffJobRoleLabel(contact.jobRole);
};

const senderRoleText = (role: string) => {
  if (role === 'platform_super_admin') return 'Platform Admin';
  if (role === 'platform_support') return 'Support Team';
  if (role === 'organizer_owner') return 'Organizer';
  return staffJobRoleLabel(role as StaffJobRole);
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0])
    .join('')
    .toUpperCase() || '?';
const messageTime = (date: string) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const messageDate = (date: string) => new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
function mergeMessages<T extends { id: string; createdAt: string }>(previous: T[], incoming: T[]) {
  const unique = new Map(previous.map(message => [message.id, message]));
  incoming.forEach(message => unique.set(message.id, message));
  return [...unique.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}
function newMessageId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, char =>
    (Number(char) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(char) / 4)))).toString(16),
  );
}

type SelectedThread =
  | { kind: 'direct'; id: string }
  | { kind: 'group'; id: string };

export function TeamChatApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [user, setUser] = useState<PlatformUser | null>(null);
  useEffect(() => {
    const sync = () => {
      const current = readPlatformUser();
      if (!readPlatformToken() || !current) {
        setUser(null);
        router.replace(`/login?next=${encodeURIComponent(pathname || '/organizer/messages')}`);
        return;
      }
      if (!canAccessTeamChat(current)) {
        setUser(null);
        router.replace('/dashboard');
        return;
      }
      setUser(current);
    };
    sync();
    window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLATFORM_SESSION_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [router, pathname]);
  if (!user) return <PlatformShell><p className="pf-empty">Loading your messages…</p></PlatformShell>;
  const initialPeer = params.get('member');
  return (
    <PlatformShell>
      <ChatWorkspace key={`${user.id}:${user.organizationId ?? 'desk'}:${initialPeer ?? ''}`} user={user} initialPeer={initialPeer} />
    </PlatformShell>
  );
}

export function ChatWorkspace({
  user,
  initialPeer = null,
  embedded = false,
}: {
  user: PlatformUser;
  initialPeer?: string | null;
  embedded?: boolean;
}) {
  const isOwner = user.role === 'organizer_owner';
  const isDesk = user.role === 'platform_super_admin' || user.role === 'platform_support';
  const [contacts, setContacts] = useState<TeamChatContact[]>([]);
  const [groups, setGroups] = useState<TeamChatGroup[]>([]);
  const [selected, setSelected] = useState<SelectedThread | null>(initialPeer ? { kind: 'direct', id: initialPeer } : null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [groupModal, setGroupModal] = useState<{ mode: 'create' } | { mode: 'edit'; group: TeamChatGroup } | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const [contactList, groupList] = await Promise.all([
      platformApi.chatContacts(signal),
      platformApi.chatGroups(signal),
    ]);
    if (!signal?.aborted) {
      setContacts(contactList);
      setGroups(groupList);
      setError('');
      setLoading(false);
      notifyChatUnreadChanged();
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    const poll = async () => {
      if (fetching || controller.signal.aborted || document.visibilityState === 'hidden') return;
      fetching = true;
      try { await refresh(controller.signal); }
      catch (e) { if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Could not load conversations'); setLoading(false); } }
      finally { fetching = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 6000);
    document.addEventListener('visibilitychange', poll);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [refresh]);

  const onActivity = useCallback(() => {
    notifyChatUnreadChanged();
    void refresh().catch(() => undefined);
  }, [refresh]);

  const selectedContact = selected?.kind === 'direct' ? contacts.find(contact => contact.id === selected.id) : undefined;
  const selectedGroup = selected?.kind === 'group' ? groups.find(group => group.id === selected.id) : undefined;
  const hasActiveThread = !!selectedContact || !!selectedGroup;

  const term = query.toLowerCase().trim();
  const filteredGroups = groups.filter(group => {
    if (!term) return true;
    const memberNames = group.members.map(m => `${m.fullName} ${m.email}`).join(' ');
    return `${group.name} ${memberNames}`.toLowerCase().includes(term);
  });
  const filteredContacts = contacts.filter(contact =>
    `${contact.fullName} ${contact.email} ${contact.organizationName ?? ''} ${roleLabel(contact)}`.toLowerCase().includes(term),
  );
  const pinnedContacts = filteredContacts.filter(contact => contact.pinned);
  const regularContacts = filteredContacts.filter(contact => !contact.pinned);
  const teamStaffContacts = contacts.filter(contact => !contact.pinned && contact.role === 'organizer_staff');

  return <div className={`tc-page${embedded ? ' tc-page-embedded' : ''}`}>
    {error && <p className="pf-error" role="alert">{error}</p>}
    <section className="team-chat" data-conversation={hasActiveThread} aria-label="Messages and groups">
      <aside className="tc-sidebar" aria-label="Conversations">
        <div className="tc-sidebar-head">
          <div className="tc-sidebar-title">
            <h2>{isDesk ? 'Organiser Chats' : 'Conversations'}</h2>
            <span>{contacts.length + groups.length}</span>
          </div>
          {isOwner && (
            <button
              type="button"
              className="tc-new-group-btn"
              onClick={() => setGroupModal({ mode: 'create' })}
              title="Create a new team group"
            >
              <Plus size={14} /> New group
            </button>
          )}
        </div>
        <label className="tc-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label={isDesk ? 'Search organisers by name, business or email' : 'Search groups or team members by name or role'}
            placeholder={isDesk ? 'Search organiser or business…' : 'Search groups, name or role…'}
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <div className="tc-contacts">
          {loading ? (
            <p className="tc-list-note" role="status">Loading conversations…</p>
          ) : (
            <>
              {pinnedContacts.length > 0 && (
                <div className="tc-section">
                  <p className="tc-section-label">Platform &amp; Support ({pinnedContacts.length})</p>
                  {pinnedContacts.map(contact => {
                    const isSelected = selected?.kind === 'direct' && selected.id === contact.id;
                    const isSuper = contact.role === 'platform_super_admin';
                    return (
                      <button
                        type="button"
                        key={contact.id}
                        className={`tc-contact tc-contact-pinned${isSelected ? ' is-selected' : ''}`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setSelected({ kind: 'direct', id: contact.id })}
                      >
                        <span className={`tc-avatar ${isSuper ? 'is-superadmin' : 'is-support'}`}>
                          {isSuper ? <ShieldCheck size={16} /> : <Headset size={16} />}
                        </span>
                        <span className="tc-contact-copy">
                          <strong>{contact.role === 'platform_super_admin' ? 'Platform Admin' : (contact.fullName || contact.email)}</strong>
                          <span className="tc-contact-role">{roleLabel(contact)}</span>
                          <span className="tc-preview">
                            {contact.lastMessage
                              ? `${contact.lastMessage.senderId === user.id ? 'You: ' : ''}${contact.lastMessage.body}`
                              : isSuper
                                ? 'Direct line to the Platform Admin'
                                : 'Ask Support Team anything'}
                          </span>
                        </span>
                        <span className="tc-contact-meta">
                          {contact.lastMessage && <time dateTime={contact.lastMessage.createdAt}>{messageTime(contact.lastMessage.createdAt)}</time>}
                          {contact.unreadCount > 0 && <span className="tc-unread" aria-label={`${contact.unreadCount} unread messages`}>{contact.unreadCount}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredGroups.length > 0 && (
                <div className="tc-section">
                  <p className="tc-section-label">Groups ({filteredGroups.length})</p>
                  {filteredGroups.map(group => {
                    const isSelected = selected?.kind === 'group' && selected.id === group.id;
                    return (
                      <button
                        type="button"
                        key={`group:${group.id}`}
                        className={`tc-contact${isSelected ? ' is-selected' : ''}`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setSelected({ kind: 'group', id: group.id })}
                      >
                        <span className="tc-avatar is-group"><Users size={16} /></span>
                        <span className="tc-contact-copy">
                          <strong>{group.name}</strong>
                          <span className="tc-contact-role">{group.memberCount} members</span>
                          <span className="tc-preview">
                            {group.lastMessage
                              ? `${group.lastMessage.senderId === user.id ? 'You' : group.lastMessage.senderName.split(' ')[0]}: ${group.lastMessage.body}`
                              : 'Group ready · Start chatting'}
                          </span>
                        </span>
                        <span className="tc-contact-meta">
                          {group.lastMessage && <time dateTime={group.lastMessage.createdAt}>{messageTime(group.lastMessage.createdAt)}</time>}
                          {group.unreadCount > 0 && <span className="tc-unread" aria-label={`${group.unreadCount} unread messages`}>{group.unreadCount}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {regularContacts.length > 0 && (
                <div className="tc-section">
                  {(groups.length > 0 || pinnedContacts.length > 0 || isDesk) && (
                    <p className="tc-section-label">
                      {isDesk ? `Wedding Organisers (${regularContacts.length})` : `Team Members (${regularContacts.length})`}
                    </p>
                  )}
                  {regularContacts.map(contact => {
                    const isSelected = selected?.kind === 'direct' && selected.id === contact.id;
                    return (
                      <button
                        type="button"
                        key={contact.id}
                        className={`tc-contact${isSelected ? ' is-selected' : ''}`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setSelected({ kind: 'direct', id: contact.id })}
                      >
                        <span className="tc-avatar">{initials(contact.fullName || contact.email)}</span>
                        <span className="tc-contact-copy">
                          <strong>{contact.fullName || contact.email}</strong>
                          <span className="tc-contact-role">{roleLabel(contact)}</span>
                          <span className="tc-preview">
                            {contact.lastMessage
                              ? `${contact.lastMessage.senderId === user.id ? 'You: ' : ''}${contact.lastMessage.body}`
                              : isDesk
                                ? contact.email
                                : 'Start a conversation'}
                          </span>
                        </span>
                        <span className="tc-contact-meta">
                          {contact.lastMessage && <time dateTime={contact.lastMessage.createdAt}>{messageTime(contact.lastMessage.createdAt)}</time>}
                          {contact.unreadCount > 0 && <span className="tc-unread" aria-label={`${contact.unreadCount} unread messages`}>{contact.unreadCount}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredGroups.length === 0 && filteredContacts.length === 0 && (
                <div className="tc-list-note">
                  <Users size={25} />
                  <p>
                    {query
                      ? 'No conversations match your search.'
                      : isDesk
                        ? 'Registered wedding organisers will appear here automatically.'
                        : isOwner
                          ? 'Your team members and groups will appear here.'
                          : 'Your organizer is not available right now.'}
                  </p>
                  {!query && isOwner && <Link href="/organizer/team" className="pf-btn pf-btn-sm">Invite a team member</Link>}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {selectedContact ? (
        <Conversation
          key={`direct:${selectedContact.id}`}
          user={user}
          peer={selectedContact}
          onBack={() => setSelected(null)}
          onActivity={onActivity}
        />
      ) : selectedGroup ? (
        <GroupConversation
          key={`group:${selectedGroup.id}`}
          user={user}
          group={selectedGroup}
          onBack={() => setSelected(null)}
          onActivity={onActivity}
          onManage={isOwner ? () => setGroupModal({ mode: 'edit', group: selectedGroup }) : undefined}
        />
      ) : (
        <div className="tc-empty">
          <span><MessageCircle size={34} strokeWidth={1.3} /></span>
          <h2>
            {selected && !loading
              ? 'This conversation is not available'
              : isDesk
                ? 'Direct communication with every organiser.'
                : 'A little conversation. A smoother wedding.'}
          </h2>
          <p>
            {selected && !loading
              ? 'Choose a conversation from the left to start chatting.'
              : isDesk
                ? 'Select any wedding organiser from the sidebar to read their messages or send an update.'
                : 'Message Platform Admin or Support Team anytime, or coordinate with your team members and groups.'}
          </p>
          {isOwner && teamStaffContacts.length > 0 && (
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => setGroupModal({ mode: 'create' })}>
              <Plus size={14} /> Create a team group
            </button>
          )}
          <small><LockKeyhole size={12} />Only group members or the person you message can read the conversation.</small>
        </div>
      )}
    </section>

    {isOwner && groupModal && (
      <GroupModal
        mode={groupModal.mode}
        initialGroup={groupModal.mode === 'edit' ? groupModal.group : undefined}
        contacts={teamStaffContacts}
        onClose={() => setGroupModal(null)}
        onSaved={saved => {
          setGroupModal(null);
          setSelected({ kind: 'group', id: saved.id });
          onActivity();
        }}
        onDeleted={deletedId => {
          setGroupModal(null);
          if (selected?.kind === 'group' && selected.id === deletedId) setSelected(null);
          onActivity();
        }}
      />
    )}
  </div>;
}

function GroupModal({
  mode,
  initialGroup,
  contacts,
  onClose,
  onSaved,
  onDeleted,
}: {
  mode: 'create' | 'edit';
  initialGroup?: TeamChatGroup;
  contacts: TeamChatContact[];
  onClose: () => void;
  onSaved: (group: TeamChatGroup) => void;
  onDeleted: (groupId: string) => void;
}) {
  const [name, setName] = useState(initialGroup?.name ?? '');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialGroup
      ? initialGroup.members.filter(m => m.role === 'organizer_staff').map(m => m.id)
      : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function toggleMember(id: string) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name for this group.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one team member for this group.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved =
        mode === 'create'
          ? await platformApi.createChatGroup(trimmed, selectedIds)
          : await platformApi.updateChatGroup(initialGroup!.id, { name: trimmed, memberIds: selectedIds });
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the group.');
      setBusy(false);
    }
  }

  async function removeGroup() {
    if (!initialGroup || busy) return;
    setBusy(true);
    setError('');
    try {
      await platformApi.deleteChatGroup(initialGroup.id);
      onDeleted(initialGroup.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the group.');
      setBusy(false);
    }
  }

  return (
    <div className="tc-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tc-group-modal-title">
      <form className="tc-modal" onSubmit={submit}>
        <div className="tc-modal-head">
          <div>
            <h3 id="tc-group-modal-title">{mode === 'create' ? 'Create team group' : 'Manage group'}</h3>
            <p>Choose a group name and select as many team members as you want.</p>
          </div>
          <button type="button" className="tc-modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        {error && <p className="pf-error" role="alert">{error}</p>}

        <label className="tc-modal-field">
          <span>Group name</span>
          <input
            type="text"
            maxLength={120}
            placeholder="e.g. Photography & Decor Team"
            value={name}
            disabled={busy}
            onChange={event => setName(event.target.value)}
            required
          />
        </label>

        <div className="tc-modal-members-head">
          <span>Team members ({selectedIds.length} selected)</span>
          {contacts.length > 0 && (
            <div className="tc-modal-quick">
              <button type="button" disabled={busy} onClick={() => setSelectedIds(contacts.map(c => c.id))}>Select all</button>
              <button type="button" disabled={busy} onClick={() => setSelectedIds([])}>Clear</button>
            </div>
          )}
        </div>

        {contacts.length === 0 ? (
          <p className="tc-modal-empty">No accepted team members yet. Invite team members first from the Team page.</p>
        ) : (
          <ul className="tc-modal-member-list">
            {contacts.map(contact => {
              const checked = selectedIds.includes(contact.id);
              return (
                <li key={contact.id}>
                  <label className={`tc-modal-member${checked ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy}
                      onChange={() => toggleMember(contact.id)}
                    />
                    <span className="tc-avatar">{initials(contact.fullName || contact.email)}</span>
                    <span className="tc-modal-member-copy">
                      <strong>{contact.fullName || contact.email}</strong>
                      <small>{roleLabel(contact)} · {contact.email}</small>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <div className="tc-modal-actions">
          {mode === 'edit' && (
            <button type="button" className="tc-modal-btn tc-group-delete" disabled={busy} onClick={() => void removeGroup()}>
              <Trash2 size={15} /> Delete group
            </button>
          )}
          <div className="tc-modal-actions-right">
            <button type="button" className="tc-modal-btn tc-modal-btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
            <button type="submit" className="tc-modal-btn tc-modal-btn-primary" disabled={busy || contacts.length === 0}>
              {busy ? 'Saving…' : mode === 'create' ? 'Create group' : 'Save group'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function GroupConversation({
  user,
  group,
  onBack,
  onActivity,
  onManage,
}: {
  user: PlatformUser;
  group: TeamChatGroup;
  onBack: () => void;
  onActivity: () => void;
  onManage?: () => void;
}) {
  const [tab, setTab] = useState<'messages' | 'tasks'>('messages');
  const [messages, setMessages] = useState<TeamChatGroupMessage[]>([]);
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
        const page = await platformApi.chatGroupMessages(group.id, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setMessages(previous => mergeMessages(previous, page.messages));
        if (first) { setHasMore(page.hasMore); first = false; }
        setLoading(false); setRefreshError('');
        const newest = page.messages[page.messages.length - 1];
        if (tab === 'messages' && newest && newest.senderId !== user.id && newest.id !== lastReadId) {
          await platformApi.readChatGroupMessages(group.id, newest.id, controller.signal);
          if (!controller.signal.aborted) { lastReadId = newest.id; onActivity(); }
        }
      } catch (e) {
        if (!controller.signal.aborted) { setRefreshError(e instanceof Error ? e.message : 'Could not refresh group messages'); setLoading(false); }
      } finally { fetching = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [group.id, user.id, onActivity, tab]);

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
      const page = await platformApi.chatGroupMessages(group.id, messages[0].id);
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
      const message = await platformApi.sendChatGroupMessage(group.id, body, attempt.id);
      if (!alive.current) return;
      stickToBottom.current = true;
      setMessages(previous => mergeMessages(previous, [message])); setDraft(''); retry.current = null; onActivity();
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Your message could not be sent. Try again.'); }
    finally { sendingRef.current = false; if (alive.current) setSending(false); }
  }

  const memberSummary = group.members
    .map(member => `${member.fullName || member.email} (${roleLabel(member)})`)
    .join(', ');

  return (
    <div className="tc-thread">
      <div className="tc-thread-head">
        <button type="button" className="tc-back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={20} /></button>
        <span className="tc-avatar is-group"><Users size={17} /></span>
        <div className="tc-thread-head-copy">
          <h2>{group.name}</h2>
          <p title={memberSummary}>{group.memberCount} members · {memberSummary}</p>
        </div>
        {onManage ? (
          <button type="button" className="tc-manage-group-btn" onClick={onManage}>
            <Settings2 size={14} /> Manage group
          </button>
        ) : (
          <LockKeyhole size={15} className="tc-thread-lock" aria-label="Private group conversation" />
        )}
      </div>
      <div className="tc-tabs" role="tablist" aria-label="Group conversation view">
        <button type="button" role="tab" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Messages</button>
        <button type="button" role="tab" aria-selected={tab === 'tasks'} onClick={() => setTab('tasks')}>Tasks</button>
      </div>
      {tab === 'tasks' && (
        <TeamChatTasks
          groupId={group.id}
          groupName={group.name}
          owner={user.role === 'organizer_owner'}
          onTaskActivity={() => {
            onActivity();
            void platformApi.chatGroupMessages(group.id).then(page => {
              if (alive.current) {
                stickToBottom.current = true;
                setMessages(previous => mergeMessages(previous, page.messages));
              }
            }).catch(() => undefined);
          }}
        />
      )}
      <div className="tc-chat-content" hidden={tab !== 'messages'}>
        {refreshError && <p className="tc-refresh-error" role="status">{refreshError}. Retrying automatically.</p>}
        <div
          className="tc-message-scroll"
          ref={viewport}
          onScroll={() => {
            const element = viewport.current;
            if (element) stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100;
          }}
        >
          {hasMore && (
            <button type="button" className="tc-older" onClick={() => void older()} disabled={olderBusy}>
              {olderBusy ? 'Loading…' : 'Load earlier messages'}
            </button>
          )}
          {loading ? (
            <p className="tc-conversation-note" role="status">Loading group conversation…</p>
          ) : (
            messages.length === 0 && (
              <div className="tc-conversation-note">
                <Users size={28} />
                <h3>Welcome to {group.name}</h3>
                <p>Share updates and coordinate with everyone in this group.</p>
              </div>
            )
          )}
          <div className="tc-message-list" role="log" aria-label={`Messages in ${group.name}`} aria-live="polite" aria-relevant="additions">
            {messages.map((message, index) => {
              const own = message.senderId === user.id;
              const showDate = index === 0 || messageDate(messages[index - 1].createdAt) !== messageDate(message.createdAt);
              const senderMember = group.members.find(member => member.id === message.senderId);
              const resolvedSenderRole = senderMember ? roleLabel(senderMember) : senderRoleText(message.senderRole);
              return (
                <div key={message.id}>
                  {showDate && <div className="tc-date"><span>{messageDate(message.createdAt)}</span></div>}
                  <article className={`tc-message${own ? ' is-own' : ''}`} aria-label={`${own ? 'You' : message.senderName}, ${messageTime(message.createdAt)}`}>
                    {!own && (
                      <div className="tc-group-sender">
                        <strong>{message.senderName}</strong>
                        <span className="tc-role-badge">{resolvedSenderRole}</span>
                      </div>
                    )}
                    <p>{message.body}</p>
                    <div className="tc-message-meta">
                      <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </div>
        <form className="tc-composer" onSubmit={send}>
          {error && <p className="pf-error" role="alert">{error}</p>}
          <div className="tc-compose-row">
            <textarea
              ref={composerInput}
              aria-label={`Message ${group.name}`}
              aria-describedby="tc-group-keyboard-help"
              placeholder={`Message ${group.name}…`}
              rows={1}
              maxLength={4000}
              value={draft}
              disabled={sending}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            {draft.length > 3500 && <span className="tc-draft-count">{4000 - draft.length}</span>}
            <button type="submit" disabled={sending || !draft.trim()} aria-label={sending ? 'Sending message' : 'Send message'} title="Send message">
              <Send size={19} strokeWidth={1.8} />
            </button>
          </div>
          <span id="tc-group-keyboard-help" className="tc-sr-only">Enter to send. Shift + Enter for a new line.</span>
        </form>
      </div>
    </div>
  );
}

function Conversation({ user, peer, onBack, onActivity }: { user: PlatformUser; peer: TeamChatContact; onBack: () => void; onActivity: () => void }) {
  const canUseTasks =
    (user.role === 'organizer_owner' && peer.role === 'organizer_staff') ||
    (user.role === 'organizer_staff' && peer.role === 'organizer_owner');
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
  const isSuper = peer.role === 'platform_super_admin';
  const isSupport = peer.role === 'platform_support';
  return <div className="tc-thread">
    <div className="tc-thread-head">
      <button type="button" className="tc-back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={20} /></button>
      <span className={`tc-avatar${isSuper ? ' is-superadmin' : isSupport ? ' is-support' : ''}`}>
        {isSuper ? <ShieldCheck size={17} /> : isSupport ? <Headset size={17} /> : initials(peer.fullName || peer.email)}
      </span>
      <div className="tc-thread-head-copy">
        <h2>{isSuper ? 'Platform Admin' : (peer.fullName || peer.email)}</h2>
        <p><span className="tc-role-badge">{roleLabel(peer)}</span>{peer.email ? ` · ${peer.email}` : ''}</p>
      </div>
      <LockKeyhole size={15} className="tc-thread-lock" aria-label="Private conversation" />
    </div>
    {canUseTasks && (
      <div className="tc-tabs" role="tablist" aria-label="Conversation view">
        <button type="button" role="tab" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Messages</button>
        <button type="button" role="tab" aria-selected={tab === 'tasks'} onClick={() => setTab('tasks')}>Tasks</button>
      </div>
    )}
    {canUseTasks && tab === 'tasks' && <TeamChatTasks peerId={peer.id} owner={user.role === 'organizer_owner'} />}
    <div className="tc-chat-content" hidden={canUseTasks && tab !== 'messages'}>
    {refreshError && <p className="tc-refresh-error" role="status">{refreshError}. Retrying automatically.</p>}
    <div className="tc-message-scroll" ref={viewport} onScroll={() => { const element = viewport.current; if (element) stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100; }}>
      {hasMore && <button type="button" className="tc-older" onClick={() => void older()} disabled={olderBusy}>{olderBusy ? 'Loading…' : 'Load earlier messages'}</button>}
      {loading ? <p className="tc-conversation-note" role="status">Loading your conversation…</p> : messages.length === 0 && <div className="tc-conversation-note"><MessageCircle size={28} /><h3>Say hello to {peer.fullName || 'your contact'} ({roleLabel(peer)})</h3><p>{isSuper ? 'Send a direct message to the Platform Admin anytime.' : isSupport ? 'Ask the Support Team for help with your weddings, billing, or setup.' : 'Start with a quick update or a question.'}</p></div>}
      <div className="tc-message-list" role="log" aria-label={`Messages with ${peer.fullName || peer.email}`} aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => {
          const own = message.senderId === user.id;
          const showDate = index === 0 || messageDate(messages[index - 1].createdAt) !== messageDate(message.createdAt);
          return <div key={message.id}>{showDate && <div className="tc-date"><span>{messageDate(message.createdAt)}</span></div>}<article className={`tc-message${own ? ' is-own' : ''}`} aria-label={`${own ? 'You' : peer.fullName}, ${messageTime(message.createdAt)}`}>{!own && <div className="tc-group-sender"><strong>{peer.fullName || peer.email}</strong><span className="tc-role-badge">{roleLabel(peer)}</span></div>}<p>{message.body}</p><div className="tc-message-meta"><time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>{own && <span className={message.readAt ? 'tc-seen' : ''} aria-label={message.readAt ? 'Read' : 'Sent'} title={message.readAt ? 'Read' : 'Sent'}>{message.readAt ? <CheckCheck size={14} /> : <Check size={14} />}</span>}</div></article></div>;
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
