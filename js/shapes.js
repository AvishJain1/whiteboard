// What each thing on the board is, where it is, and how it's drawn. The same paths feed the canvas and the SVG export.
//   ink, hi        { pts: [[x, y, pressure]], c, w }
//   rect, oval, diamond { x, y, w, h, c, sw, fill, text }     note { x, y, w, h, bg, text }
//   line, arrow    { a: { x, y, on }, b: { x, y, on }, c, sw }   ("on" is the id of the thing an end is stuck to)
//   text           { x, y, w, h, size, c, text, fixed }       img { x, y, w, h, src }
export const COLORS = { ink: ['#23262B', '#F1F5F3'], blue: ['#1F5FBF', '#7DB4FF'], red: ['#D0342C', '#FF8A7D'], green: ['#1F8A4C', '#6FD698'], orange: ['#D96F0E', '#FFB366'], purple: ['#7A3FA0', '#CFA0F0'] };
export const HIGHLIGHTS = { yellow: '#FFD500', mint: '#4FE3A1', pink: '#FF7FB5', sky: '#5CC4FF' };
export const NOTES = { yellow: '#FFE27A', orange: '#FFC891', pink: '#FFB8CF', blue: '#A9DAFF', green: '#BDECB0', white: '#F3F5F4' };
export const BOXES = ['rect', 'oval', 'diamond', 'note', 'img', 'text'];
export const isLine = (i) => i.t === 'line' || i.t === 'arrow';
const isInk = (i) => i.t === 'ink' || i.t === 'hi';
export const color = (c, dark) => COLORS[c]?.[dark ? 1 : 0] || HIGHLIGHTS[c] || c;
const f = (n) => (Math.round(n * 100) / 100).toString();

function seeded(id) { let s = [...String(id)].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
/** Straight sides drawn by hand: each bows a touch, and corners are slightly soft. */
function polygon(p, r, rnd) {
  let d = '';
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]; const c = p[(i + 2) % p.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const len2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1; const k = Math.min(r, len / 3); const k2 = Math.min(r, len2 / 3);
    const s = [a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len]; const e = [b[0] - ((b[0] - a[0]) * k) / len, b[1] - ((b[1] - a[1]) * k) / len]; const n = [b[0] + ((c[0] - b[0]) * k2) / len2, b[1] + ((c[1] - b[1]) * k2) / len2];
    const bow = (rnd() - 0.5) * Math.min(5, len * 0.018); const m = [(s[0] + e[0]) / 2 - ((b[1] - a[1]) / len) * bow, (s[1] + e[1]) / 2 + ((b[0] - a[0]) / len) * bow];
    d += `${i ? '' : `M${f(s[0])} ${f(s[1])}`}Q${f(m[0])} ${f(m[1])} ${f(e[0])} ${f(e[1])}Q${f(b[0])} ${f(b[1])} ${f(n[0])} ${f(n[1])}`;
  });
  return `${d}Z`;
}
function ellipse(x, y, w, h, rnd) {
  const cx = x + w / 2; const cy = y + h / 2; const k = 0.5523; const j = () => 1 + (rnd() - 0.5) * 0.035; const [a, b, c, d] = [j(), j(), j(), j()]; const X = w / 2; const Y = h / 2;
  return `M${f(cx + X * a)} ${f(cy)}C${f(cx + X * a)} ${f(cy + Y * k)} ${f(cx + X * k)} ${f(cy + Y * b)} ${f(cx)} ${f(cy + Y * b)}S${f(cx - X * c)} ${f(cy + Y * k)} ${f(cx - X * c)} ${f(cy)}S${f(cx - X * k)} ${f(cy - Y * d)} ${f(cx)} ${f(cy - Y * d)}S${f(cx + X * a)} ${f(cy - Y * k)} ${f(cx + X * a)} ${f(cy)}Z`;
}
/**
 * A smooth line through points. Gentle bends are rounded off as far as the halfway marks. Sharp ones are
 * hardly rounded, so a corner drawn on purpose stays a corner.
 */
export function smooth(p, close = false) {
  if (p.length < 3) return `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}${p.length === 1 ? `L${f(p[0][0] + 0.01)} ${f(p[0][1])}` : ''}`;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]]; const u = [a[0] - b[0], a[1] - b[1]]; const v = [c[0] - b[0], c[1] - b[1]]; const m = Math.hypot(...u) || 1e-6; const n = Math.hypot(...v) || 1e-6;
    const sharp = (u[0] * v[0] + u[1] * v[1]) / (m * n) > -0.45; const cut = sharp ? 1.5 : 14; const j = Math.min(m / 2, cut); const k = Math.min(n / 2, cut);
    d += `L${f(b[0] + (u[0] * j) / m)} ${f(b[1] + (u[1] * j) / m)}Q${f(b[0])} ${f(b[1])} ${f(b[0] + (v[0] * k) / n)} ${f(b[1] + (v[1] * k) / n)}`;
  }
  return `${d}L${f(p.at(-1)[0])} ${f(p.at(-1)[1])}${close ? 'Z' : ''}`;
}
/** Ink from a pen that feels pressure: the outline swells and thins. */
export function outline(pts, w) {
  const r = (p) => (w / 2) * (0.35 + 1.3 * p); const L = []; const R = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const nx = -(b[1] - a[1]) / len; const ny = (b[0] - a[0]) / len; const k = r(p[2]); L.push([p[0] + nx * k, p[1] + ny * k]); R.push([p[0] - nx * k, p[1] - ny * k]); });
  const dot = ([x, y, p]) => { const k = r(p); return `M${f(x - k)} ${f(y)}a${f(k)} ${f(k)} 0 1 0 ${f(2 * k)} 0a${f(k)} ${f(k)} 0 1 0 ${f(-2 * k)} 0`; };
  return [smooth([...L, ...R.reverse()], true), dot(pts[0]), dot(pts.at(-1))];
}
/** Paths for one thing: [{ d, fill, stroke, w, alpha }]. */
export function paths(i, dark, find = () => null) {
  if (isInk(i)) {
    const c = color(i.c, dark); const alpha = i.t === 'hi' ? (dark ? 0.5 : 0.42) : 1;
    if (i.t === 'hi' || i.pts.every((p) => p[2] === i.pts[0][2])) return [{ d: smooth(i.pts), stroke: c, w: i.w, alpha }];
    return outline(i.pts, i.w).map((d) => ({ d, fill: c }));
  }
  if (isLine(i)) {
    const [a, b] = ends(i, find); const c = color(i.c, dark); const out = [{ d: `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`, stroke: c, w: i.sw }];
    if (i.t === 'arrow') { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 1) { const k = Math.min(9 + i.sw * 2.6, len * 0.6); const t = Math.atan2(b[1] - a[1], b[0] - a[0]); const p = (s) => `${f(b[0] - k * Math.cos(t + s))} ${f(b[1] - k * Math.sin(t + s))}`; out.push({ d: `M${p(0.5)}L${f(b[0])} ${f(b[1])}L${p(-0.5)}`, stroke: c, w: i.sw }); } }
    return out;
  }
  const { x, y, w, h } = i;
  if (i.t === 'note') return [{ d: `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h - Math.min(14, h / 6))}Q${f(x + w * 0.8)} ${f(y + h)} ${f(x + w * 0.45)} ${f(y + h)}H${f(x)}Z`, fill: NOTES[i.bg] || NOTES.yellow }];
  const rnd = seeded(i.id); let d;
  if (i.t === 'rect') d = polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 9, rnd); else if (i.t === 'diamond') d = polygon([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]], 7, rnd); else if (i.t === 'oval') d = ellipse(x, y, w, h, rnd); else return [];
  const c = color(i.c, dark); return [...(i.fill && i.fill !== 'none' ? [{ d, fill: c, alpha: i.fill === 'tint' ? 0.16 : 1 }] : []), { d, stroke: c, w: i.sw }];
}

/* ---------- Where things are ---------- */
const memo = new WeakMap();
export function bounds(i, find = () => null) {
  if (isLine(i)) { const [a, b] = ends(i, find); return box([a, b]); }
  if (!isInk(i)) return { x: i.x, y: i.y, w: i.w, h: i.h };
  if (!memo.has(i)) { const b = box(i.pts); const k = i.w / 2; memo.set(i, { x: b.x - k, y: b.y - k, w: b.w + i.w, h: b.h + i.w }); }
  return memo.get(i);
}
export function box(pts) { let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { x: a, y: b, w: c - a, h: d - b }; }
export const union = (list) => box(list.flatMap((b) => [[b.x, b.y], [b.x + b.w, b.y + b.h]]));
export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

/** From the middle of a box towards a point, where the outline is. */
export function rim(i, [px, py], gap = 5) {
  const cx = i.x + i.w / 2; const cy = i.y + i.h / 2; const dx = px - cx; const dy = py - cy; const len = Math.hypot(dx, dy); if (len < 1e-6) return [cx, cy]; const X = i.w / 2; const Y = i.h / 2;
  const t = i.t === 'oval' ? 1 / Math.hypot(dx / X, dy / Y) : i.t === 'diamond' ? 1 / (Math.abs(dx) / X + Math.abs(dy) / Y) : 1 / Math.max(Math.abs(dx) / X, Math.abs(dy) / Y);
  const k = Math.min(1, t + gap / len); return [cx + dx * k, cy + dy * k];
}
/** The two ends of a line, following whatever they're stuck to. */
export function ends(i, find) {
  const A = i.a.on && find(i.a.on); const B = i.b.on && find(i.b.on); const mid = (t) => [t.x + t.w / 2, t.y + t.h / 2];
  const a = A ? mid(A) : [i.a.x, i.a.y]; const b = B ? mid(B) : [i.b.x, i.b.y];
  return [A ? rim(A, b) : a, B ? rim(B, a) : b];
}
export function toSegment([px, py], a, b) { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }
/** Is this point on the thing? Empty shapes are only touched by their outline, so you can reach what's inside. */
export function hit(i, p, tol, find, edgeOnly = false) {
  const b = bounds(i, find); if (p[0] < b.x - tol || p[1] < b.y - tol || p[0] > b.x + b.w + tol || p[1] > b.y + b.h + tol) return false;
  if (isLine(i)) { const [a, c] = ends(i, find); return toSegment(p, a, c) <= i.sw / 2 + tol; }
  if (isInk(i)) { const r = i.w / 2 + tol; if (i.pts.length === 1) return Math.hypot(p[0] - i.pts[0][0], p[1] - i.pts[0][1]) <= r; for (let k = 1; k < i.pts.length; k++) if (toSegment(p, i.pts[k - 1], i.pts[k]) <= r) return true; return false; }
  if (['note', 'img', 'text'].includes(i.t)) return true;
  const solid = !edgeOnly && ((i.fill && i.fill !== 'none') || i.text); const reach = (g) => { const X = i.w / 2 + g; const Y = i.h / 2 + g; if (X <= 0 || Y <= 0) return false; const dx = Math.abs(p[0] - i.x - i.w / 2) / X; const dy = Math.abs(p[1] - i.y - i.h / 2) / Y; return i.t === 'oval' ? Math.hypot(dx, dy) <= 1 : i.t === 'diamond' ? dx + dy <= 1 : Math.max(dx, dy) <= 1; };
  return reach(tol) && (solid || !reach(-tol - i.sw / 2));
}

/* ---------- Changing things. Nothing is altered in place, so undo can keep old copies cheaply. ---------- */
export function shift(i, dx, dy) {
  if (isInk(i)) return { ...i, pts: i.pts.map(([x, y, p]) => [x + dx, y + dy, p]) };
  if (isLine(i)) return { ...i, a: { ...i.a, x: i.a.x + dx, y: i.a.y + dy }, b: { ...i.b, x: i.b.x + dx, y: i.b.y + dy } };
  return { ...i, x: i.x + dx, y: i.y + dy };
}
export function stretch(i, from, to) {
  const sx = from.w ? to.w / from.w : 1; const sy = from.h ? to.h / from.h : 1; const X = (x) => to.x + (x - from.x) * sx; const Y = (y) => to.y + (y - from.y) * sy;
  if (isInk(i)) return { ...i, pts: i.pts.map(([x, y, p]) => [X(x), Y(y), p]) };
  if (isLine(i)) return { ...i, a: { ...i.a, x: X(i.a.x), y: Y(i.a.y) }, b: { ...i.b, x: X(i.b.x), y: Y(i.b.y) } };
  return { ...i, x: X(i.x), y: Y(i.y), w: Math.max(4, i.w * sx), h: Math.max(4, i.h * sy), ...(i.t === 'text' ? { size: Math.max(4, i.size * sy) } : {}) };
}
/** Take things away. Lines that were stuck to them stay where they are. */
export function without(items, ids) {
  const find = (id) => items.find((x) => x.id === id);
  return items.filter((i) => !ids.has(i.id)).map((i) => { if (!isLine(i) || !(ids.has(i.a.on) || ids.has(i.b.on))) return i; const [a, b] = ends(i, find); return { ...i, a: ids.has(i.a.on) ? { x: a[0], y: a[1] } : i.a, b: ids.has(i.b.on) ? { x: b[0], y: b[1] } : i.b }; });
}
/** Copies with new ids. Lines between copied things join the copies. */
export function copies(list, newId, dx = 0, dy = 0) {
  const ids = new Map(list.map((i) => [i.id, newId()])); const groups = new Map(); const group = (g) => { if (!groups.has(g)) groups.set(g, newId()); return groups.get(g); }; const end = (e) => { const { on, ...r } = e; return ids.has(on) ? { ...r, on: ids.get(on) } : r; };
  return list.map((i) => { const c = { ...shift(i, dx, dy), id: ids.get(i.id), ...(i.g ? { g: group(i.g) } : {}) }; return isLine(i) ? { ...c, a: end(c.a), b: end(c.b) } : c; });
}
export const reorder = (items, ids, front) => { const a = items.filter((i) => ids.has(i.id)); const b = items.filter((i) => !ids.has(i.id)); return front ? [...b, ...a] : [...a, ...b]; };

/** Only well-formed things get in from a file or the clipboard. Anything broken or unknown is left out. */
export function clean(list) {
  const ok = Number.isFinite; const num = (v, d, min = 0.5, max = 400) => (ok(v) ? Math.min(max, Math.max(min, v)) : d); const pick = (v, set, d) => (Object.hasOwn(set, v) ? v : d); const out = []; const seen = new Set();
  for (const i of Array.isArray(list) ? list : []) {
    if (!i || typeof i.id !== 'string' || !i.id || seen.has(i.id)) continue; const b = { id: i.id, t: i.t }; const words = typeof i.text === 'string' ? i.text.slice(0, 20000) : ''; let r = null;
    if (isInk(i)) { const pts = (Array.isArray(i.pts) ? i.pts : []).filter((p) => Array.isArray(p) && ok(p[0]) && ok(p[1])).map((p) => [p[0], p[1], num(p[2], 0.5, 0, 1)]); if (pts.length) r = { ...b, pts, w: num(i.w, 4), c: i.t === 'hi' ? pick(i.c, HIGHLIGHTS, 'yellow') : pick(i.c, COLORS, 'ink') }; }
    else if (isLine(i)) { const e = (q) => (q && ok(q.x) && ok(q.y) ? { x: q.x, y: q.y, ...(typeof q.on === 'string' ? { on: q.on } : {}) } : null); if (e(i.a) && e(i.b)) r = { ...b, a: e(i.a), b: e(i.b), c: pick(i.c, COLORS, 'ink'), sw: num(i.sw, 3) }; }
    else if (BOXES.includes(i.t) && ok(i.x) && ok(i.y) && i.w > 0 && i.h > 0 && ok(i.w) && ok(i.h)) {
      r = { ...b, x: i.x, y: i.y, w: i.w, h: i.h }; if (i.t === 'img') r.src = String(i.src); else r.text = words;
      if (i.t === 'note') r.bg = pick(i.bg, NOTES, 'yellow'); else if (i.t !== 'img') r.c = pick(i.c, COLORS, 'ink');
      if (i.t === 'text') Object.assign(r, { size: num(i.size, 28, 4, 2000), fixed: Boolean(i.fixed) }); if (['rect', 'oval', 'diamond'].includes(i.t)) Object.assign(r, { sw: num(i.sw, 3), fill: ['tint', 'solid'].includes(i.fill) ? i.fill : 'none' });
    }
    if (r) { for (const k of ['g', 'layer']) if (typeof i[k] === 'string' && i[k]) r[k] = i[k]; seen.add(r.id); out.push(r); }
  }
  const joins = new Set(out.filter((i) => BOXES.includes(i.t)).map((i) => i.id)); const end = ({ x, y, on }) => (joins.has(on) ? { x, y, on } : { x, y });
  return out.map((i) => (isLine(i) ? { ...i, a: end(i.a), b: end(i.b) } : i));
}

/** Keep things in layer order, bottom layer first. Things with no layer, or a deleted one, go on the fallback layer. */
export function arrange(items, layers, fallback) {
  const at = new Map(layers.map((l, n) => [l.id, n])); const home = at.has(fallback) ? fallback : layers[0].id;
  const list = items.map((i) => (at.has(i.layer) ? i : { ...i, layer: home })); return list.map((i, n) => [i, n]).sort((a, b) => at.get(a[0].layer) - at.get(b[0].layer) || a[1] - b[1]).map(([i]) => i);
}
/** Picking one thing in a group picks the whole group. */
export function whole(items, ids) { const g = new Set(items.filter((i) => ids.has(i.id) && i.g).map((i) => i.g)); return new Set([...ids, ...items.filter((i) => g.has(i.g)).map((i) => i.id)]); }

/** Drop points that add nothing (Ramer, Douglas and Peucker), so strokes stay small. */
export function simplify(p, tol) {
  if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const stack = [[0, p.length - 1]];
  while (stack.length) { const [a, b] = stack.pop(); let far = 0; let at = 0; for (let i = a + 1; i < b; i++) { const d = toSegment(p[i], p[a], p[b]); if (d > far) { far = d; at = i; } } if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); } }
  return p.filter((_, i) => keep[i]);
}
/** Line a moving box up with others: how far to nudge it, and the guide lines to show. */
export function snap(b, others, reach) {
  const best = (mine, theirs) => { let r = null; for (const m of mine) for (const [v, o] of theirs) if (Math.abs(v - m) <= reach && (!r || Math.abs(v - m) < Math.abs(r.d))) r = { d: v - m, v, o }; return r; };
  const x = best([b.x, b.x + b.w / 2, b.x + b.w], others.flatMap((o) => [[o.x, o], [o.x + o.w / 2, o], [o.x + o.w, o]])); const y = best([b.y, b.y + b.h / 2, b.y + b.h], others.flatMap((o) => [[o.y, o], [o.y + o.h / 2, o], [o.y + o.h, o]])); const g = [];
  if (x) g.push([x.v, Math.min(b.y, x.o.y), x.v, Math.max(b.y + b.h, x.o.y + x.o.h)]); if (y) g.push([Math.min(b.x, y.o.x), y.v, Math.max(b.x + b.w, y.o.x + y.o.w), y.v]);
  return { dx: x?.d || 0, dy: y?.d || 0, guides: g };
}

/* ---------- Words ---------- */
export const LINE = 1.25;
/** Break text into lines that fit. measure(text) gives a width. Long words are split. */
export function wrap(text, max, measure) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(/(?<=\s)/)) {
      if (measure((line + word).trimEnd()) <= max) { line += word; continue; }
      if (line) { out.push(line.trimEnd()); line = ''; }
      while (measure(word.trimEnd()) > max && word.length > 1) { let n = word.length - 1; while (n > 1 && measure(word.slice(0, n)) > max) n -= 1; out.push(word.slice(0, n)); word = word.slice(n); }
      line = word;
    }
    out.push(line.trimEnd());
  }
  return out;
}
/** Where the words go: { size, align, x, y, width, lines }. y is the top of the first line. measure(text, size). */
export function layout(i, measure) {
  if (!i.text && i.t !== 'text') return null;
  if (i.t === 'text') { const lines = i.fixed ? wrap(i.text, i.w + 0.5, (t) => measure(t, i.size)) : i.text.split('\n'); return { size: i.size, align: 'left', x: i.x, y: i.y, width: i.w, lines }; }
  const note = i.t === 'note'; const k = i.t === 'oval' ? 0.72 : i.t === 'diamond' ? 0.55 : 1; const pad = note ? Math.min(16, i.w * 0.09) : 10; const W = Math.max(10, i.w * k - pad * 2); const H = Math.max(10, i.h * k - pad * 2);
  // The biggest size that fits, so a short thought is loud and a long one still goes in.
  for (const size of note ? [30, 26, 22, 19, 16, 14, 12, 10] : [i.size || 20, 16, 13, 11]) { const lines = wrap(i.text, W, (t) => measure(t, size)); const tall = lines.length * size * LINE; const broken = size > 14 && i.text.split(/\s+/).some((w) => measure(w, size) > W); if ((tall <= H && !broken) || size <= 11) return note ? { size, align: 'left', x: i.x + pad, y: i.y + pad, width: W, lines } : { size, align: 'center', x: i.x + (i.w - W) / 2, y: i.y + (i.h - tall) / 2, width: W, lines }; }
  return null;
}
export const textColor = (i, dark) => (i.t === 'note' ? '#23262B' : i.fill === 'solid' ? (dark ? '#1E2A2B' : '#FFFFFF') : color(i.c, dark));

const xml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
/** A standalone SVG of some things. images maps an image's src to a data URL. */
export function toSvg(items, { dark = false, background = '#FFFFFF', margin = 30, measure, images = {}, fontFace = '' }) {
  const find = (id) => items.find((x) => x.id === id); const b = items.length ? union(items.map((i) => bounds(i, find))) : { x: 0, y: 0, w: 100, h: 100 }; const [x, y, w, h] = [b.x - margin, b.y - margin, b.w + margin * 2, b.h + margin * 2].map(Math.round);
  const parts = items.map((i) => {
    let s = i.t === 'img' ? `<image href="${xml(images[i.src] || '')}" x="${f(i.x)}" y="${f(i.y)}" width="${f(i.w)}" height="${f(i.h)}" preserveAspectRatio="none"/>` : paths(i, dark, find).map((p) => `<path d="${p.d}" fill="${p.fill || 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${f(p.w)}" stroke-linecap="round" stroke-linejoin="round"` : ''}${p.alpha && p.alpha < 1 ? ` opacity="${p.alpha}"` : ''}/>`).join('');
    const l = i.t === 'img' || isInk(i) || isLine(i) ? null : layout(i, measure);
    if (l) s += `<text font-size="${f(l.size)}" fill="${textColor(i, dark)}"${l.align === 'center' ? ' text-anchor="middle"' : ''}>${l.lines.map((t, n) => `<tspan x="${f(l.align === 'center' ? l.x + l.width / 2 : l.x)}" y="${f(l.y + (n + 0.86) * l.size * LINE - l.size * 0.08)}">${xml(t) || ' '}</tspan>`).join('')}</text>`;
    return s;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="Shantell, 'Comic Sans MS', cursive, sans-serif" font-weight="450">${fontFace ? `<style>${fontFace}</style>` : ''}${background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>` : ''}${parts.join('')}</svg>`;
}
