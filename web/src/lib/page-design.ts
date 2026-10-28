import { PageLayoutSurface } from './page-layout';
export type PageDesign = { layout?: Record<string, string[]>; texts: Record<string, string>; images: Record<string, string>; styles: Record<string, { background?: string; text?: string; button?: string; buttonText?: string }> };
export type SiteDesign = { tenantId?: string; userId?: string; version: number; pages: Partial<Record<'website' | 'memories' | 'organizer', PageDesign>> };
export const emptyPage = (): PageDesign => ({ texts: {}, images: {}, styles: {} });
const organizerDesignKey = (userId: string) => `svinamkopa-organizer-design:${userId}`;
export function cacheOrganizerDesign(userId: string, design: PageDesign | null) {
  try {
    if (design) localStorage.setItem(organizerDesignKey(userId), JSON.stringify(design));
    else localStorage.removeItem(organizerDesignKey(userId));
  } catch { /* Server persistence still works when storage is unavailable. */ }
}
export function readCachedOrganizerDesign(userId: string): PageDesign | null {
  try {
    const raw = localStorage.getItem(organizerDesignKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PageDesign;
    return parsed && typeof parsed === 'object' && parsed.texts && parsed.images && parsed.styles ? parsed : null;
  } catch {
    return null;
  }
}
const excluded = 'script,style,svg,textarea,input,select,option,[data-no-wedding-edit],[data-editor-ui],[id^="memory-post-"],.story-viewer,.feed-lightbox,.faces,.av,.face,.post-comments';
const regionSelector = 'section,header,footer,aside,.hero,.cover-block,.profile,.intro-band,.action-band,.location-strip,.page,.card,.pf-card,.ow-stat,.ow-row,.ow-branding,.ow-panel,.ot-panel,.wa-private-note,.studio-rail-note';
function hash(value: string) { let h = 2166136261; for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); }
export class PageDesignSurface {
  private originals = new Map<Text, string>();
  private appliedTexts = new WeakMap<Text, string>();
  private appliedImages = new WeakSet<HTMLImageElement>();
  private appliedPlaceholders = new WeakMap<HTMLInputElement | HTMLTextAreaElement, string>();
  private pictures = new Map<HTMLImageElement, { src: string; srcset: string; sources: Array<[HTMLSourceElement, string]> }>();
  private placeholders = new Map<HTMLInputElement | HTMLTextAreaElement, string>();
  private frame = 0;
  private observer: MutationObserver;
  readonly layout: PageLayoutSurface;
  private design = emptyPage();
  constructor(readonly root: HTMLElement, readonly page: string) {
    this.layout = new PageLayoutSurface(root, page, element => this.path(element));
    this.observer = new MutationObserver(() => { if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.apply(this.design); }); });
    this.observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src', 'srcset', 'placeholder'] });
  }
  private path(element: Element): string {
    const parts: string[] = [];
    let current: Element | null = element;
    while (current && current !== this.root) {
      const cls = [...current.classList].find(value => !/^(is-|active|show|in-view|we-)/.test(value));
      const marker = current.id || `${current.tagName.toLowerCase()}${cls ? '.' + cls : ''}`;
      const siblings: Element[] = current.parentElement ? [...current.parentElement.children].filter(item => item.tagName === current!.tagName && (!cls || item.classList.contains(cls))) : [];
      parts.push(`${marker}:${siblings.indexOf(current)}`);
      current = current.parentElement;
    }
    return this.page + '/' + parts.reverse().join('/');
  }
  layoutPath(element: Element) { return this.path(element); }
  textKey(node: Text) { return 't_' + hash(this.path(node.parentElement!) + '/text:' + [...node.parentNode!.childNodes].filter(item => item.nodeType === Node.TEXT_NODE).indexOf(node)); }
  imageKey(image: HTMLImageElement) { return 'i_' + hash(this.path(image)); }
  region(element: Element) { const region = element.closest(regionSelector) as HTMLElement | null; return region && this.root.contains(region) ? region : this.root; }
  regionKey(element: Element) { const region = this.region(element); return region === this.root ? 'page' : 'r_' + hash(this.path(region)); }
  editable(node: Text) { return !!node.parentElement && !node.parentElement.closest(excluded) && (!!node.data.trim() || this.appliedTexts.has(node)); }
  apply(design: PageDesign) {
    this.design = design;
    this.layout.apply(design.layout);
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) if (this.editable(walker.currentNode as Text)) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const key = this.textKey(node);
      const applied = this.appliedTexts.get(node);
      if (!this.originals.has(node) || applied === undefined || node.data !== applied) this.originals.set(node, node.data);
      const override = design.texts[key];
      const next = override ?? this.originals.get(node)!;
      if (override !== undefined) this.appliedTexts.set(node, next); else this.appliedTexts.delete(node);
      if (node.data !== next) node.data = next;
      node.parentElement!.dataset.weddingText = key;
    }
    for (const element of [this.root, ...this.root.querySelectorAll<HTMLElement>(regionSelector)]) element.dataset.weddingRegion = element === this.root ? 'page' : 'r_' + hash(this.path(element));
    for (const image of this.root.querySelectorAll<HTMLImageElement>('img')) {
      if (image.closest('[id^="memory-post-"],.faces,.av,.face,.story-viewer')) continue;
      const key = this.imageKey(image); image.dataset.weddingImage = key;
      if (!this.pictures.has(image) || !this.appliedImages.has(image)) this.pictures.set(image, { src: image.getAttribute('src') ?? '', srcset: image.getAttribute('srcset') ?? '', sources: [...(image.closest('picture')?.querySelectorAll('source') ?? [])].map(source => [source, source.getAttribute('srcset') ?? '']) });
      const original = this.pictures.get(image)!;
      const next = design.images[key];
      if (next) this.appliedImages.add(image); else this.appliedImages.delete(image);
      if (image.getAttribute('src') !== (next ?? original.src)) image.setAttribute('src', next ?? original.src);
      const srcset = next ? '' : original.srcset;
      if ((image.getAttribute('srcset') ?? '') !== srcset) image.setAttribute('srcset', srcset);
      original.sources.forEach(([source, value]) => { const desired = next ? '' : value; if ((source.getAttribute('srcset') ?? '') !== desired) source.setAttribute('srcset', desired); });
    }
    for (const input of this.root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder],textarea[placeholder]')) {
      if (input.closest('[id^="memory-post-"]')) continue;
      const key = 't_' + hash(this.path(input) + '/placeholder'); input.dataset.weddingPlaceholder = key;
      const applied = this.appliedPlaceholders.get(input);
      if (!this.placeholders.has(input) || applied === undefined || input.placeholder !== applied) this.placeholders.set(input, input.placeholder);
      const override = design.texts[key];
      const next = override ?? this.placeholders.get(input)!;
      if (override !== undefined) this.appliedPlaceholders.set(input, next); else this.appliedPlaceholders.delete(input);
      if (input.placeholder !== next) input.placeholder = next;
    }
    for (const node of this.originals.keys()) if (!this.root.contains(node)) this.originals.delete(node);
    for (const image of this.pictures.keys()) if (!this.root.contains(image)) this.pictures.delete(image);
    for (const input of this.placeholders.keys()) if (!this.root.contains(input)) this.placeholders.delete(input);
  }
  textAt(event: MouseEvent): Text | null {
    const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
    const node = doc.caretRangeFromPoint?.(event.clientX, event.clientY)?.startContainer;
    if (node?.nodeType === Node.TEXT_NODE && this.root.contains(node) && this.editable(node as Text)) return node as Text;
    const target = event.target as Element;
    if (target.closest(excluded)) return null;
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (this.editable(walker.currentNode as Text)) return walker.currentNode as Text;
    return null;
  }
  destroy() { this.apply(emptyPage()); this.layout.destroy(); this.observer.disconnect(); cancelAnimationFrame(this.frame); this.root.removeAttribute('data-wedding-editing'); }
}
export function pageDesignCss(page: string, styles: PageDesign['styles']): string {
  const root = `[data-wedding-edit-page="${page}"]`;
  return Object.entries(styles).map(([key, values]) => {
    const selector = key === 'page' ? root : `${root} [data-wedding-region="${key}"]`;
    const pageBgVars = key === 'page' && values.background ? `--paper:${values.background};--bg:${values.background};--pf-bg:${values.background};` : '';
    return `${values.background ? `${selector}{${pageBgVars}background-color:${values.background}!important;background-image:none!important;}` : ''}${values.text ? `${selector},${selector} :is(h1,h2,h3,h4,p,span,strong,small,em,label,li,a,th,td){color:${values.text}!important;}` : ''}${values.button ? `${selector} :is(button,.hero-cta,.primary-button,[class*="btn"],[role="button"]){background-color:${values.button}!important;border-color:${values.button}!important;}` : ''}${values.buttonText ? `${selector} :is(button,.hero-cta,.primary-button,[class*="btn"],[role="button"]),${selector} :is(button,.hero-cta,[class*="btn"]) *{color:${values.buttonText}!important;}` : ''}`;
  }).join('\n');
}
