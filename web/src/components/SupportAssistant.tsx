'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, FormEvent, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MessageCircle, Phone, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { API_URL } from '@/lib/config';
import '@/styles/support-assistant.css';

const WHATSAPP_NUMBER = '+371 26418961';
const WHATSAPP_URL = 'https://wa.me/37126418961?text=Hi%20Svinamkopa%20Support%2C%20I%20need%20help.';

type Message = { role: 'user' | 'assistant'; content: string };
type Lang = 'en' | 'lv';

const COPY = {
  en: {
    title: 'Svinamkopa assistant',
    subtitle: 'Here to guide you',
    welcome: 'Hi! 👋 I can explain how Svinamkopa works: signing in, creating an account, choosing a package and more. I can guide you step by step, but I cannot make changes to your account.',
    suggestions: ['How do I sign in?', 'How do I buy a package?', 'What packages are there?', 'Do guests need an app?'],
    placeholder: 'Ask a question…',
    error: 'Sorry, I could not answer right now. Please try again in a moment.',
    busy: 'You have asked a lot of questions in a short time. Please wait a few minutes and try again.',
    restart: 'Start over',
    open: 'Open the support assistant',
    close: 'Close the support assistant',
    send: 'Send',
    whatsapp: 'WhatsApp Support',
    whatsappCta: 'Chat on WhatsApp',
  },
  lv: {
    title: 'Svinamkopa asistents',
    subtitle: 'Šeit, lai palīdzētu',
    welcome: 'Sveiki! 👋 Es varu izskaidrot, kā darbojas Svinamkopa: pieteikšanās, konta izveide, paketes izvēle un vairāk. Es varu jūs vadīt soli pa solim, bet nevaru veikt izmaiņas jūsu kontā.',
    suggestions: ['Kā pieteikties?', 'Kā iegādāties paketi?', 'Kādas paketes ir pieejamas?', 'Vai viesiem vajag lietotni?'],
    placeholder: 'Uzdodiet jautājumu…',
    error: 'Atvainojiet, pašlaik nevaru atbildēt. Lūdzu, mēģiniet vēlreiz pēc brīža.',
    busy: 'Īsā laikā uzdoti daudzi jautājumi. Lūdzu, uzgaidiet dažas minūtes un mēģiniet vēlreiz.',
    restart: 'Sākt no jauna',
    open: 'Atvērt atbalsta asistentu',
    close: 'Aizvērt atbalsta asistentu',
    send: 'Sūtīt',
    whatsapp: 'WhatsApp atbalsts',
    whatsappCta: 'Rakstīt WhatsApp',
  },
} as const;

const STORAGE_KEY = 'support_assistant_chat';

/** Pages that get the assistant. Guest-facing wedding pages are left out: they have their own concierge. */
const PUBLIC_PATHS = ['/help', '/pricing', '/story', '/our-story', '/terms-and-conditions', '/privacy-policy', '/community-guidelines', '/login', '/signup', '/forgot-password', '/reset-password', '/checkout'];
const DASHBOARD_PATHS = ['/dashboard', '/organizer'];
/** Full-height chat screens, where the launcher would sit on top of the send button. */
const HIDDEN_PATHS = ['/organizer/messages'];

const under = (pathname: string, paths: string[]) => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));

function pageLang(): Lang {
  // Marketing pages carry their language on their own wrapper; elsewhere <html lang> is set from the cookie.
  const lang = document.querySelector('.lp[lang]')?.getAttribute('lang') ?? document.documentElement.lang;
  return lang === 'lv' ? 'lv' : 'en';
}

/** The page language changes with the LV/EN toggle, which rewrites a lang attribute. */
function subscribeToPageLang(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'], subtree: true });
  return () => observer.disconnect();
}

function readSaved(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    return Array.isArray(saved) ? saved.filter((m): m is Message => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string') : [];
  } catch {
    return [];
  }
}

/** Turns site paths ("/login") and the support email into links; strips stray markdown the model was asked not to use. */
function RichText({ text }: { text: string }) {
  const plain = text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^(\s*)[*-]\s+/gm, '$1• ').replace(/^#+\s*/gm, '');
  const parts = plain.split(/((?<![\w.])\/[a-z][\w\-/#?=&]*|[\w.+-]+@[\w-]+\.[\w.]+)/gi);
  return parts.map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    if (part.includes('@')) return <a key={i} href={`mailto:${part}`}>{part}</a>;
    const href = part.replace(/[.,]+$/, '');
    return <Fragment key={i}><Link href={href}>{href}</Link>{part.slice(href.length)}</Fragment>;
  });
}

export function SupportAssistant() {
  const pathname = usePathname() ?? '/';
  const dashboard = under(pathname, DASHBOARD_PATHS);
  const visible = !under(pathname, HIDDEN_PATHS) && (pathname === '/' || dashboard || under(pathname, PUBLIC_PATHS));

  const [open, setOpen] = useState(false);
  const lang = useSyncExternalStore(subscribeToPageLang, pageLang, (): Lang => 'en');
  // Messages only render inside the open chat, which is never open on the server, so reading storage here cannot mismatch.
  const [messages, setMessages] = useState<Message[]>(() => (typeof window === 'undefined' ? [] : readSaved()));
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages)); } catch { /* storage blocked: the chat still works */ }
  }, [messages]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  if (!visible) return null;
  const t = COPY[lang];

  const toggle = () => {
    if (!open) {
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
    setOpen((value) => !value);
  };

  async function ask(question: string) {
    const value = question.trim();
    if (!value || sending) return;
    setNotice(null);
    const next: Message[] = [...messages, { role: 'user', content: value.slice(0, 2000) }];
    setMessages(next);
    setInput('');
    setSending(true);
    try {
      const response = await fetch(`${API_URL}/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-12), lang: pageLang(), area: dashboard ? 'dashboard' : 'public' }),
      });
      if (response.status === 429) throw new Error('busy');
      if (!response.ok) throw new Error('failed');
      const data = (await response.json()) as { reply?: string };
      setMessages((items) => [...items, { role: 'assistant', content: data.reply?.trim() || t.error }]);
    } catch (error) {
      // Not stored as an assistant turn: the error text must not be sent back to the model as history.
      setMessages((items) => items.slice(0, -1));
      setInput(value);
      setNotice(error instanceof Error && error.message === 'busy' ? t.busy : t.error);
    } finally {
      setSending(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(input);
  };

  return (
    <div className="chat-widget support-assistant">
      {open && (
        <div className="chat-panel" role="dialog" aria-label={t.title}>
          <div className="chat-header">
            <div className="chat-header-info">
              <span className="chat-avatar"><Sparkles size={17} /></span>
              <div>
                <strong>{t.title}</strong>
                <span>{t.subtitle}</span>
              </div>
            </div>
            <div className="sa-header-actions">
              {messages.length > 0 && (
                <button className="chat-close" onClick={() => { setMessages([]); setNotice(null); }} aria-label={t.restart} title={t.restart}>
                  <RotateCcw size={15} />
                </button>
              )}
              <button className="chat-close" onClick={toggle} aria-label={t.close}><X size={18} /></button>
            </div>
          </div>

          <div className="chat-messages" ref={listRef} aria-live="polite">
            <div className="chat-msg">{t.welcome}</div>
            {messages.length === 0 && (
              <div className="sa-suggestions">
                {t.suggestions.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => void ask(suggestion)}>{suggestion}</button>
                ))}
              </div>
            )}
            {messages.map((message, index) => (
              <div className={message.role === 'user' ? 'chat-msg guest' : 'chat-msg'} key={index}>
                {message.role === 'user' ? message.content : <RichText text={message.content} />}
              </div>
            ))}
            {sending && <div className="chat-msg typing">…</div>}
            {notice && <div className="sa-notice" role="alert">{notice}</div>}
          </div>

          <div className="sa-whatsapp-bar">
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              <Phone size={15} aria-hidden="true" />
              <span>{t.whatsappCta} · {WHATSAPP_NUMBER}</span>
            </a>
          </div>

          <form className="chat-input" onSubmit={submit}>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t.placeholder}
              maxLength={2000}
              disabled={sending}
            />
            <button aria-label={t.send} disabled={sending || !input.trim()}><Send size={17} /></button>
          </form>
        </div>
      )}

      <div className="sa-launchers">
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="sa-whatsapp-fab"
          aria-label={`${t.whatsapp} (${WHATSAPP_NUMBER})`}
          title={`${t.whatsapp} · ${WHATSAPP_NUMBER}`}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.37z" />
          </svg>
        </a>
        <button className={open ? 'chat-launcher open' : 'chat-launcher'} onClick={toggle} aria-label={open ? t.close : t.open}>
          {open ? <X size={24} /> : <MessageCircle size={26} />}
        </button>
      </div>
    </div>
  );
}
