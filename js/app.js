import { $, $$, h, raw, render, icon, toast, sheet, menu, promptSheet, download, pickFiles, applyTheme, segmented, isTyping, registerServiceWorker } from './ui.js';
import { openDb } from './idb.js';
import { uid, clamp, prettyDate, toKey } from './dates.js';
import { COLORS, HIGHLIGHTS, NOTES, BOXES, LINE, isLine, color, paths, bounds, union, overlaps, within, ends, hit, shift, stretch, without, copies, reorder, simplify, snap, clean, arrange, whole, layout, textColor, toSvg } from './shapes.js';
import { TEMPLATES, welcome } from './templates.js';
import { setupTour, tourRow } from './tour.js';
import { TOUR } from './steps.js';

const db = openDb('wallspace', ['boards', 'images']);
const app = $('#app');
const boards = new Map(); let board = null; let items = [];
let undo = []; let redo = []; let layers = []; let active = '';
let tool = 'select'; let sel = new Set(); const cam = { x: 0, y: 0, z: 1 };
const style = { c: 'ink', w: 4, hi: 'yellow', hw: 22, sw: 3, fill: 'none', bg: 'yellow', size: 28 };
const prefs = { theme: 'auto', grid: 'dots', shape: 'rect', ...JSON.parse(localStorage['wallspace.prefs'] || '{}') };
const setPref = (k, v) => { prefs[k] = v; try { localStorage['wallspace.prefs'] = JSON.stringify(prefs); } catch { /* only preferences */ } };
const isDark = () => document.documentElement.dataset.theme === 'dark';
let index = new Map(); const find = (id) => index.get(id);
const reindex = () => { index = new Map(items.map((i) => [i.id, i])); };
const layerOf = (i) => layers.find((l) => l.id === i.layer); const visible = (i) => !layerOf(i)?.hidden; const usable = (i) => { const l = layerOf(i); return !l?.hidden && !l?.locked; };
const picked = () => items.filter((i) => sel.has(i.id));

/* ---------- Words ---------- */
const FONT = '"Shantell", "Comic Sans MS", cursive, sans-serif';
const ruler = document.createElement('canvas').getContext('2d'); const widths = new Map();
/** Measured once at 100px and scaled, so text wraps the same at every zoom. */
function measure(t, size) { let w = widths.get(t); if (w === undefined) { ruler.font = `450 100px ${FONT}`; w = ruler.measureText(t).width; if (widths.size > 5000) widths.clear(); widths.set(t, w); } return (w * size) / 100; }
const sized = (i) => { if (i.t !== 'text') return i; const l = layout(i, measure); return { ...i, w: i.fixed ? i.w : Math.max(8, ...l.lines.map((t) => measure(t, i.size))), h: l.lines.length * i.size * LINE }; };

/* ---------- Drawing ---------- */
let base; let live; let W = 0; let H = 0; let ratio = 1; let paint = 0; let gesture = null; let editing = null;
let cache = new WeakMap(); const pictures = new Map();
function picture(id) { if (!pictures.has(id)) { const img = new Image(); pictures.set(id, img); db.get('images', id).then((b) => { if (b) { img.onload = () => draw(); img.src = URL.createObjectURL(b); } }); } return pictures.get(id); }
function drawItem(g, i, dark, look = find) {
  if (i.t === 'img') { const p = picture(i.src); if (p.complete && p.naturalWidth) g.drawImage(p, i.x, i.y, i.w, i.h); else { g.fillStyle = dark ? '#3A464A' : '#E6EAEB'; g.fillRect(i.x, i.y, i.w, i.h); } return; }
  let c = cache.get(i); const stuck = isLine(i) && (i.a.on || i.b.on);
  if (!c || c.dark !== dark || stuck) { c = { dark, list: paths(i, dark, look).map((p) => ({ ...p, path: new Path2D(p.d) })), words: isLine(i) || i.pts ? null : layout(i, measure) }; cache.set(i, c); }
  if (i.t === 'note') { g.save(); g.shadowColor = 'rgba(20,30,35,.28)'; g.shadowBlur = 9 * cam.z * ratio; g.shadowOffsetY = 4 * cam.z * ratio; g.fillStyle = c.list[0].fill; g.fill(c.list[0].path); g.restore(); }
  else for (const p of c.list) { g.globalAlpha = p.alpha || 1; if (p.fill) { g.fillStyle = p.fill; g.fill(p.path); } if (p.stroke) { g.strokeStyle = p.stroke; g.lineWidth = p.w; g.stroke(p.path); } g.globalAlpha = 1; }
  if (c.words && editing?.id !== i.id) { const l = c.words; g.font = `450 ${l.size}px ${FONT}`; g.fillStyle = textColor(i, dark); g.textAlign = l.align; g.textBaseline = 'alphabetic'; l.lines.forEach((t, n) => g.fillText(t, l.align === 'center' ? l.x + l.width / 2 : l.x, l.y + (n + 0.86) * l.size * LINE - l.size * 0.08)); }
}
const start = (c) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(cam.z * ratio, 0, 0, cam.z * ratio, cam.x * ratio, cam.y * ratio); g.lineCap = g.lineJoin = 'round'; return g; };
const draw = (which = 3) => { if (!paint) requestAnimationFrame(frame); paint |= which; };
function frame() {
  const what = paint; paint = 0; if (!base?.isConnected) return; const css = getComputedStyle(document.documentElement); const dark = isDark();
  if (what & 1) {
    const g = start(base); const view = { x: -cam.x / cam.z, y: -cam.y / cam.z, w: W / cam.z, h: H / cam.z };
    if (prefs.grid !== 'none') {
      let s = 32; while (s * cam.z < 18) s *= 4; g.fillStyle = g.strokeStyle = css.getPropertyValue('--dot'); const r = 1.3 / cam.z; g.lineWidth = 0.7 / cam.z; g.beginPath();
      for (let x = Math.floor(view.x / s) * s; x < view.x + view.w; x += s) { if (prefs.grid === 'lines') { g.moveTo(x, view.y); g.lineTo(x, view.y + view.h); } else for (let y = Math.floor(view.y / s) * s; y < view.y + view.h; y += s) g.rect(x - r, y - r, 2 * r, 2 * r); }
      if (prefs.grid === 'lines') { for (let y = Math.floor(view.y / s) * s; y < view.y + view.h; y += s) { g.moveTo(view.x, y); g.lineTo(view.x + view.w, y); } g.stroke(); } else g.fill();
    }
    const gone = gesture?.gone;
    for (const i of items) { if (gone?.has(i.id) || !visible(i)) continue; const b = bounds(i, find); if (overlaps({ x: b.x - 9, y: b.y - 9, w: b.w + 18, h: b.h + 18 }, view)) drawItem(g, i, dark); }
  }
  const g = start(live); const line = css.getPropertyValue('--sel').trim();
  if (gesture?.make) drawItem(g, gesture.make, dark);
  if (gesture?.target) { const t = bounds(gesture.target); g.strokeStyle = line; g.lineWidth = 3 / cam.z; g.strokeRect(t.x - 5, t.y - 5, t.w + 10, t.h + 10); }
  if (gesture?.guides) { g.strokeStyle = css.getPropertyValue('--danger').trim(); g.lineWidth = 1.2 / cam.z; g.beginPath(); for (const [a, b, c, d] of gesture.guides) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); }
  if (gesture?.rect) { const r = gesture.rect; g.fillStyle = line; g.globalAlpha = 0.1; g.fillRect(r.x, r.y, r.w, r.h); g.globalAlpha = 1; g.strokeStyle = line; g.lineWidth = 1.2 / cam.z; g.strokeRect(r.x, r.y, r.w, r.h); }
  if (sel.size && !editing) {
    const list = picked(); g.strokeStyle = line; g.lineWidth = 1.6 / cam.z; const all = selBox();
    if (list.length > 1) for (const i of list) { const b = bounds(i, find); g.globalAlpha = 0.5; g.strokeRect(b.x, b.y, b.w, b.h); g.globalAlpha = 1; }
    if (!(list.length === 1 && isLine(list[0]))) g.strokeRect(all.x, all.y, all.w, all.h);
    if (!gesture || gesture.kind === 'size') { const r = 5.5 / cam.z; for (const k of handles()) { g.fillStyle = css.getPropertyValue('--board'); g.beginPath(); if (k.end) g.arc(k.x, k.y, r * 1.2, 0, 7); else g.rect(k.x - r, k.y - r, 2 * r, 2 * r); g.fill(); g.stroke(); } }
  }
}
const selBox = () => { const b = union(picked().map((i) => bounds(i, find))); const m = 5 / cam.z; return { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }; };
function handles() {
  const list = picked(); if (!list.length) return [];
  if (list.length === 1 && isLine(list[0])) { const [a, b] = ends(list[0], find); return [{ end: 'a', x: a[0], y: a[1] }, { end: 'b', x: b[0], y: b[1] }]; }
  const b = selBox(); const out = [[0, 0], [1, 0], [1, 1], [0, 1]]; if (list.length === 1 && b.w * cam.z > 50 && b.h * cam.z > 34) { if (list[0].t === 'text') out.push([1, 0.5]); else if (list[0].t !== 'img') out.push([0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]); }
  return out.map(([u, v]) => ({ u, v, x: b.x + b.w * u, y: b.y + b.h * v }));
}
function resize() { const r = $('.board').getBoundingClientRect(); ratio = Math.min(3, devicePixelRatio || 1); W = r.width; H = r.height; for (const c of [base, live]) { c.width = Math.round(W * ratio); c.height = Math.round(H * ratio); } draw(); }
const toBoard = (x, y) => [(x - cam.x) / cam.z, (y - cam.y) / cam.z];
function zoomTo(z, x = W / 2, y = H / 2) { const n = clamp(z, 0.08, 6); cam.x = x - ((x - cam.x) * n) / cam.z; cam.y = y - ((y - cam.y) * n) / cam.z; cam.z = n; moved(); }
function moved() { draw(); const b = $('.zoom'); if (b) b.textContent = `${Math.round(cam.z * 100)}%`; if (editing) placeEditor(); clearTimeout(moved.t); moved.t = setTimeout(() => { if (board) { board.cam = { ...cam }; save(); } }, 700); }
function fit(list = items.filter(visible)) { if (!list.length) { Object.assign(cam, { x: W / 2 - 300, y: H / 2 - 200, z: 1 }); moved(); return; } const b = union(list.map((i) => bounds(i, find))); const top = 64; const low = 24; const z = clamp(Math.min((W - 60) / b.w, (H - top - low) / b.h), 0.08, 1.4); Object.assign(cam, { z, x: (W - b.w * z) / 2 - b.x * z, y: top + (H - top - low - b.h * z) / 2 - b.y * z }); moved(); }

/* ---------- Changes and saving ---------- */
function commit(next, nextLayers = layers) { if (next === items && nextLayers === layers) return; undo.push({ items, layers }); if (undo.length > 200) undo.shift(); redo = []; layers = nextLayers; if (!layers.some((l) => l.id === active)) active = layers.at(-1).id; items = arrange(next, layers, active); reindex(); changed(); }
function changed() { sel = new Set([...sel].filter((id) => index.has(id) && usable(index.get(id)))); board.items = items; board.layers = layers; board.active = active; board.updated = Date.now(); draw(); options(); buttons(); outlineText(); panel(); save(); }
function step(from, to) { if (!from.length) return; finishEdit(); to.push({ items, layers }); ({ items, layers } = from.pop()); if (!layers.some((l) => l.id === active)) active = layers.at(-1).id; reindex(); changed(); }
const buttons = () => { const u = $('[data-do=undo]'); if (u) { u.disabled = !undo.length; $('[data-do=redo]').disabled = !redo.length; } };
/** The words on the board, in reading order, for people who can't see the canvas. */
const outlineText = () => render($('#words'), h`${items.filter((i) => i.text && visible(i)).sort((a, b) => a.y - b.y || a.x - b.x).map((i) => h`<li>${i.text}</li>`)}`);
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 500); };
function thumb(list) {
  const c = document.createElement('canvas'); c.width = 480; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#FCFDFC'; g.fillRect(0, 0, 480, 300);
  if (list.length) { const b = union(list.map((i) => bounds(i, find))); const z = Math.min(440 / b.w, 260 / b.h, 1); const keep = cache; cache = new WeakMap(); g.setTransform(z, 0, 0, z, (480 - b.w * z) / 2 - b.x * z, (300 - b.h * z) / 2 - b.y * z); g.lineCap = g.lineJoin = 'round'; list.forEach((i) => drawItem(g, i, false)); cache = keep; }
  return c.toDataURL('image/jpeg', 0.8); // toBlob would wait for an idle moment and hold up the save
}
async function flush() { clearTimeout(saveT); saveT = null; const b = board; if (!b) return; try { b.thumb = thumb(b.items.filter(visible)); await db.put('boards', b.id, b); } catch { toast('Couldn’t save. The device may be out of space.', { timeout: 8000 }); } }

/* ---------- Tools ---------- */
const TOOLS = { v: 'select', h: 'hand', p: 'ink', m: 'hi', e: 'erase', r: 'rect', o: 'oval', d: 'diamond', l: 'line', a: 'arrow', t: 'text', n: 'note' };
const SHAPES = [['rect', 'Rectangle', 'square'], ['oval', 'Oval', 'circle'], ['diamond', 'Diamond', 'diamond'], ['line', 'Line', 'line']];
function pick(t) { finishEdit(); tool = t; if (SHAPES.some(([k]) => k === t)) setPref('shape', t); if (t !== 'select') sel.clear(); shelf(); options(); draw(2); live.style.cursor = { select: 'default', hand: 'grab', text: 'text' }[t] || 'crosshair'; }
const PEN = (c, on) => raw(`<svg viewBox="0 0 28 116" aria-hidden="true"><path d="M5 30h18v90H5z" fill="var(--barrel)" stroke="#23262B" stroke-width="1.6"/><path d="M5 66h18v14H5z" fill="${c}"/>${on ? `<path d="M7 30l3-13h8l3 13z" fill="#C9D1D3" stroke="#23262B" stroke-width="1.6"/><path d="M11 17l1-9q2-4 4 0l1 9z" fill="${c}"/>` : `<path d="M4 6q10-7 20 0v36H4z" fill="${c}" stroke="#23262B" stroke-width="1.6"/><path d="M20 12v24" stroke="#fff" stroke-opacity=".5" stroke-width="2.5"/>`}</svg>`);
function shelf() {
  const dark = isDark(); const press = (on) => raw(`aria-pressed="${on}"`); const s = SHAPES.find(([k]) => k === prefs.shape);
  render($('.shelf'), h`<button class="tool" data-tool="select" ${press(tool === 'select')} aria-label="Select" title="Select (V)">${icon('cursor')}</button><button class="tool big" data-tool="hand" ${press(tool === 'hand')} aria-label="Move the board" title="Move the board (H, or hold space)">${icon('hand')}</button><span class="sep"></span>
    <div class="pens">${Object.keys(COLORS).map((c) => { const on = tool === 'ink' && style.c === c; return h`<button data-pen="${c}" class="${style.c === c ? 'keep' : ''}" ${press(on)} aria-label="${c === 'ink' ? 'Black' : c[0].toUpperCase() + c.slice(1)} marker" title="Marker (P)">${PEN(color(c, dark), on)}</button>`; })}<button class="wide keep" data-tool="hi" ${press(tool === 'hi')} aria-label="Highlighter" title="Highlighter (M)">${PEN(HIGHLIGHTS[style.hi], tool === 'hi')}</button><button class="wide keep" data-tool="erase" ${press(tool === 'erase')} aria-label="Eraser" title="Eraser (E)"><svg viewBox="0 0 40 116" aria-hidden="true"><rect x="3" y="24" width="34" height="80" rx="4" fill="#4E6E8E" stroke="#23262B" stroke-width="1.6"/><rect x="3" y="24" width="34" height="17" rx="4" fill="#D9D2C5" stroke="#23262B" stroke-width="1.6"/></svg></button></div><span class="sep"></span>
    <button class="tool" data-do="shapes" ${press(SHAPES.some(([k]) => k === tool))} aria-label="Shapes" title="Shapes (R, O, D, L)">${icon(s[2])}</button><button class="tool" data-tool="arrow" ${press(tool === 'arrow')} aria-label="Arrow" title="Arrow (A)">${icon('arrow')}</button><button class="tool" data-tool="text" ${press(tool === 'text')} aria-label="Text" title="Text (T)">${icon('text')}</button><button class="pad" data-tool="note" ${press(tool === 'note')} aria-label="Sticky note" title="Sticky note (N)"></button><button class="tool big" data-do="image" aria-label="Picture" title="Picture">${icon('image')}</button>`);
}
/** The strip of choices: for the tool in hand, or for whatever is selected. */
function options() {
  const el = $('.opts'); if (!el) return; const list = picked(); const has = (...t) => (list.length ? list.some((i) => t.includes(i.t)) : t.includes(tool)); const now = (k, d) => (list.length ? (list.every((i) => i[k] === list.find((x) => x[k] !== undefined)?.[k] || i[k] === undefined) ? list.find((x) => x[k] !== undefined)?.[k] : null) : d); const p = (on) => raw(`aria-pressed="${on}"`); const groups = [];
  if (editing || (tool === 'select' && !list.length)) { render(el, ''); return; }
  if (has('rect', 'oval', 'diamond', 'line', 'arrow', 'text') || (has('ink') && (list.length || W < 760))) groups.push(Object.keys(COLORS).map((c) => h`<button data-set="c" data-v="${c}" ${p(now('c', style.c) === c)} aria-label="${c === 'ink' ? 'black' : c}"><i class="c" style="--c:${color(c, isDark())}"></i></button>`));
  if (has('hi')) groups.push(Object.entries(HIGHLIGHTS).map(([c, v]) => h`<button data-set="hi" data-v="${c}" ${p(now('c', style.hi) === c)} aria-label="${c}"><i class="c" style="--c:${v}"></i></button>`));
  if (has('note')) groups.push(Object.entries(NOTES).map(([c, v]) => h`<button data-set="bg" data-v="${c}" ${p(now('bg', style.bg) === c)} aria-label="${c} note"><i class="n" style="--c:${v}"></i></button>`));
  if (has('ink')) groups.push([[2, 'Fine'], [4, 'Medium'], [8, 'Broad'], [16, 'Thick']].map(([v, l]) => h`<button data-set="w" data-v="${v}" ${p(now('w', style.w) === v)} aria-label="${l}" title="${l}"><i class="w" style="--c:${Math.min(14, v * 0.9)}px"></i></button>`));
  if (has('rect', 'oval', 'diamond', 'line', 'arrow')) groups.push([[2, 'Thin'], [3, 'Medium'], [6, 'Thick']].map(([v, l]) => h`<button data-set="sw" data-v="${v}" ${p(now('sw', style.sw) === v)} aria-label="${l} line" title="${l}"><i class="w" style="--c:${v}px"></i></button>`));
  if (has('rect', 'oval', 'diamond')) groups.push([['none', 'No fill', 'transparent'], ['tint', 'Light fill', 'color-mix(in srgb, currentColor 22%, transparent)'], ['solid', 'Solid fill', 'currentColor']].map(([v, l, c]) => h`<button data-set="fill" data-v="${v}" ${p(now('fill', style.fill) === v)} aria-label="${l}" title="${l}"><i class="f" style="--c:${c}"></i></button>`));
  if (has('text')) groups.push([[18, 'S'], [28, 'M'], [44, 'L'], [72, 'XL']].map(([v, l]) => h`<button data-set="size" data-v="${v}" ${p(now('size', style.size) === v)} aria-label="Text size ${l}">${l}</button>`));
  if (list.length > 1) { const same = list[0].g && list.every((i) => i.g === list[0].g); groups.push(h`<button data-do="${same ? 'ungroup' : 'group'}" title="${same ? 'Ungroup (Ctrl Shift G)' : 'Group (Ctrl G)'}" ${p(same)} aria-label="Group">${icon('group')}</button>`); }
  if (list.length && layers.length > 1) groups.push(h`<button data-do="tolayer" aria-label="Move to a layer" title="Move to a layer">${icon('layers')}</button>`);
  if (list.length) groups.push([['dup', 'Duplicate', 'copy'], ['front', 'Bring to front', 'front'], ['back', 'Send to back', 'back'], ['del', 'Delete', 'trash']].map(([k, l, i]) => h`<button data-do="${k}" aria-label="${l}" title="${l}">${icon(i)}</button>`));
  render(el, groups.map((g, i) => h`${i ? h`<span class="sep"></span>` : ''}${g}`));
}
function setStyle(k, v) {
  const val = ['w', 'sw', 'size'].includes(k) ? Number(v) : v; style[k] = val;
  if (sel.size) commit(items.map((i) => { if (!sel.has(i.id)) return i; if (k === 'hi') return i.t === 'hi' ? { ...i, c: val } : i; if (k === 'c') return i.c !== undefined && i.t !== 'hi' ? { ...i, c: val } : i; if (k === 'w') return i.t === 'ink' ? { ...i, w: val } : i; if (k === 'size') return i.t === 'text' ? sized({ ...i, size: val }) : i; return i[k] !== undefined || (k === 'fill' && ['rect', 'oval', 'diamond'].includes(i.t)) ? { ...i, [k]: val } : i; }));
  shelf(); options();
}
const add = (i, choose = true) => { commit([...items, i]); if (choose) { tool = 'select'; sel = new Set([i.id]); shelf(); options(); live.style.cursor = 'default'; draw(2); } return i; };
const top = (p, tol = 6 / cam.z, ok = () => true) => { for (let k = items.length - 1; k >= 0; k--) if (ok(items[k]) && usable(items[k]) && hit(items[k], p, tol, find)) return items[k]; return null; };
const stick = (p, skip) => top(p, 8 / cam.z, (i) => ['rect', 'oval', 'diamond', 'note', 'img'].includes(i.t) && i.id !== skip) || items.findLast?.((i) => usable(i) && ['rect', 'oval', 'diamond'].includes(i.t) && i.w * i.h < (W * H) / cam.z ** 2 / 6 && within({ x: p[0], y: p[1], w: 0, h: 0 }, i)) || null;

/* ---------- Pointer ---------- */
const touches = new Map(); let pinch = null; let space = false; let penSeen = false;
const at = (e) => { const r = live.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function down(e) {
  if (e.button === 2) return; finishEdit(); live.focus({ preventScroll: true }); try { live.setPointerCapture(e.pointerId); } catch { /* a pointer that's already gone */ } const s = at(e); const p = toBoard(...s);
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch') { touches.set(e.pointerId, s); if (touches.size === 2) { gesture = null; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; draw(); return; } if (touches.size > 2) return; }
  const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5; const freehand = ['ink', 'hi', 'erase'].includes(tool);
  if (tool === 'hand' || space || e.button === 1 || (e.pointerType === 'touch' && penSeen && freehand)) { gesture = { kind: 'pan', s, x: cam.x, y: cam.y }; live.style.cursor = 'grabbing'; return; }
  if (tool !== 'select' && tool !== 'erase' && !usable({ layer: active })) { toast(`${layerOf({ layer: active }).name} is hidden or locked. Pick another layer to draw on.`); act.showlayers(); return; }
  if (tool === 'ink' || tool === 'hi') { gesture = { kind: 'ink', make: { id: uid(), t: tool, pts: [[...p, pressure]], c: tool === 'hi' ? style.hi : style.c, w: tool === 'hi' ? style.hw : style.w }, flat: e.pointerType !== 'pen' }; draw(2); return; }
  if (tool === 'erase') { gesture = { kind: 'erase', last: p, gone: new Set() }; rub(p); return; }
  if (tool === 'line' || tool === 'arrow') { const on = stick(p); gesture = { kind: 'line', make: { id: uid(), t: tool, a: { x: p[0], y: p[1], ...(on ? { on: on.id } : {}) }, b: { x: p[0], y: p[1] }, c: style.c, sw: style.sw } }; return; }
  if (['rect', 'oval', 'diamond'].includes(tool)) { gesture = { kind: 'box', p, make: { id: uid(), t: tool, x: p[0], y: p[1], w: 1, h: 1, c: style.c, sw: style.sw, fill: style.fill, text: '' } }; return; }
  if (tool === 'text' || tool === 'note') { e.preventDefault(); if (e.pointerType === 'touch') gesture = { kind: 'tap', p }; else place(p); return; } // a finger places on the way up, which also opens the keyboard
  const k = handles().find((q) => Math.hypot(q.x - p[0], q.y - p[1]) * cam.z < (e.pointerType === 'touch' ? 20 : 10));
  if (k?.end) { gesture = { kind: 'end', end: k.end, id: [...sel][0], from: items }; return; }
  if (k) { gesture = { kind: 'size', k, b: selBox(), from: items, m: 5 / cam.z }; return; }
  const i = top(p); const inside = !i && sel.size > 1 && within({ x: p[0], y: p[1], w: 0, h: 0 }, selBox());
  if (i || inside) { const had = i && sel.has(i.id); if (i && !had) { if (!e.shiftKey) sel.clear(); sel.add(i.id); sel = whole(items, sel); } gesture = { kind: 'move', p, from: items, i, had, shift: e.shiftKey, alt: e.altKey, box: null }; options(); draw(2); return; }
  if (!e.shiftKey) sel.clear(); gesture = { kind: 'lasso', p, keep: new Set(sel), rect: null }; options(); draw(2);
}
function move(e) {
  const s = at(e); if (touches.has(e.pointerId)) touches.set(e.pointerId, s);
  if (pinch && touches.size >= 2) { const [a, b] = [...touches.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; cam.x += m[0] - pinch.m[0]; cam.y += m[1] - pinch.m[1]; zoomTo((cam.z * d) / (pinch.d || 1), ...m); pinch = { d, m }; return; }
  const p = toBoard(...s); const g = gesture;
  if (!g) { if (tool === 'select' && e.pointerType === 'mouse') { const k = handles().find((q) => Math.hypot(q.x - p[0], q.y - p[1]) * cam.z < 10); live.style.cursor = k ? (k.end ? 'grab' : k.u === 0.5 ? 'ns-resize' : k.v === 0.5 ? 'ew-resize' : k.u === k.v ? 'nwse-resize' : 'nesw-resize') : top(p) ? 'move' : 'default'; } return; }
  if (g.kind === 'pan') { cam.x = g.x + s[0] - g.s[0]; cam.y = g.y + s[1] - g.s[1]; moved(); return; }
  if (g.kind === 'ink') { const seen = e.getCoalescedEvents?.() || []; for (const c of seen.length ? seen : [e]) { const q = toBoard(...at(c)); const l = g.make.pts.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) * cam.z < 1.2) continue; g.make.pts.push([...q, g.flat ? 0.5 : l[2] * 0.6 + (c.pressure || 0.5) * 0.4]); } if (e.shiftKey) g.make.pts = [g.make.pts[0], g.make.pts.at(-1)]; g.make = { ...g.make }; draw(2); return; }
  if (g.kind === 'erase') { rub(p); return; }
  if (g.kind === 'line') { const on = stick(p, null); g.target = on && on.id !== g.make.a.on ? on : null; let q = p; if (e.shiftKey) { const a = g.make.a; const t = (Math.round(Math.atan2(p[1] - a.y, p[0] - a.x) / (Math.PI / 12)) * Math.PI) / 12; const l = Math.hypot(p[0] - a.x, p[1] - a.y); q = [a.x + l * Math.cos(t), a.y + l * Math.sin(t)]; } g.make = { ...g.make, b: { x: q[0], y: q[1], ...(g.target ? { on: g.target.id } : {}) } }; draw(2); return; }
  if (g.kind === 'box') { let w = p[0] - g.p[0]; let q = p[1] - g.p[1]; if (e.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(q)); w = Math.sign(w || 1) * m; q = Math.sign(q || 1) * m; } g.make = { ...g.make, x: Math.min(g.p[0], g.p[0] + w), y: Math.min(g.p[1], g.p[1] + q), w: Math.max(1, Math.abs(w)), h: Math.max(1, Math.abs(q)) }; draw(2); return; }
  if (g.kind === 'end') { const me = g.from.find((i) => i.id === g.id); const other = me[g.end === 'a' ? 'b' : 'a']; const on = stick(p); g.target = on && on.id !== other.on ? on : null; items = g.from.map((i) => (i.id === g.id ? { ...i, [g.end]: { x: p[0], y: p[1], ...(g.target ? { on: g.target.id } : {}) } } : i)); reindex(); draw(); return; }
  if (g.kind === 'lasso') { g.rect = { x: Math.min(g.p[0], p[0]), y: Math.min(g.p[1], p[1]), w: Math.abs(p[0] - g.p[0]), h: Math.abs(p[1] - g.p[1]) }; sel = new Set(g.keep); for (const i of items) if (usable(i) && within(bounds(i, find), g.rect)) sel.add(i.id); sel = whole(items, sel); draw(2); return; }
  if (g.kind === 'move') {
    let dx = p[0] - g.p[0]; let dy = p[1] - g.p[1]; if (!g.on && Math.hypot(dx, dy) * cam.z < 4) return;
    if (!g.on) { g.on = true; if (g.alt) { const c = copies(g.from.filter((i) => sel.has(i.id)), uid); sel = new Set(c.map((i) => i.id)); g.from0 = g.from; g.from = [...g.from, ...c]; } const look = (id) => g.from.find((i) => i.id === id); g.box = union(g.from.filter((i) => sel.has(i.id)).map((i) => bounds(i, look))); const view = { x: -cam.x / cam.z, y: -cam.y / cam.z, w: W / cam.z, h: H / cam.z }; g.others = g.from.filter((i) => !sel.has(i.id) && BOXES.includes(i.t)).map((i) => bounds(i)).filter((b) => overlaps(b, view)); }
    if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } const n = e.ctrlKey || e.metaKey ? { dx: 0, dy: 0, guides: [] } : snap({ ...g.box, x: g.box.x + dx, y: g.box.y + dy }, g.others, 6 / cam.z); g.guides = n.guides; dx += n.dx; dy += n.dy;
    items = g.from.map((i) => { if (!sel.has(i.id)) return i; const m = shift(i, dx, dy); if (!isLine(i)) return m; const [a, b] = ends(i, (id) => g.from.find((x) => x.id === id)); const loose = (en, q) => (en.on && !sel.has(en.on) ? { x: q[0] + dx, y: q[1] + dy } : en); return sel.size === 1 || !((i.a.on && !sel.has(i.a.on)) || (i.b.on && !sel.has(i.b.on))) ? { ...m, a: loose(m.a, a), b: loose(m.b, b) } : { ...m, a: i.a.on && !sel.has(i.a.on) ? i.a : m.a, b: i.b.on && !sel.has(i.b.on) ? i.b : m.b }; }); reindex(); draw(); return;
  }
  if (g.kind === 'size') {
    const { b, k, m } = g; const list = g.from.filter((i) => sel.has(i.id)); const b0 = { x: b.x + m, y: b.y + m, w: Math.max(1, b.w - 2 * m), h: Math.max(1, b.h - 2 * m) }; const dx = p[0] - k.x; const dy = p[1] - k.y;
    let x1 = b0.x; let y1 = b0.y; let x2 = b0.x + b0.w; let y2 = b0.y + b0.h; if (k.u === 0) x1 += dx; if (k.u === 1) x2 += dx; if (k.v === 0) y1 += dy; if (k.v === 1) y2 += dy; const least = 12 / cam.z; if (x2 - x1 < least) { if (k.u === 0) x1 = x2 - least; else x2 = x1 + least; } if (y2 - y1 < least) { if (k.v === 0) y1 = y2 - least; else y2 = y1 + least; }
    if (list.length === 1 && list[0].t === 'text' && k.v === 0.5) { items = g.from.map((i) => (sel.has(i.id) ? sized({ ...i, fixed: true, w: Math.max(i.size, x2 - x1) }) : i)); reindex(); draw(); return; }
    if (k.u !== 0.5 && k.v !== 0.5 && (e.shiftKey || list.length > 1 || ['text', 'img'].includes(list[0].t))) { const z = Math.max((x2 - x1) / b0.w, (y2 - y1) / b0.h); if (k.u === 0) x1 = x2 - b0.w * z; else x2 = x1 + b0.w * z; if (k.v === 0) y1 = y2 - b0.h * z; else y2 = y1 + b0.h * z; }
    items = g.from.map((i) => (sel.has(i.id) ? stretch(i, b0, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }) : i)); reindex(); draw();
  }
}
function rub(p) { const g = gesture; const n = Math.max(1, Math.ceil((Math.hypot(p[0] - g.last[0], p[1] - g.last[1]) * cam.z) / 5)); for (let k = 0; k <= n; k++) { const q = [g.last[0] + ((p[0] - g.last[0]) * k) / n, g.last[1] + ((p[1] - g.last[1]) * k) / n]; for (const i of items) if (!g.gone.has(i.id) && usable(i) && !['note', 'img', 'text'].includes(i.t) && hit(i, q, 7 / cam.z, find, true)) g.gone.add(i.id); } g.last = p; draw(); }
function up(e) {
  touches.delete(e.pointerId); if (pinch) { if (touches.size < 2) pinch = null; return; }
  const g = gesture; gesture = null; if (!g) return;
  const settle = (from) => { const now = items; items = from; if (e.type === 'pointercancel') { reindex(); draw(); } else commit(now); };
  if (e.type === 'pointercancel' && !['move', 'size', 'end'].includes(g.kind)) { draw(); return; }
  if (g.kind === 'tap') place(g.p);
  else if (g.kind === 'pan') live.style.cursor = tool === 'hand' || space ? 'grab' : 'default';
  else if (g.kind === 'ink') { const pts = simplify(g.make.pts, 0.6 / cam.z).map((q) => q.map((v) => Math.round(v * 100) / 100)); commit([...items, { ...g.make, pts }]); }
  else if (g.kind === 'erase') { if (g.gone.size) commit(without(items, g.gone)); else draw(); }
  else if (g.kind === 'line') { const [a, b] = ends(g.make, find); if (Math.hypot(a[0] - b[0], a[1] - b[1]) * cam.z > 8) add(g.make); }
  else if (g.kind === 'box') { const m = g.make; add(m.w * cam.z < 6 && m.h * cam.z < 6 ? { ...m, x: g.p[0] - 85, y: g.p[1] - 50, w: 170, h: 100 } : m); }
  else if (g.kind === 'move') { if (g.on) settle(g.from0 || g.from); else if (g.had && g.shift) whole(items, new Set([g.i.id])).forEach((id) => sel.delete(id)); else if (g.had && sel.size > 1) sel = whole(items, new Set([g.i.id])); }
  else if (g.kind === 'size' || g.kind === 'end') { if (items !== g.from) settle(g.from); }
  options(); draw();
}
function wheel(e) { e.preventDefault(); const k = e.deltaMode ? 24 : 1; if (e.ctrlKey || e.metaKey) zoomTo(cam.z * Math.exp(-clamp(e.deltaY * k, -120, 120) * 0.006), ...at(e)); else { cam.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k; cam.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k; moved(); } }

/* ---------- Writing on things ---------- */
const editLayer = (id, fn) => commit(items, layers.map((l) => (l.id === id ? fn(l) : l)));
/** Layers, top one first. New things go on the marked one. */
function panel() {
  const el = $('.layers'); if (!el || el.hidden) return;
  render(el, h`<header><b>Layers</b><button class="icon-btn" data-do="addlayer" aria-label="Add a layer" title="Add a layer">${icon('plus')}</button><button class="icon-btn" data-do="layers" aria-label="Close layers">${icon('close')}</button></header>${[...layers].reverse().map((l) => h`<div class="${l.hidden ? 'off' : ''}"><button class="nm" data-do="uselayer" data-id="${l.id}" aria-pressed="${l.id === active}">${l.name}</button><button class="icon-btn" data-do="hide" data-id="${l.id}" aria-label="${l.hidden ? 'Show' : 'Hide'} ${l.name}" title="${l.hidden ? 'Show' : 'Hide'}">${icon(l.hidden ? 'eyeoff' : 'eye')}</button><button class="icon-btn" data-do="lock" data-id="${l.id}" aria-label="${l.locked ? 'Unlock' : 'Lock'} ${l.name}" title="${l.locked ? 'Unlock' : 'Lock'}">${icon(l.locked ? 'lock' : 'unlock')}</button><button class="icon-btn" data-do="layermore" data-id="${l.id}" aria-label="${l.name}, more">${icon('more')}</button></div>`)}`);
}
const canWrite = (i) => ['note', 'text', 'rect', 'oval', 'diamond'].includes(i?.t);
function place(p) { if (tool === 'text') { newText(p); return; } edit(add({ id: uid(), t: 'note', x: p[0] - 85, y: p[1] - 75, w: 170, h: 150, bg: style.bg, text: '' })); }
const newText = (p) => { const i = { id: uid(), t: 'text', x: p[0], y: p[1] - style.size * 0.6, w: 8, h: style.size * LINE, size: style.size, c: style.c, text: '' }; tool = 'select'; shelf(); live.style.cursor = 'default'; sel = new Set([i.id]); edit(i, true); };
function edit(i, fresh = false) {
  finishEdit(); const ta = document.createElement('textarea'); ta.className = 'editor'; ta.setAttribute('aria-label', 'Text'); ta.value = i.text || ''; editing = { id: i.id, item: { ...i, text: i.text || '' }, ta, fresh }; $('.board').append(ta);
  ta.addEventListener('input', () => { editing.item = sized({ ...editing.item, text: ta.value }); placeEditor(); }); ta.addEventListener('keydown', (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); finishEdit(); live.focus(); } }); ta.addEventListener('blur', () => { if (document.hasFocus()) finishEdit(); });
  placeEditor(); options(); draw(); ta.focus(); ta.select();
}
function placeEditor() {
  const { item: i, ta } = editing; const l = layout({ ...i, text: i.text || ' ' }, measure); const z = cam.z; const wide = i.t === 'text' && !i.fixed ? Math.max(i.w, i.size) + i.size : l.width;
  Object.assign(ta.style, { left: `${l.x * z + cam.x}px`, top: `${l.y * z + cam.y}px`, width: `${wide * z + 1}px`, height: `${(l.lines.length + 0.3) * l.size * LINE * z}px`, fontSize: `${l.size * z}px`, textAlign: l.align, color: textColor(i, isDark()), whiteSpace: i.t === 'text' && !i.fixed ? 'pre' : 'pre-wrap' });
}
function finishEdit() {
  if (!editing) return; const { item, ta, fresh, id } = editing; editing = null; ta.remove(); const old = index.get(id); const next = sized({ ...item, text: ta.value.trimEnd() }); cache.delete(old || {});
  if (fresh) { if (next.text) { commit([...items, next]); sel = new Set([id]); } else sel.clear(); } else if (old && item.t === 'text' && !next.text) commit(without(items, new Set([id]))); else if (old && (old.text || '') !== next.text) commit(items.map((i) => (i.id === id ? { ...i, text: next.text, ...(i.t === 'text' ? { w: next.w, h: next.h } : {}) } : i)));
  options(); draw();
}

/* ---------- Pictures, copying, files ---------- */
async function addPicture(file, p = toBoard(W / 2, H / 2)) {
  try { const b = await createImageBitmap(file); const k = Math.min(1, 1800 / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const blob = await toFile(c, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.88); const src = uid(); await db.put('images', src, blob); const z = Math.min(1, 420 / Math.max(c.width, c.height)); const w = c.width * z; const q = c.height * z; add({ id: uid(), t: 'img', x: p[0] - w / 2, y: p[1] - q / 2, w, h: q, src }); } catch { toast('That picture couldn’t be opened'); }
}
const dataUrl = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
const gather = async (list) => { const out = {}; for (const i of list) if (i.t === 'img' && !out[i.src]) { const b = await db.get('images', i.src); if (b) out[i.src] = await dataUrl(b); } return out; };
const fileName = (ext) => `${board.name.replace(/[\\/:*?"<>|]/g, '-')}.${ext}`;
const subject = () => (sel.size ? picked() : items.filter(visible));
/** canvas.toBlob waits for an idle moment, which can take seconds. This doesn't. */
const toFile = async (c, type, quality) => (await fetch(c.toDataURL(type, quality))).blob();
async function svgText(list, o = {}) { const buf = await (await fetch('fonts/shantell-sans-latin-wght-normal.woff2')).blob(); return toSvg(list, { measure, images: await gather(list), fontFace: `@font-face{font-family:Shantell;font-weight:300 800;src:url(${(await dataUrl(buf)).replace(/^data:[^;]*/, 'data:font/woff2')})}`, ...o }); }
async function png(list, clear) { const b = union(list.map((i) => bounds(i, find))); const m = 30; const z = Math.min(2, 8000 / Math.max(b.w + 60, b.h + 60)); const c = document.createElement('canvas'); c.width = Math.round((b.w + m * 2) * z); c.height = Math.round((b.h + m * 2) * z); const g = c.getContext('2d'); if (!clear) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.setTransform(z, 0, 0, z, (m - b.x) * z, (m - b.y) * z); g.lineCap = g.lineJoin = 'round'; list.forEach((i) => drawItem(g, i, false)); draw(); return toFile(c, 'image/png'); }
function exporting() {
  const list = subject(); if (!list.length) { toast('There’s nothing on the board to export'); return; } const some = sel.size > 0;
  const sh = sheet({ title: some ? 'Export the selection' : 'Export the board', body: h`<label class="row"><input type="checkbox" id="clear"> See-through background</label><div class="settings"><div class="setting"><div><b>PNG picture</b><p>For documents, chats and slides.</p></div><button class="btn small" data-x="png">Save PNG</button></div><div class="setting"><div><b>SVG drawing</b><p>Stays sharp at any size and can be edited elsewhere.</p></div><button class="btn small" data-x="svg">Save SVG</button></div><div class="setting"><div><b>Wallspace file</b><p>The whole board with its pictures, to open again here or on another device.</p></div><button class="btn small" data-x="file">Save file</button></div></div>` });
  sh.el.addEventListener('click', async (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; const clear = $('#clear', sh.el).checked; if (x === 'png') download(fileName('png'), await png(list, clear), 'image/png'); if (x === 'svg') download(fileName('svg'), await svgText(list, { background: clear ? '' : '#FFFFFF' }), 'image/svg+xml'); if (x === 'file') download(fileName('wallspace.json'), JSON.stringify({ app: 'wallspace', v: 1, name: board.name, layers, items, images: await gather(items) })); });
}
async function openFile() {
  const [file] = await pickFiles('.json,application/json'); if (!file) return;
  try { const d = JSON.parse(await file.text()); if (d.app !== 'wallspace' || !Array.isArray(d.items)) throw new Error(); const map = {}; for (const [k, u] of Object.entries(d.images || {})) { if (!/^data:image\/(png|jpeg);base64,/.test(u)) continue; map[k] = uid(); await db.put('images', map[k], await (await fetch(u)).blob()); } await newBoard(String(d.name || 'Opened board').slice(0, 80), clean(d.items).map((i) => (i.t === 'img' ? { ...i, src: map[i.src] } : i)), (Array.isArray(d.layers) ? d.layers : []).filter((l) => typeof l?.id === 'string' && l.id).map((l) => ({ id: l.id, name: String(l.name || 'Layer').slice(0, 40), hidden: Boolean(l.hidden), locked: Boolean(l.locked) }))); toast('Board opened'); } catch { toast('That isn’t a Wallspace file'); }
}

/* ---------- Boards ---------- */
async function open(id) {
  finishEdit(); if (board && saveT) await flush(); board = boards.get(id); layers = board.layers?.length ? board.layers : [{ id: uid(), name: 'Layer 1' }]; active = layers.some((l) => l.id === board.active) ? board.active : layers.at(-1).id; board.layers = layers; board.active = active; items = board.items = arrange(board.items, layers, active); undo = []; redo = []; sel.clear(); gesture = null; reindex(); tool = 'select';
  if (location.hash !== `#/b/${id}`) history.pushState(null, '', `#/b/${id}`); $('.name span').textContent = board.name; document.title = `${board.name}, Wallspace`; shelf(); options(); buttons(); outlineText(); panel(); if (board.cam) { Object.assign(cam, board.cam); moved(); } else fit();
}
async function newBoard(name, list = [], from = []) { const b = { id: uid(), name, items: list, layers: from, updated: Date.now(), cam: null }; boards.set(b.id, b); await db.put('boards', b.id, b); navigator.storage?.persist?.(); await open(b.id); save(); return b; }
async function boardsSheet() {
  finishEdit(); await flush(); const pic = (b) => (b.thumb ? h`<img src="${b.thumb}" alt="">` : '');
  const body = () => h`<div class="tpl">${TEMPLATES.map(([n], i) => h`<button class="btn small" data-new="${i}">${i ? '' : icon('plus')}${n}</button>`)}<button class="btn small quiet" data-new="file">Open a file</button></div><div class="boards">${[...boards.values()].sort((a, b) => b.updated - a.updated).map((b) => h`<div class="bd" data-now="${b === board}"><button data-open="${b.id}" aria-label="Open ${b.name}">${pic(b)}</button><div class="cap"><b>${b.name}</b><button class="icon-btn" data-more="${b.id}" aria-label="${b.name}, more">${icon('more')}</button></div><small class="muted">${prettyDate(toKey(new Date(b.updated)))}</small></div>`)}</div>`;
  const sh = sheet({ title: 'Boards', className: 'wide', body: body() });
  sh.el.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.open) { sh.close(); open(d.open); }
    if (d.new === 'file') { sh.close(); openFile(); } else if (d.new) { const [n, make] = TEMPLATES[d.new]; sh.close(); newBoard(n === 'Blank' ? 'New board' : n, make().map(sized)); }
    if (d.more) { const b = boards.get(d.more); menu(t, [{ label: 'Rename', icon: 'edit', run: () => { sh.close(); rename(b); } }, { label: 'Duplicate', icon: 'copy', run: () => { sh.close(); newBoard(`${b.name} copy`, copies(b.items, uid), b.layers); } }, { label: 'Delete', icon: 'trash', danger: true, run: async () => { sh.close(); boards.delete(b.id); await db.del('boards', b.id); if (b === board) { board = null; clearTimeout(saveT); saveT = null; const next = [...boards.values()].sort((x, y) => y.updated - x.updated)[0]; if (next) await open(next.id); else await newBoard('New board'); } toast(`${b.name} deleted`, { action: 'Undo', onAction: async () => { boards.set(b.id, b); await db.put('boards', b.id, b); open(b.id); } }); } }]); }
  });
}
async function rename(b = board) { const v = await promptSheet({ title: 'Rename board', label: 'Name', value: b.name }); if (!v) return; b.name = v; await db.put('boards', b.id, b); if (b === board) { $('.name span').textContent = v; document.title = `${v}, Wallspace`; } }
function settings() {
  const K = [['Select', 'V'], ['Move the board', 'H or space'], ['Marker', 'P'], ['Highlighter', 'M'], ['Eraser', 'E'], ['Rectangle, oval, diamond', 'R O D'], ['Line, arrow', 'L A'], ['Text, sticky note', 'T N'], ['Undo, redo', 'Ctrl Z, Shift Z'], ['Duplicate', 'Ctrl D'], ['Group, ungroup', 'Ctrl G, Shift G'], ['Everything', 'Ctrl A'], ['Front, back', '] ['], ['Zoom', '+ -'], ['Fit, actual size', '1 0'], ['Straight or square', 'hold Shift'], ['Copy while dragging', 'hold Alt']];
  const sh = sheet({ title: 'Settings', className: 'wide', body: h`<div class="settings">${tourRow}<div class="setting"><b>Theme</b>${segmented('theme', prefs.theme, [['auto', 'Auto'], ['light', 'Whiteboard'], ['dark', 'Blackboard']])}</div><div class="setting"><b>Background</b>${segmented('grid', prefs.grid, [['dots', 'Dots'], ['lines', 'Squares'], ['none', 'Plain']])}</div></div><h3>Shortcuts</h3><div class="keys">${K.map(([a, b]) => h`<div>${a}<kbd>${b}</kbd></div>`)}</div><p class="muted">Boards are kept in this browser only. Export a Wallspace file to back one up or move it.</p>` });
  sh.el.addEventListener('click', (e) => { const b = e.target.closest('[data-seg]'); if (!b) return; setPref(b.dataset.seg, b.dataset.value); $$(`[data-seg=${b.dataset.seg}]`, sh.el).forEach((y) => y.setAttribute('aria-pressed', y === b)); applyTheme(prefs.theme); shelf(); options(); draw(); });
}

/* ---------- Events ---------- */
const act = {
  boards: boardsSheet, settings, export: exporting, undo: () => step(undo, redo), redo: () => step(redo, undo), image: async () => { for (const f of await pickFiles('image/*', { multiple: true })) await addPicture(f); },
  shapes: (t) => menu(t, SHAPES.map(([k, l, i]) => ({ label: l, icon: i, run: () => pick(k) }))), zoom: (t) => menu(t, [{ label: 'Fit everything', icon: 'fit', run: () => fit() }, { label: 'Actual size', icon: 'search', run: () => zoomTo(1) }, { label: 'Zoom in', icon: 'plus', run: () => zoomTo(cam.z * 1.25) }, { label: 'Zoom out', icon: 'minus', run: () => zoomTo(cam.z / 1.25) }]),
  more: (t) => menu(t, [{ label: 'Layers', icon: 'layers', run: () => act.layers() }, { label: 'Export', icon: 'download', run: exporting }, { label: 'Add a picture', icon: 'image', run: () => act.image() }, { label: 'Rename board', icon: 'edit', run: () => rename() }, { label: 'Clear the board', icon: 'trash', danger: true, run: () => { if (!items.length) return; commit([]); toast('Board cleared', { action: 'Undo', onAction: act.undo }); } }, { label: 'Settings and shortcuts', icon: 'gear', run: settings }]),
  group: () => { if (sel.size < 2) return; const g = uid(); commit(items.map((i) => (sel.has(i.id) ? { ...i, g } : i))); }, ungroup: () => { if (picked().some((i) => i.g)) commit(items.map((i) => { if (!sel.has(i.id) || !i.g) return i; const { g, ...r } = i; return r; })); },
  showlayers: () => { $('.layers').hidden = false; panel(); }, layers: () => { const el = $('.layers'); el.hidden = !el.hidden; panel(); }, addlayer: () => { const l = { id: uid(), name: `Layer ${layers.length + 1}` }; active = l.id; commit(items, [...layers, l]); },
  uselayer: (t) => { active = t.dataset.id; board.active = active; panel(); save(); if (!usable({ layer: active })) toast('This layer is hidden or locked'); }, hide: (t) => editLayer(t.dataset.id, (l) => ({ ...l, hidden: !l.hidden })), lock: (t) => editLayer(t.dataset.id, (l) => ({ ...l, locked: !l.locked })),
  tolayer: (t) => menu(t, [...layers].reverse().map((l) => ({ label: l.name, icon: 'layers', run: () => { active = l.id; commit(items.map((i) => (sel.has(i.id) ? { ...i, layer: l.id } : i))); } }))),
  layermore: (t) => { const n = layers.findIndex((l) => l.id === t.dataset.id); const l = layers[n]; const swap = (m) => { const a = [...layers]; [a[n], a[m]] = [a[m], a[n]]; commit(items, a); }; menu(t, [{ label: 'Rename', icon: 'edit', run: async () => { const v = await promptSheet({ title: 'Rename layer', label: 'Name', value: l.name }); if (v) editLayer(l.id, (x) => ({ ...x, name: v })); } }, ...(n < layers.length - 1 ? [{ label: 'Move up', icon: 'up', run: () => swap(n + 1) }] : []), ...(n ? [{ label: 'Move down', icon: 'down', run: () => swap(n - 1) }] : []), ...(layers.length > 1 ? [{ label: 'Delete with everything on it', icon: 'trash', danger: true, run: () => { commit(without(items, new Set(items.filter((i) => i.layer === l.id).map((i) => i.id))), layers.filter((x) => x !== l)); toast(`${l.name} deleted`, { action: 'Undo', onAction: act.undo }); } }] : [])]); },
  del: () => { if (sel.size) commit(without(items, sel)); }, dup: () => { const c = copies(picked(), uid, 24, 24); if (!c.length) return; commit([...items, ...c]); sel = new Set(c.map((i) => i.id)); options(); draw(2); }, front: () => sel.size && commit(reorder(items, sel, true)), back: () => sel.size && commit(reorder(items, sel, false)),
};
render(app, h`<div class="wall"><main class="board"><canvas aria-hidden="true"></canvas><canvas tabindex="0" role="application" aria-label="Whiteboard. The words on it are listed after this." aria-describedby="words"></canvas><div class="bar l"><button class="name" data-do="boards" aria-label="Boards" title="Boards"><span></span>${icon('down')}</button></div><div class="bar r"><button class="icon-btn" data-do="undo" aria-label="Undo" title="Undo">${icon('undo')}</button><button class="icon-btn" data-do="redo" aria-label="Redo" title="Redo">${icon('redo')}</button><button class="zoom" data-do="zoom" aria-label="Zoom">100%</button><button class="icon-btn big" data-do="layers" aria-label="Layers" title="Layers">${icon('layers')}</button><button class="icon-btn" data-do="more" aria-label="More" title="More">${icon('more')}</button></div><div class="opts" role="toolbar" aria-label="Style"></div><section class="layers" aria-label="Layers" hidden></section></main><footer class="shelf" role="toolbar" aria-label="Tools"></footer><ul class="vh" id="words" aria-label="Words on the board"></ul></div>`);
[base, live] = $$('.board canvas');
live.addEventListener('pointerdown', down); live.addEventListener('mousedown', (e) => { if (editing) e.preventDefault(); }); // keep the new text box focused
 live.addEventListener('pointermove', move); live.addEventListener('pointerup', up); live.addEventListener('pointercancel', up); live.addEventListener('wheel', wheel, { passive: false }); live.addEventListener('contextmenu', (e) => e.preventDefault());
live.addEventListener('dblclick', (e) => { if (tool !== 'select') return; const p = toBoard(...at(e)); const i = top(p) || items.findLast((x) => canWrite(x) && usable(x) && within({ x: p[0], y: p[1], w: 0, h: 0 }, x)); if (canWrite(i)) { sel = new Set([i.id]); edit(i); } else if (!i) newText(p); });
app.addEventListener('pointerdown', (e) => { if (editing && e.target.closest('button')) finishEdit(); });
app.addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset; if (d.do) act[d.do](t); if (d.tool) pick(d.tool); if (d.pen) { style.c = d.pen; pick('ink'); } if (d.set) setStyle(d.set, d.v); });
document.addEventListener('keydown', (e) => {
  if (isTyping(e) || $('dialog[open]') || !board) return; const cmd = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
  if (cmd) { const f = { z: e.shiftKey ? act.redo : act.undo, y: act.redo, d: act.dup, a: () => { tool = 'select'; sel = new Set(items.filter(usable).map((i) => i.id)); shelf(); options(); draw(2); }, g: e.shiftKey ? act.ungroup : act.group, '=': () => zoomTo(cam.z * 1.25), '-': () => zoomTo(cam.z / 1.25), 0: () => zoomTo(1) }[k]; if (f) { e.preventDefault(); f(); } return; }
  if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); if (!space) { space = true; live.style.cursor = 'grab'; } return; }
  const n = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (n && !e.target.closest?.('.shelf, .opts')) { e.preventDefault(); const q = e.shiftKey ? 20 : 2; if (sel.size) commit(items.map((i) => (sel.has(i.id) ? shift(i, n[0] * q, n[1] * q) : i))); else { cam.x -= n[0] * 60; cam.y -= n[1] * 60; moved(); } return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act.del(); return; } if (e.key === 'Escape') { if (sel.size) { sel.clear(); options(); draw(2); } else pick('select'); return; }
  if (e.key === 'Enter' && sel.size === 1 && canWrite(picked()[0]) && !e.target.closest?.('button')) { e.preventDefault(); edit(picked()[0]); return; }
  const f = { ']': act.front, '[': act.back, '+': () => zoomTo(cam.z * 1.25), '=': () => zoomTo(cam.z * 1.25), '-': () => zoomTo(cam.z / 1.25), 0: () => zoomTo(1), 1: () => fit(), '?': settings }[k]; if (f) f(); else if (TOOLS[k] && !e.altKey) { e.preventDefault(); pick(TOOLS[k]); }
});
document.addEventListener('keyup', (e) => { if (e.key === ' ') { space = false; live.style.cursor = tool === 'hand' ? 'grab' : 'default'; } });
const MARK = 'wallspace-items:';
for (const type of ['copy', 'cut']) document.addEventListener(type, (e) => { if (isTyping(e) || !sel.size || $('dialog[open]')) return; e.preventDefault(); e.clipboardData.setData('text/plain', MARK + JSON.stringify(picked().map((i) => { if (!isLine(i)) return i; const [a, b] = ends(i, find); return { ...i, a: { ...i.a, x: a[0], y: a[1] }, b: { ...i.b, x: b[0], y: b[1] } }; }))); if (type === 'cut') act.del(); });
document.addEventListener('paste', async (e) => {
  if (isTyping(e) || $('dialog[open]')) return; const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/')); const t = e.clipboardData.getData('text/plain'); if (files.length) { e.preventDefault(); for (const f of files) await addPicture(f); return; } if (!t.trim()) return; e.preventDefault(); const [cx, cy] = toBoard(W / 2, H / 2);
  if (t.startsWith(MARK)) { try { const list = clean(JSON.parse(t.slice(MARK.length))); if (!list.length) return; const b = union(list.map((i) => bounds(i))); const c = copies(list, uid, cx - b.x - b.w / 2, cy - b.y - b.h / 2); commit([...items, ...c]); sel = new Set(c.map((i) => i.id)); tool = 'select'; shelf(); options(); draw(); } catch { toast('That couldn’t be pasted'); } return; }
  add(t.length > 60 ? { id: uid(), t: 'note', x: cx - 110, y: cy - 100, w: 220, h: 200, bg: style.bg, text: t.trim().slice(0, 2000) } : sized({ id: uid(), t: 'text', x: cx - 60, y: cy, w: 8, h: 8, size: style.size, c: style.c, text: t.trim() }));
});
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', async (e) => { e.preventDefault(); for (const f of e.dataTransfer.files) if (f.type.startsWith('image/')) await addPicture(f, toBoard(...at(e))); });
new ResizeObserver(resize).observe($('.board'));
document.addEventListener('visibilitychange', () => { if (document.hidden) { finishEdit(); if (saveT) flush(); } }); addEventListener('pagehide', () => { if (saveT) flush(); });
addEventListener('popstate', () => { $$('dialog[open]').forEach((d) => d.close()); const b = location.hash.split('/')[2]; if (boards.has(b) && boards.get(b) !== board) open(b); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(prefs.theme); shelf(); options(); draw(); });
document.fonts.load(`450 20px "Shantell"`).then(() => { widths.clear(); cache = new WeakMap(); draw(); });

applyTheme(prefs.theme); resize();
try { for (const b of await db.all('boards')) boards.set(b.id, b); } catch { toast('This browser is blocking storage, so boards won’t be kept.', { timeout: 9000 }); }
await document.fonts.load(`450 20px "Shantell"`).catch(() => {}); widths.clear();
{
  const want = location.hash.split('/'); const recent = [...boards.values()].sort((a, b) => b.updated - a.updated)[0];
  if (want[1] === 'new') await newBoard('New board'); else if (boards.has(want[2])) await open(want[2]); else if (recent) await open(recent.id); else { await newBoard('Lake weekend', welcome().map(sized)); if (W < 600) { Object.assign(cam, { z: 0.78, x: -22, y: 34 }); moved(); } }
  // Pictures no board uses any more, left behind by deletes that could have been undone.
  const used = new Set([...boards.values()].flatMap((b) => b.items.filter((i) => i.t === 'img').map((i) => i.src))); for (const k of await db.keys('images')) if (!used.has(k)) db.del('images', k);
}
setupTour(TOUR);
registerServiceWorker();
