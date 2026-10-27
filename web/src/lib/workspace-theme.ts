import type { CSSProperties } from 'react';
export type WorkspaceColors = { background: string; surface: string; sidebar: string; header: string; accent: string };
export const DEFAULT_WORKSPACE_COLORS: WorkspaceColors = { background: '#fcfaf6', surface: '#ffffff', sidebar: '#fcfaf6', header: '#fcfaf6', accent: '#7c8069' };
export const WORKSPACE_THEME_EVENT = 'svinamkopa-workspace-theme';
export const themeCacheKey = (userId: string) => `svinamkopa-workspace-colors:${userId}`;
export function validWorkspaceColors(value: unknown): value is WorkspaceColors {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 5 && Object.keys(DEFAULT_WORKSPACE_COLORS).every(key => typeof row[key] === 'string' && /^#[0-9a-f]{6}$/i.test(row[key] as string));
}
export const sameColors = (a: WorkspaceColors, b: WorkspaceColors) => (Object.keys(a) as Array<keyof WorkspaceColors>).every(key => a[key] === b[key]);
export function cacheWorkspaceColors(userId: string, colors: WorkspaceColors | null) {
  try { if (colors) localStorage.setItem(themeCacheKey(userId), JSON.stringify(colors)); else localStorage.removeItem(themeCacheKey(userId)); } catch { /* Saving on the server still works without browser storage. */ }
}
export function readCachedWorkspaceColors(userId: string): WorkspaceColors | null {
  try { const value: unknown = JSON.parse(localStorage.getItem(themeCacheKey(userId)) ?? 'null'); return validWorkspaceColors(value) ? value : null; } catch { return null; }
}
export function publishWorkspaceColors(userId: string, colors: WorkspaceColors | null, saved = false) {
  if (saved) cacheWorkspaceColors(userId, colors);
  window.dispatchEvent(new CustomEvent(WORKSPACE_THEME_EVENT, { detail: { userId, colors } }));
}
function rgb(hex: string) { return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16)); }
function mix(a: string, b: string, amount: number) {
  const first = rgb(a), second = rgb(b);
  return '#' + first.map((value, index) => Math.round(value * (1 - amount) + second[index] * amount).toString(16).padStart(2, '0')).join('');
}
function luminance(hex: string) {
  const [red, green, blue] = rgb(hex).map(value => { const n = value / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; });
  return red * .2126 + green * .7152 + blue * .0722;
}
export function colorContrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function foreground(background: string) { return colorContrast('#ffffff', background) > colorContrast('#000000', background) ? '#ffffff' : '#000000'; }
function readable(color: string, background: string) {
  const ink = foreground(background);
  for (let amount = 0; amount <= 10; amount++) { const result = mix(color, ink, amount / 10); if (colorContrast(result, background) >= 4.5) return result; }
  return ink;
}
export function workspaceThemeStyle(colors: WorkspaceColors): CSSProperties {
  const variables: Record<string, string> = {};
  for (const [name, value] of Object.entries(colors)) variables[`--ws-${name}`] = value;
  for (const [name, value] of Object.entries(colors)) {
    variables[`--ws-on-${name}`] = foreground(value);
    variables[`--ws-muted-${name}`] = readable(mix(foreground(value), value, .35), value);
    variables[`--ws-line-${name}`] = mix(value, foreground(value), .18);
  }
  variables['--ws-accent-ink'] = readable(colors.accent, colors.surface);
  variables['--ws-accent-hover'] = mix(colors.accent, foreground(colors.accent) === '#ffffff' ? '#000000' : '#ffffff', .12);
  variables['--ws-soft'] = mix(colors.surface, colors.accent, .1);
  variables['--ws-on-soft'] = foreground(variables['--ws-soft']);
  variables['--ws-sidebar-active'] = mix(colors.sidebar, colors.accent, .18);
  variables['--ws-sidebar-active-ink'] = foreground(variables['--ws-sidebar-active']);
  return variables as CSSProperties;
}
