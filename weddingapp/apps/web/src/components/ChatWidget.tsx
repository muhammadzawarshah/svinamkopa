'use client';

import { Bot, MessageCircle, Send, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { API_URL } from '@/lib/config';

type Message = { guest: boolean; text: string };

const WELCOME: Message = {
  guest: false,
  text: 'Hi! 👋 Ask me about the timings, venue, gifts, live stream, transport, dress code — anything about the wedding. If I am unsure, I will forward your question to the organizers.',
};

/** Floating chat launcher (bottom-right). Clicking it opens a chat window wired
 *  to the backend assistant (`POST /api/chatbot/ask`). */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the latest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: value }),
      });
      if (!response.ok) throw new Error('request failed');
      const data = (await response.json()) as { answer?: string };
      const reply = data.answer?.trim()
        || 'I have noted your question and forwarded it to the wedding organizers — they will reply soon.';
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

      <button
        className={open ? 'chat-launcher open' : 'chat-launcher'}
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Close chat' : 'Open chat'}
      >
        {open ? <X size={24} /> : <MessageCircle size={26} />}
      </button>
    </div>
  );
}
