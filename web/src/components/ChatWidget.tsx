'use client';

import { Bot, MessageCircle, Send, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { API_URL, tenantHeaders } from '@/lib/config';

type Message = { guest: boolean; text: string };

const WELCOME: Message = {
  guest: false,
  text: 'Hi! 👋 Ask me about the timings, venue, gifts, live stream, transport, dress code — anything about the wedding. If I am unsure, I will forward your question to the organisers.',
};

/** Floating chat launcher (bottom-right). Clicking it opens a chat window wired
 *  to the backend assistant (`POST /api/chatbot/ask`). */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [sending, setSending] = useState(false);
  const [nudge, setNudge] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const chimedRef = useRef(false);

  // Keep the latest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  // On the first visit of a browser session, pop a greeting bubble and play a
  // soft chime so guests immediately notice the concierge is here to help.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem('chat_nudged')) return;

    // A gentle two-note chime synthesised with the Web Audio API (no asset).
    // Browsers block audio before a user gesture, so we also retry on the first
    // interaction; `chimedRef` makes sure it only ever plays once.
    const playChime = () => {
      if (chimedRef.current) return;
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const ring = () => {
          const now = ctx.currentTime;
          [880, 1174.66].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const t = now + i * 0.13;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.45);
          });
          chimedRef.current = true;
          window.setTimeout(() => void ctx.close(), 1000);
        };
        if (ctx.state === 'suspended') ctx.resume().then(ring).catch(() => void ctx.close());
        else ring();
      } catch {
        /* audio unavailable — the visual greeting still shows */
      }
    };

    const timer = window.setTimeout(() => {
      setNudge(true);
      sessionStorage.setItem('chat_nudged', '1');
      playChime();
    }, 1600);

    const onGesture = () => playChime();
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = question.trim();
    if (!value || sending) return;

    setMessages((items) => [...items, { guest: true, text: value }]);
    setQuestion('');
    setSending(true);
    try {
      const response = await fetch(`${API_URL}/chatbot/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
        body: JSON.stringify({ question: value }),
      });
      if (!response.ok) throw new Error('request failed');
      const data = (await response.json()) as { answer?: string };
      const reply = data.answer?.trim()
        || 'I have noted your question and forwarded it to the wedding organisers — they will reply soon.';
      setMessages((items) => [...items, { guest: false, text: reply }]);
    } catch {
      setMessages((items) => [
        ...items,
        { guest: false, text: 'Sorry, I could not reach the assistant right now. Please try again in a moment.' },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat-widget">
      {open && (
        <div className="chat-panel" role="dialog" aria-label="Wedding assistant chat">
          <div className="chat-header">
            <div className="chat-header-info">
              <span className="chat-avatar"><Bot size={18} /></span>
              <div>
                <strong>Wedding concierge</strong>
                <span>Ask me anything</span>
              </div>
            </div>
            <button className="chat-close" onClick={() => setOpen(false)} aria-label="Close chat"><X size={18} /></button>
          </div>

          <div className="chat-messages" ref={listRef}>
            {messages.map((message, index) => (
              <div className={message.guest ? 'chat-msg guest' : 'chat-msg'} key={index}>{message.text}</div>
            ))}
            {sending && <div className="chat-msg typing">…</div>}
          </div>

          <form className="chat-input" onSubmit={submit}>
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Type your question..."
              disabled={sending}
              autoFocus
            />
            <button aria-label="Send" disabled={sending}><Send size={17} /></button>
          </form>
        </div>
      )}

      {nudge && !open && (
        <div className="chat-nudge" role="status">
          <button
            className="chat-nudge-body"
            onClick={() => {
              setNudge(false);
              setOpen(true);
            }}
          >
            <span className="chat-nudge-avatar"><Bot size={16} /></span>
            <span className="chat-nudge-text">
              <strong>Wedding concierge</strong>
              Hi! 👋 Need help? Ask me about timings, venue, gifts &amp; more.
            </span>
          </button>
          <button
            className="chat-nudge-close"
            onClick={() => setNudge(false)}
            aria-label="Dismiss message"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <button
        className={open ? 'chat-launcher open' : 'chat-launcher'}
        onClick={() => {
          setNudge(false);
          setOpen((value) => !value);
        }}
        aria-label={open ? 'Close chat' : 'Open chat'}
      >
        {open ? <X size={24} /> : <MessageCircle size={26} />}
      </button>
    </div>
  );
}
