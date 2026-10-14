import type { ReactNode } from 'react';

/**
 * Renders the admin's lightly-formatted text (a safe markdown subset) as React
 * elements — no raw HTML, so it can't inject anything. Supported:
 *   ## Heading      → sub-heading
 *   **bold**        → bold
 *   *italic*        → italic
 *   [text](url)     → link (http/https/mailto/tel only)
 *   - item          → bullet list
 *   (blank line)    → paragraph break
 */

/**
 * Only allow links to safe schemes so a stored value can never produce a
 * `javascript:` (or similar) link. Returns the URL if safe, otherwise null.
 */
function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
  // Bare domain like "example.com" → assume https so the link still works.
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(url)) return `https://${url}`;
  return null;
}

function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)|\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      const href = safeUrl(match[2]);
      nodes.push(
        href
          ? <a key={`${keyBase}-${i++}`} href={href} target="_blank" rel="noreferrer noopener">{match[1]}</a>
          : match[1],
      );
    } else if (match[3] !== undefined) {
      nodes.push(<strong key={`${keyBase}-${i++}`}>{match[3]}</strong>);
    } else {
      nodes.push(<em key={`${keyBase}-${i++}`}>{match[4]}</em>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function FormattedText({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  let bullets: ReactNode[] = [];

  const flush = () => {
    if (bullets.length) {
      blocks.push(<ul key={`ul-${blocks.length}`}>{bullets}</ul>);
      bullets = [];
    }
  };

  (text ?? '').split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ')) {
      flush();
      blocks.push(<h4 key={index}>{renderInline(trimmed.slice(3), `h${index}`)}</h4>);
    } else if (trimmed.startsWith('- ')) {
      bullets.push(<li key={index}>{renderInline(trimmed.slice(2), `li${index}`)}</li>);
    } else if (trimmed === '') {
      flush();
    } else {
      flush();
      blocks.push(<p key={index}>{renderInline(line, `p${index}`)}</p>);
    }
  });
  flush();

  return <div className={className ? `formatted ${className}` : 'formatted'}>{blocks}</div>;
}

/** Strips the formatting markers for places that need a one-line plain preview. */
export function plainText(text: string): string {
  return (text ?? '')
    .replace(/^\s*##\s+/gm, '')
    .replace(/^\s*-\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}
