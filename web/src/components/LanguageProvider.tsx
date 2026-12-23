'use client';

import { createContext, useContext, useEffect, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LANG_COOKIE, isLang, t as translate, type Lang } from '@/lib/i18n';
import { LANDING_LANG_COOKIE } from '@/lib/landing-i18n';
import { translateUiText } from '@/lib/platform-i18n';
import { API_URL } from '@/lib/config';

export const SITE_LANG_EVENT = 'site-lang-changed';

type LangContext = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  switching: boolean;
  t: (key: string) => string;
};

const Ctx = createContext<LangContext>({
  lang: 'en',
  setLang: () => {},
  switching: false,
  t: (key) => key,
});

function readCookieLang(): Lang | null {
  if (typeof document === 'undefined') return null;
  const match =
    document.cookie.match(/(?:^|;\s*)wedding_lang=([^;]+)/) ??
    document.cookie.match(/(?:^|;\s*)landing_lang=([^;]+)/);
  const val = match ? decodeURIComponent(match[1]) : null;
  return isLang(val) ? val : null;
}

export function writeSiteLangCookies(next: Lang) {
  if (typeof document === 'undefined') return;
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${maxAge}; samesite=lax`;
  document.cookie = `${LANDING_LANG_COOKIE}=${next}; path=/; max-age=${maxAge}; samesite=lax`;
  document.documentElement.lang = next;
  window.dispatchEvent(new CustomEvent<Lang>(SITE_LANG_EVENT, { detail: next }));
}

function subscribeToLang(onChange: () => void) {
  window.addEventListener(SITE_LANG_EVENT, onChange);
  return () => window.removeEventListener(SITE_LANG_EVENT, onChange);
}

const originalTextNodes = new WeakMap<Text, string>();
const lastTranslatedTextNodes = new WeakMap<Text, string>();
const originalAttrs = new WeakMap<Element, Map<string, string>>();
const lastTranslatedAttrs = new WeakMap<Element, Map<string, string>>();
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);

// --- Super admin corrections ---
// Fixed translations a super admin has set in the console. They win over both
// the built-in dictionary and the AI. A correction can be keyed by the English
// text or by the wrong Latvian text the page showed, so any text can be fixed.
const corrections: Record<Lang, Map<string, string>> = { en: new Map(), lv: new Map() };
const correctionsLoaded = new Set<Lang>();

async function loadCorrections(lang: Lang): Promise<boolean> {
  if (correctionsLoaded.has(lang)) return false;
  correctionsLoaded.add(lang);
  try {
    const res = await fetch(`${API_URL}/translation/corrections?lang=${lang}`);
    if (!res.ok) return false;
    const data = (await res.json()) as Record<string, string>;
    const map = corrections[lang];
    map.clear();
    for (const [source, translated] of Object.entries(data ?? {})) {
      if (typeof translated === 'string' && translated.trim()) map.set(source.trim(), translated);
    }
    return map.size > 0;
  } catch {
    correctionsLoaded.delete(lang);
    return false;
  }
}

/** The correction for `text`, with its own leading/trailing spaces kept. */
function applyCorrection(lang: Lang, text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const fixed = corrections[lang].get(trimmed);
  if (fixed === undefined) return null;
  const start = text.indexOf(trimmed);
  return `${text.slice(0, start)}${fixed}${text.slice(start + trimmed.length)}`;
}

// --- AI Dynamic Translation Cache & Batch Queue ---
// v3: translations stored before the new translation rules are not reused.
const AI_SESSION_PREFIX = 'ai_trans_v3_';
const AI_BATCH_SIZE = 60;
const aiMemoryCache = new Map<string, string>();
const pendingNodes = new Map<string, Set<Text>>();
let batchTimer: ReturnType<typeof setTimeout> | null = null;

function getCachedAiTranslation(lang: Lang, text: string): string | null {
  const key = `${lang}::${text.trim()}`;
  if (aiMemoryCache.has(key)) return aiMemoryCache.get(key)!;
  try {
    const stored = sessionStorage.getItem(`${AI_SESSION_PREFIX}${key}`);
    if (stored) {
      aiMemoryCache.set(key, stored);
      return stored;
    }
  } catch {
    // sessionStorage might be restricted in some iframe contexts
  }
  return null;
}

function setCachedAiTranslation(lang: Lang, text: string, translation: string) {
  const key = `${lang}::${text.trim()}`;
  aiMemoryCache.set(key, translation);
  try {
    sessionStorage.setItem(`${AI_SESSION_PREFIX}${key}`, translation);
  } catch {}
}

const LATVIAN_CHARS = /[āčēģīķļņšūž]/i;

function needsAiTranslation(lang: Lang, text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (/^[\d\s.,:/–—\-+@#*()_\[\]]+$/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (corrections[lang].has(trimmed)) return false;

  // Known English UI phrases: the dictionary renders them in Latvian, and in English they are already right.
  if (translateUiText('lv', trimmed) !== trimmed) return false;

  if (lang === 'lv') {
    // Text with Latvian letters is already Latvian; everything else may be English and goes to the agent.
    return !LATVIAN_CHARS.test(trimmed);
  }

  if (lang === 'en') {
    // Latvian words do not always carry diacritics ("Paketes", "Galerija"), so the agent
    // decides; it returns English text unchanged.
    return true;
  }

  return false;
}

function queueAiTranslation(lang: Lang, text: string, node: Text) {
  const trimmed = text.trim();
  const key = `${lang}::${trimmed}`;

  let set = pendingNodes.get(key);
  if (!set) {
    set = new Set();
    pendingNodes.set(key, set);
  }
  set.add(node);

  if (batchTimer) clearTimeout(batchTimer);
  batchTimer = setTimeout(() => flushAiTranslationBatch(lang), 140);
}

async function flushAiTranslationBatch(lang: Lang) {
  const keys = Array.from(pendingNodes.keys()).filter((k) => k.startsWith(`${lang}::`));
  if (!keys.length) return;

  const textsToTranslate: string[] = [];
  const keyToText = new Map<string, string>();

  for (const k of keys) {
    const text = k.slice(`${lang}::`.length);
    if (!getCachedAiTranslation(lang, text)) {
      textsToTranslate.push(text);
      keyToText.set(text, k);
    }
  }

  if (!textsToTranslate.length) return;
  // The page address tells the AI where the text is shown (dashboard, guest page, …).
  const context = typeof window !== 'undefined' ? `Page ${window.location.pathname}` : undefined;
  for (let start = 0; start < textsToTranslate.length; start += AI_BATCH_SIZE) {
    await translateBatch(lang, textsToTranslate.slice(start, start + AI_BATCH_SIZE), keyToText, context);
  }
}

async function translateBatch(lang: Lang, textsToTranslate: string[], keyToText: Map<string, string>, context?: string) {
  try {
    const res = await fetch(`${API_URL}/translation/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: textsToTranslate, targetLang: lang, context }),
    });

    if (!res.ok) return;
    const data = (await res.json()) as { translations?: string[] };
    if (!data.translations || !Array.isArray(data.translations)) return;

    for (let i = 0; i < textsToTranslate.length; i++) {
      const orig = textsToTranslate[i];
      const translated = data.translations[i];
      if (translated && translated !== orig) {
        setCachedAiTranslation(lang, orig, translated);
        const k = keyToText.get(orig);
        if (k) {
          const nodes = pendingNodes.get(k);
          if (nodes) {
            nodes.forEach((node) => {
              const currentSource = originalTextNodes.get(node);
              if (currentSource && currentSource.trim() === orig) {
                const leading = currentSource.slice(0, currentSource.indexOf(orig));
                const trailing = currentSource.slice(currentSource.indexOf(orig) + orig.length);
                const finalVal = applyCorrection(lang, `${leading}${translated}${trailing}`) ?? `${leading}${translated}${trailing}`;
                lastTranslatedTextNodes.set(node, finalVal);
                if (node.nodeValue !== finalVal) {
                  node.nodeValue = finalVal;
                }
              }
            });
            pendingNodes.delete(k);
          }
        }
      }
    }
  } catch {
    // Graceful fallback on network delay or offline
  }
}

function shouldSkipNode(node: Node): boolean {
  const parent = node.parentElement;
  if (!parent) return true;
  if (SKIP_TAGS.has(parent.tagName)) return true;
  return isSkipped(parent);
}

const SKIP_SELECTOR = '[data-no-translate="true"], [translate="no"], .notranslate, .studio-avatar, .pf-admin-avatar, .tc-avatar, .ot-avatar, .lph-lang, .site-lang-switch';

/**
 * Elements our translator leaves alone. <html translate="no"> only switches off
 * the browser's own auto-translate, so it does not count here.
 */
function isSkipped(el: Element): boolean {
  const hit = el.closest(SKIP_SELECTOR);
  return !!hit && hit !== document.documentElement;
}

/**
 * Hydration guard. The translator rewrites server-rendered text in place, but
 * Next.js hydrates parts of a page (route segments, Suspense boundaries) a
 * moment after the root. Rewriting a node React has not hydrated yet makes its
 * text differ from what React expects, so React throws away the server HTML
 * and re-renders the whole tree ("Hydration failed").
 *
 * React tags every DOM node it owns with an own `__reactFiber$…` property once
 * that node is hydrated, so until hydration settles only tagged nodes are
 * translated and the rest are retried on the next frames.
 */
let hydrationSettled = false;
let deferredForHydration = false;

function isReactOwned(el: Element | null): boolean {
  if (!el) return true;
  return Object.keys(el).some((key) => key.startsWith('__reactFiber$'));
}

function waitingForHydration(el: Element | null): boolean {
  if (hydrationSettled || isReactOwned(el)) return false;
  deferredForHydration = true;
  return true;
}

function applyTextNodeTranslation(textNode: Text, lang: Lang) {
  if (shouldSkipNode(textNode)) return;
  if (waitingForHydration(textNode.parentElement)) return;
  const current = textNode.nodeValue ?? '';
  if (!current.trim()) return;

  const lastTranslated = lastTranslatedTextNodes.get(textNode);
  let source = originalTextNodes.get(textNode);
  if (source === undefined || (current !== lastTranslated && current !== source)) {
    source = current;
    originalTextNodes.set(textNode, source);
  }

  // 1. Check static UI dictionary
  let nextValue = lang === 'lv' ? translateUiText('lv', source) : source;

  // 2. Check AI Translation cache for dynamic text
  const cachedAi = getCachedAiTranslation(lang, source);
  if (cachedAi) {
    const trimmed = source.trim();
    const leading = source.slice(0, source.indexOf(trimmed));
    const trailing = source.slice(source.indexOf(trimmed) + trimmed.length);
    nextValue = `${leading}${cachedAi}${trailing}`;
  } else if (needsAiTranslation(lang, source)) {
    // 3. Queue for AI Translation Agent via OpenRouter
    queueAiTranslation(lang, source, textNode);
  }

  // 0. A super admin correction wins over everything, keyed by the original or the shown text.
  nextValue = applyCorrection(lang, source) ?? applyCorrection(lang, nextValue) ?? nextValue;

  lastTranslatedTextNodes.set(textNode, nextValue);
  if (textNode.nodeValue !== nextValue) {
    textNode.nodeValue = nextValue;
  }
}

function applyElementAttrTranslation(el: Element, lang: Lang) {
  if (SKIP_TAGS.has(el.tagName)) return;
  if (isSkipped(el)) return;
  if (waitingForHydration(el)) return;

  for (const attr of TRANSLATABLE_ATTRS) {
    const current = el.getAttribute(attr);
    if (!current || !current.trim()) continue;

    let origMap = originalAttrs.get(el);
    if (!origMap) {
      origMap = new Map();
      originalAttrs.set(el, origMap);
    }
    let lastMap = lastTranslatedAttrs.get(el);
    if (!lastMap) {
      lastMap = new Map();
      lastTranslatedAttrs.set(el, lastMap);
    }

    const lastTranslated = lastMap.get(attr);
    let source = origMap.get(attr);
    if (source === undefined || (current !== lastTranslated && current !== source)) {
      source = current;
      origMap.set(attr, source);
    }

    const base = lang === 'lv' ? translateUiText('lv', source) : source;
    const nextValue = applyCorrection(lang, source) ?? applyCorrection(lang, base) ?? base;
    lastMap.set(attr, nextValue);
    if (current !== nextValue) {
      el.setAttribute(attr, nextValue);
    }
  }
}

function translateSubtree(root: Node, lang: Lang) {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNodeTranslation(root as Text, lang);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    applyElementAttrTranslation(root as Element, lang);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      applyTextNodeTranslation(node as Text, lang);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      applyElementAttrTranslation(node as Element, lang);
    }
    node = walker.nextNode();
  }
}

/**
 * Holds the active language for client components across the entire website.
 * Translates static phrases instantly and routes dynamic user inputs through
 * the bidirectional OpenRouter AI translation agent.
 */
export function LanguageProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  // The language lives in the site cookie; writeSiteLangCookies changes it and
  // announces the change, so every provider and switcher follows the same value.
  const lang = useSyncExternalStore(subscribeToLang, () => readCookieLang() ?? initial, () => initial);
  const router = useRouter();
  const pathname = usePathname();
  const [switching, startTransition] = useTransition();

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    document.documentElement.lang = lang;
    deferredForHydration = false;
    translateSubtree(document.body, lang);
    let active = true;
    // Translate what hydrates late, then everything (non-React nodes too) after a cap.
    let hydrationTimer: number | undefined;
    if (!hydrationSettled) {
      const startedAt = performance.now();
      const retry = () => {
        if (!active || !document.body) return;
        if (!deferredForHydration || performance.now() - startedAt > 3000) {
          hydrationSettled = true;
          if (deferredForHydration) translateSubtree(document.body, lang);
          return;
        }
        deferredForHydration = false;
        translateSubtree(document.body, lang);
        hydrationTimer = window.setTimeout(retry, 60);
      };
      hydrationTimer = window.setTimeout(retry, 0);
    }
    void loadCorrections(lang).then((changed) => {
      if (changed && active && document.body) translateSubtree(document.body, lang);
    });
    const translateTitle = () => {
      const node = document.head.querySelector('title')?.firstChild;
      if (node?.nodeType === Node.TEXT_NODE) applyTextNodeTranslation(node as Text, lang);
    };
    translateTitle();
    const titleObserver = new MutationObserver(translateTitle);
    titleObserver.observe(document.head, { subtree: true, childList: true, characterData: true });

    let applying = false;
    const observer = new MutationObserver((mutations) => {
      if (applying) return;
      applying = true;
      try {
        for (const mutation of mutations) {
          if (mutation.type === 'characterData' && mutation.target.nodeType === Node.TEXT_NODE) {
            applyTextNodeTranslation(mutation.target as Text, lang);
          } else if (mutation.type === 'attributes' && mutation.target.nodeType === Node.ELEMENT_NODE) {
            applyElementAttrTranslation(mutation.target as Element, lang);
          } else if (mutation.type === 'childList') {
            mutation.addedNodes.forEach((added) => translateSubtree(added, lang));
          }
        }
      } finally {
        applying = false;
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => { active = false; window.clearTimeout(hydrationTimer); observer.disconnect(); titleObserver.disconnect(); };
  }, [lang, pathname]);

  function setLang(next: Lang) {
    if (next === lang) return;
    writeSiteLangCookies(next);
    startTransition(() => router.refresh());
  }

  return (
    <Ctx.Provider value={{ lang, setLang, switching, t: (key) => translate(lang, key) }}>
      {children}
    </Ctx.Provider>
  );
}

export const useLang = () => useContext(Ctx);

const LANG_NAMES: Record<Lang, string> = { lv: 'Latviešu', en: 'English' };

/**
 * Compact LV | EN language switcher used across platform workspaces, auth pages, and headers.
 */
export function SiteLangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, switching } = useLang();
  const order: Lang[] = ['lv', 'en'];
  return (
    <div
      className={`site-lang-switch notranslate${className ? ` ${className}` : ''}`}
      role="group"
      aria-label="Language"
      data-no-translate="true"
      translate="no"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        border: '1px solid var(--pf-line, #d8ddd0)',
        borderRadius: 999,
        padding: 2,
        background: 'var(--pf-panel, #ffffff)',
        gap: 2,
      }}
    >
      {order.map((code) => {
        const active = code === lang;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            aria-label={LANG_NAMES[code]}
            title={LANG_NAMES[code]}
            disabled={switching}
            onClick={() => setLang(code)}
            style={{
              border: 0,
              borderRadius: 999,
              padding: '4px 9px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              cursor: switching ? 'progress' : 'pointer',
              background: active ? '#556b44' : 'transparent',
              color: active ? '#ffffff' : '#5f6856',
              transition: 'background 0.15s ease, color 0.15s ease',
            }}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
