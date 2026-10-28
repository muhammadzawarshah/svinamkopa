import type { PageDesign } from './page-design';
export type LayoutItem = { key: string; label: string; element: HTMLElement };
export type LayoutGroup = { key: string; label: string; parent: HTMLElement; items: LayoutItem[] };
const names: Record<string, string> = { hero: 'Welcome section', 'hero-grid': 'Welcome columns', 'hero-content': 'Welcome text', 'hero-frames': 'Welcome photos', 'hero-eyebrow': 'Invitation heading', 'hero-title': 'Couple names', 'hero-rule': 'Divider', 'hero-tagline': 'Welcome message', 'hero-meta': 'Date and venue', 'hero-actions': 'Welcome buttons', 'action-band': 'Wedding links', 'intro-band': 'Introduction', 'location-strip': 'Venue', 'upload-section': 'Guest uploads', 'cover-block': 'Cover and wedding title', etabs: 'Event tabs', page: 'Memories feed', stories: 'Stories', comp: 'Share photos and videos', ow: 'Dashboard sections', 'ow-stats': 'Overview cards', 'ow-grid': 'Wedding panels', 'ot-page': 'Team page sections', 'ot-layout': 'Team columns', 'wa-page': 'Appearance sections', 'on-page': 'Notification sections' };
function hash(value: string) { let h = 2166136261; for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); }
export function orderedItems(group: LayoutGroup, layout: PageDesign['layout']): LayoutItem[] {
  const rank = new Map((layout?.[group.key] ?? []).map((key, index) => [key, index]));
  return [...group.items].sort((a, b) => (rank.get(a.key) ?? 1000 + group.items.indexOf(a)) - (rank.get(b.key) ?? 1000 + group.items.indexOf(b)));
}
export function moveLayoutItem(layout: PageDesign['layout'], group: LayoutGroup, source: string, target: string): Record<string, string[]> {
  if (source === target || !group.items.some(item => item.key === source) || !group.items.some(item => item.key === target)) return layout ?? {};
  const keys = [...new Set([...(layout?.[group.key] ?? []), ...group.items.map(item => item.key)])];
  const from = keys.indexOf(source), to = keys.indexOf(target);
  keys.splice(from, 1); keys.splice(to, 0, source);
  return { ...layout, [group.key]: keys };
}
/** Visual order leaves React's nodes and content references in their original DOM positions. */
export class PageLayoutSurface {
  private sheet: HTMLStyleElement;
  private flow = new WeakMap<HTMLElement, boolean>();
  constructor(readonly root: HTMLElement, readonly page: string, private readonly path: (element: Element) => string) {
    this.sheet = document.createElement('style'); this.sheet.dataset.weddingLayout = page; document.head.append(this.sheet);
  }
  groups(): LayoutGroup[] {
    const result: LayoutGroup[] = [];
    const eligible = (element: Element): element is HTMLElement => element instanceof HTMLElement &&
      !element.closest('[data-editor-ui],[data-no-wedding-edit],[id^="memory-post-"]') &&
      !element.matches('script,style,link,.top,.botnav,.story-viewer,.feed-lightbox,.faces,.feed-load-more,.sk') &&
      !['absolute', 'fixed'].includes(getComputedStyle(element).position);
    const add = (parent: HTMLElement, label: string, candidates: Element[]) => {
      const elements = candidates.filter(eligible);
      if (elements.length < 2) return;
      const key = 'g_' + hash(this.path(parent) + '/layout'); parent.dataset.weddingLayoutGroup = key;
      if (!this.flow.has(parent)) this.flow.set(parent, !['grid', 'inline-grid', 'flex', 'inline-flex'].includes(getComputedStyle(parent).display));
      const items = elements.map(element => {
        const key = 'b_' + hash(this.path(element)); element.dataset.weddingLayoutItem = key;
        const known = [...element.classList].map(name => names[name]).find(Boolean);
        const heading = element.querySelector('h1,h2,h3')?.textContent?.trim();
        const label = known || element.getAttribute('aria-label') || heading || element.textContent?.trim().slice(0, 60) || element.id || (element.tagName === 'FOOTER' ? 'Footer' : 'Content block');
        return { key, label: label.slice(0, 70), element };
      });
      result.push({ key, label, parent, items });
    };
    add(this.root, 'Page sections', [...this.root.children].filter(element => element.matches('section,footer,.action-band,.intro-band,.location-strip,.cover-block,.etabs,.page')));
    for (const parent of this.root.querySelectorAll<HTMLElement>('.hero-grid,.hero-content,.hero-actions,.intro-band,.action-band,.location-strip,.page > main,.ow,.ow-stats,.ow-grid,.ot-page,.ot-layout,.wa-page,.on-page')) {
      add(parent, names[[...parent.classList].find(name => names[name]) ?? ''] || 'Stories and sharing', [...parent.children]);
    }
    return result;
  }
  apply(layout: PageDesign['layout']) {
    const scope = `[data-wedding-edit-page="${this.page}"]`;
    const rules: string[] = [];
    for (const group of this.groups()) {
      if (!layout?.[group.key]?.length) continue;
      const ordered = orderedItems(group, layout);
      if (ordered.every((item, index) => item.key === group.items[index].key)) continue;
      const selector = `:is(${scope},${scope} *)[data-wedding-layout-group="${group.key}"]`;
      if (this.flow.get(group.parent)) rules.push(`${selector}{display:flex!important;flex-direction:column!important;}${selector}>.page{width:100%;box-sizing:border-box;}`);
      const candidates = new Set(group.items.map(item => item.element));
      let next = 0;
      // Unselected children, including live guest posts, keep their original slots.
      for (const original of [...group.parent.children]) {
        if (!(original instanceof HTMLElement)) continue;
        const element = candidates.has(original) ? ordered[next++].element : original;
        const slot = 's_' + hash(this.path(element)); element.dataset.weddingLayoutSlot = slot;
        rules.push(`${selector}>[data-wedding-layout-slot="${slot}"]{order:${[...group.parent.children].indexOf(original)}!important;}`);
      }
    }
    const css = rules.join('\n'); if (this.sheet.textContent !== css) this.sheet.textContent = css;
  }
  destroy() { this.sheet.remove(); }
}
