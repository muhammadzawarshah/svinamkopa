'use client';
import { ArrowDown, ArrowUp, GripVertical, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { orderedItems, type LayoutGroup } from '@/lib/page-layout';
import type { PageDesign } from '@/lib/page-design';
type Props = { groups: LayoutGroup[]; layout: PageDesign['layout']; busy: boolean; onMove: (group: LayoutGroup, source: string, target: string) => void; onReset: (group: LayoutGroup) => void; onClose: () => void };
const MIME = 'application/x-wedding-layout';
export function PageLayoutEditor({ groups, layout, busy, onMove, onReset, onClose }: Props) {
  const [active, setActive] = useState('');
  const [dragged, setDragged] = useState<string | null>(null);
  const [handles, setHandles] = useState<Array<{ key: string; left: number; top: number }>>([]);
  const dropTarget = useRef<string | null>(null);
  const source = useRef<string | null>(null);
  const group = groups.find(group => group.key === active) ?? groups[0];
  useEffect(() => {
    if (!group) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
        const positions = group.items.flatMap(item => {
          if (!item.element.isConnected) return [];
          const r = item.element.getBoundingClientRect();
          return r.width && r.height && r.bottom > 78 && r.top < innerHeight ? [{ key: item.key, left: Math.max(8, Math.min(innerWidth - 170, r.left + 8)), top: Math.max(78, r.top + 6) }] : [];
        });
        setHandles(previous => JSON.stringify(previous) === JSON.stringify(positions) ? previous : positions);
      });
    };
    update(); window.addEventListener('scroll', update, true); window.addEventListener('resize', update);
    const observer = new ResizeObserver(update); observer.observe(group.parent);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [group, layout]);
  useEffect(() => {
    if (!group || busy) return;
    const root = group.parent.closest<HTMLElement>('[data-wedding-edit-page]'); if (!root) return;
    const clear = () => group.items.forEach(item => item.element.removeAttribute('data-wedding-drop-target'));
    const targetAt = (target: EventTarget | null) => target instanceof Element ? group.items.find(item => item.element.contains(target)) : undefined;
    const payload = (event: globalThis.DragEvent): string | null => {
      try { const value = JSON.parse(event.dataTransfer?.getData(MIME) || '{}'); return value.group === group.key && group.items.some(item => item.key === value.key) ? value.key : null; } catch { return null; }
    };
    const over = (event: globalThis.DragEvent) => {
      if (!event.dataTransfer?.types.includes(MIME)) return;
      const target = targetAt(event.target); if (!target) return;
      event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'move';
      clear(); target.element.dataset.weddingDropTarget = 'true';
    };
    const drop = (event: globalThis.DragEvent) => {
      const from = payload(event), target = targetAt(event.target); clear();
      if (!from || !target) return;
      event.preventDefault(); event.stopPropagation(); onMove(group, from, target.key); setDragged(null); source.current = null;
    };
    root.addEventListener('dragover', over, true); root.addEventListener('drop', drop, true); window.addEventListener('dragend', clear);
    return () => { clear(); root.removeEventListener('dragover', over, true); root.removeEventListener('drop', drop, true); window.removeEventListener('dragend', clear); };
  }, [group, busy, onMove]);
  if (!group) return <section className="we-panel" aria-label="Arrange page"><header><strong>Layout</strong><button onClick={onClose} aria-label="Close layout"><X size={17}/></button></header><p>No movable blocks on this page yet.</p></section>;
  const items = orderedItems(group, layout);
  function begin(event: DragEvent, key: string) {
    if (busy) { event.preventDefault(); return; }
    source.current = key; setDragged(key); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData(MIME, JSON.stringify({ group: group.key, key }));
  }
  function finish() { source.current = null; dropTarget.current = null; setDragged(null); group.items.forEach(item => item.element.removeAttribute('data-wedding-drop-target')); }
  function touchStart(event: PointerEvent, key: string) {
    if (event.pointerType !== 'touch' || busy) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); source.current = key; setDragged(key);
  }
  function touchMove(event: PointerEvent) {
    if (event.pointerType !== 'touch' || !source.current) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const row = target?.closest<HTMLElement>('[data-layout-row]');
    const handle = target?.closest<HTMLElement>('[data-layout-handle]');
    dropTarget.current = row?.dataset.layoutRow ?? handle?.dataset.layoutHandle ?? group.items.find(item => target && item.element.contains(target))?.key ?? null;
    if (event.clientY > innerHeight - 55) window.scrollBy(0, 22); else if (event.clientY < 90) window.scrollBy(0, -22);
  }
  function touchEnd(event: PointerEvent) {
    if (event.pointerType !== 'touch') return;
    if (source.current && dropTarget.current) onMove(group, source.current, dropTarget.current); finish();
  }
  return <>
    <section className="we-panel we-layout-panel" aria-label="Arrange page"><header><strong>Arrange your page</strong><button type="button" onClick={onClose} aria-label="Close layout"><X size={17}/></button></header>
      <p className="we-hint">Drag a handle on the page, or reorder blocks below. Use the arrows on mobile or with your keyboard.</p>
      <label htmlFor="we-layout-group">Area</label><select id="we-layout-group" value={group.key} disabled={busy} onChange={event => { finish(); setActive(event.target.value); }}>{groups.map(group => <option key={group.key} value={group.key}>{group.label}</option>)}</select>
      <ol className="we-layout-list">{items.map((item, index) => <li key={item.key} data-layout-row={item.key} className={dragged === item.key ? 'is-dragging' : ''} draggable={!busy} onDragStart={event => begin(event, item.key)} onDragEnd={finish} onDragOver={event => { if (event.dataTransfer.types.includes(MIME)) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }} onDrop={event => { event.preventDefault(); event.stopPropagation(); try { const value = JSON.parse(event.dataTransfer.getData(MIME)); if (value.group === group.key) onMove(group, value.key, item.key); } catch { /* Ignore unrelated drops. */ } finish(); }}>
        <button type="button" className="we-drag-grip" aria-label={`Drag ${item.label}`} onPointerDown={event => touchStart(event, item.key)} onPointerMove={touchMove} onPointerUp={touchEnd} onPointerCancel={finish}><GripVertical size={16}/></button><span>{item.label}</span><button type="button" disabled={busy || index === 0} aria-label={`Move ${item.label} up`} onClick={() => onMove(group, item.key, items[index - 1].key)}><ArrowUp size={14}/></button><button type="button" disabled={busy || index === items.length - 1} aria-label={`Move ${item.label} down`} onClick={() => onMove(group, item.key, items[index + 1].key)}><ArrowDown size={14}/></button>
      </li>)}</ol>
      <button type="button" className="we-reset" disabled={busy || !layout?.[group.key]} onClick={() => onReset(group)}><RotateCcw size={13}/>Reset this order</button><p className="we-hint">Save changes to share this order with your wedding guests. Cancel discards your unsaved changes.</p>
    </section>
    {!busy && handles.map(handle => { const item = group.items.find(item => item.key === handle.key)!; return <button type="button" key={handle.key} className="we-page-drag" data-layout-handle={handle.key} style={{ left: handle.left, top: handle.top }} draggable onDragStart={event => begin(event, handle.key)} onDragEnd={finish} onDragOver={event => { if (event.dataTransfer.types.includes(MIME)) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }} onDrop={event => { event.preventDefault(); event.stopPropagation(); try { const value = JSON.parse(event.dataTransfer.getData(MIME)); if (value.group === group.key) onMove(group, value.key, handle.key); } catch { /* Ignore unrelated drops. */ } finish(); }} onPointerDown={event => touchStart(event, handle.key)} onPointerMove={touchMove} onPointerUp={touchEnd} onPointerCancel={finish} aria-label={`Drag on page: ${item.label}`}><GripVertical size={14}/><span>{item.label}</span></button>; })}
  </>;
}
