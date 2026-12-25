import test from 'node:test';
import assert from 'node:assert/strict';
import { paths, bounds, ends, rim, hit, shift, stretch, without, copies, reorder, simplify, snap, clean, arrange, whole, wrap, layout, toSvg, union, smooth, outline, within } from '../js/shapes.js';
import { TEMPLATES, welcome } from '../js/templates.js';

const R = (id, x, y, w, h, o = {}) => ({ id, t: 'rect', x, y, w, h, c: 'ink', sw: 2, fill: 'none', text: '', ...o });
const measure = (t, s) => t.length * s * 0.5;
const finder = (l) => (id) => l.find((i) => i.id === id);

test('arrows stop at the outline of what they join, and follow it', () => {
  const a = R('a', 0, 0, 100, 100); const b = R('b', 300, 0, 100, 100); const l = { id: 'l', t: 'arrow', a: { x: 0, y: 0, on: 'a' }, b: { x: 0, y: 0, on: 'b' }, c: 'ink', sw: 2 };
  assert.deepEqual(ends(l, finder([a, b])), [[105, 50], [295, 50]]);
  const [, end] = ends(l, finder([a, shift(b, 0, 300)])); assert.ok(Math.abs(end[1] - 295) < 6, 'comes in from above'); assert.deepEqual(rim({ ...a, t: 'oval' }, [50, 900], 0), [50, 100]); assert.deepEqual(rim({ ...a, t: 'diamond' }, [150, 150], 0), [75, 75]); assert.deepEqual(rim(a, [50, 50]), [50, 50]);
});
test('deleting a shape leaves its arrows where they were', () => {
  const list = [R('a', 0, 0, 100, 100), R('b', 300, 0, 100, 100), { id: 'l', t: 'arrow', a: { x: 9, y: 9, on: 'a' }, b: { x: 9, y: 9, on: 'b' }, c: 'ink', sw: 2 }]; const before = ends(list[2], finder(list)); const after = without(list, new Set(['a'])); assert.equal(after.length, 2); assert.equal(after[1].a.on, undefined); assert.equal(after[1].b.on, 'b'); assert.deepEqual(ends(after[1], finder(after))[0], before[0]);
});
test('copies get new ids, and arrows between them join the copies', () => {
  let n = 0; const list = [R('a', 0, 0, 10, 10), { id: 'l', t: 'line', a: { x: 0, y: 0, on: 'a' }, b: { x: 5, y: 5, on: 'elsewhere' }, c: 'ink', sw: 2 }]; const c = copies(list, () => `n${n++}`, 7, 0); assert.deepEqual(c.map((i) => i.id), ['n0', 'n1']); assert.equal(c[1].a.on, 'n0'); assert.equal(c[1].b.on, undefined); assert.equal(c[0].x, 7); assert.equal(list[0].x, 0);
});
test('empty shapes are touched by their edge; filled ones anywhere', () => {
  const r = R('a', 0, 0, 100, 60); assert.ok(hit(r, [0, 30], 4)); assert.ok(!hit(r, [50, 30], 4)); assert.ok(hit({ ...r, fill: 'tint' }, [50, 30], 4)); assert.ok(hit({ ...r, text: 'x' }, [50, 30], 4)); assert.ok(!hit({ ...r, fill: 'tint' }, [50, 30], 4, undefined, true), 'the eraser needs the edge'); const o = { ...r, t: 'oval', fill: 'solid' }; assert.ok(!hit(o, [2, 2], 1)); assert.ok(hit(o, [50, 2], 1));
  const ink = { id: 'i', t: 'ink', pts: [[0, 0, 0.5], [100, 0, 0.5]], c: 'ink', w: 4 }; assert.ok(hit(ink, [50, 5], 4)); assert.ok(!hit(ink, [50, 9], 4)); assert.deepEqual(bounds(ink), { x: -2, y: -2, w: 104, h: 4 });
});
test('stretching maps one box onto another', () => {
  const s = stretch(R('a', 10, 10, 20, 20), { x: 0, y: 0, w: 40, h: 40 }, { x: 0, y: 0, w: 80, h: 20 }); assert.deepEqual([s.x, s.y, s.w, s.h], [20, 5, 40, 10]); const i = stretch({ t: 'ink', pts: [[40, 40, 0.3]], w: 2 }, { x: 0, y: 0, w: 40, h: 40 }, { x: 1, y: 1, w: 10, h: 10 }); assert.deepEqual(i.pts, [[11, 11, 0.3]]); assert.ok(Number.isFinite(stretch({ t: 'ink', pts: [[0, 5, 1]], w: 2 }, { x: 0, y: 5, w: 10, h: 0 }, { x: 0, y: 0, w: 20, h: 9 }).pts[0][1]));
});
test('simplifying keeps corners and drops the rest', () => { const p = [...Array(50)].map((_, i) => [i, 0, 0.5]).concat([...Array(50)].map((_, i) => [49, i, 0.5])); assert.equal(simplify(p, 0.5).length, 3); assert.equal(simplify([[1, 1, 1]], 1).length, 1); });
test('a drawn corner stays sharp and a gentle curve is smooth', () => { const L = smooth([[0, 0], [100, 0], [100, 100]]); assert.ok(L.includes('L98.5 0Q100 0 100 1.5'), L); assert.ok(smooth([[0, 0], [10, 0], [20, 2]]).includes('L5 0Q10 0')); });
test('snapping picks the nearest edge or middle', () => { const s = snap({ x: 103, y: 500, w: 50, h: 50 }, [{ x: 0, y: 0, w: 100, h: 100 }], 6); assert.deepEqual([s.dx, s.dy, s.guides.length], [-3, 0, 1]); assert.deepEqual(snap({ x: 27, y: 0, w: 50, h: 100 }, [{ x: 0, y: 0, w: 100, h: 100 }], 6).dx, -2); });
test('layers keep things in order and never lose one', () => {
  const L = [{ id: 'low' }, { id: 'high' }]; const l = [R('a', 0, 0, 1, 1, { layer: 'high' }), R('b', 0, 0, 1, 1), R('c', 0, 0, 1, 1, { layer: 'low' }), R('d', 0, 0, 1, 1, { layer: 'deleted' })]; const s = arrange(l, L, 'low'); assert.equal(s.map((i) => i.id).join(''), 'bcda'); assert.ok(s.every((i) => i.layer)); assert.equal(arrange(l, L, 'high').map((i) => i.id).join(''), 'cabd');
});
test('groups are picked whole, and copies form their own group', () => {
  const l = [R('a', 0, 0, 1, 1, { g: 'x' }), R('b', 0, 0, 1, 1, { g: 'x' }), R('c', 0, 0, 1, 1)]; assert.deepEqual([...whole(l, new Set(['a']))].sort(), ['a', 'b']); assert.deepEqual([...whole(l, new Set(['c']))], ['c']); let n = 0; const c = copies(l.slice(0, 2), () => `n${n++}`); assert.equal(c[0].g, c[1].g); assert.notEqual(c[0].g, 'x'); assert.equal(clean(l)[0].g, 'x');
});
test('order', () => { const l = ['a', 'b', 'c'].map((i) => R(i, 0, 0, 1, 1)); assert.equal(reorder(l, new Set(['a']), true).map((i) => i.id).join(''), 'bca'); assert.equal(reorder(l, new Set(['c']), false).map((i) => i.id).join(''), 'cab'); });
test('text wraps at spaces, splits long words and keeps line breaks', () => {
  const m = (t) => t.length; assert.deepEqual(wrap('one two three', 7, m), ['one two', 'three']); assert.deepEqual(wrap('abcdefghij', 4, m), ['abcd', 'efgh', 'ij']); assert.deepEqual(wrap('a\n\nb', 9, m), ['a', '', 'b']); assert.deepEqual(wrap('', 5, m), ['']); assert.deepEqual(wrap('ab', 0, m), ['a', 'b']);
});
test('notes shrink their writing to fit', () => {
  const n = { id: 'n', t: 'note', x: 0, y: 0, w: 170, h: 150, bg: 'yellow' }; const short = layout({ ...n, text: 'Hi' }, measure); const long = layout({ ...n, text: 'word '.repeat(60) }, measure); assert.equal(short.size, 30); assert.ok(long.size < 16); const c = layout(R('a', 0, 0, 200, 100, { text: 'Hi' }), measure); assert.equal(c.align, 'center'); assert.ok(Math.abs(c.y - 37.5) < 1); assert.equal(layout(R('a', 0, 0, 9, 9), measure), null);
});
test('every kind of thing draws without a broken number, the same way each time', () => {
  const all = [...welcome(), ...TEMPLATES.flatMap(([, f]) => f()), { id: 'z', t: 'ink', c: 'red', w: 5, pts: [[0, 0, 0.1], [5, 5, 0.9], [9, 1, 0.4]] }, { id: 'y', t: 'ink', c: 'red', w: 5, pts: [[0, 0, 0.5]] }]; for (const i of all) for (const dark of [false, true]) { const p = paths(i, dark, finder(all)); assert.deepEqual(p, paths(i, dark, finder(all))); for (const x of p) { assert.ok(!/NaN|undefined|Infinity/.test(x.d), i.t); assert.ok(x.fill || x.stroke); } }
  assert.equal(outline([[0, 0, 0.2], [9, 0, 0.8]], 4).length, 3); assert.match(smooth([[1, 1]]), /^M1 1L/);
});
test('the first board keeps everything it joins', () => { const w = welcome(); assert.equal(new Set(w.map((i) => i.id)).size, w.length); for (const i of w) for (const e of [i.a, i.b]) if (e?.on) assert.ok(finder(w)(e.on)); });
test('files are checked on the way in', () => {
  const w = [...welcome(), ...TEMPLATES[2][1]()]; const c = clean(JSON.parse(JSON.stringify(w))); assert.equal(c.length, w.length); w.forEach((i, n) => assert.deepEqual(paths(c[n], false, finder(c)), paths(i, false, finder(w))));
  const bad = clean([null, 5, { id: 'a', t: 'script' }, { id: 'b', t: 'ink' }, { id: 'c', t: 'rect', x: 0, y: 0, w: 'x', h: 1 }, { id: 'd', t: 'line', a: { x: 0, y: 0, on: 'gone' }, b: { x: 1, y: 1 }, c: '"/><script>', sw: 1e9 }, { id: 'd', t: 'line', a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }]); assert.deepEqual(bad, [{ id: 'd', t: 'line', a: { x: 0, y: 0 }, b: { x: 1, y: 1 }, c: 'ink', sw: 400 }]); assert.deepEqual(clean('x'), []);
});
test('SVG export is framed and safe', () => {
  const l = [R('a', 0, 0, 100, 50, { text: '<b>&"' }), { id: 'n', t: 'note', x: 200, y: 0, w: 100, h: 100, bg: 'pink', text: 'two\nlines' }]; const s = toSvg(l, { measure }); assert.match(s, /viewBox="-30 -30 360 160"/); assert.ok(s.includes('&lt;b&gt;&amp;&quot;') && !s.includes('<b>')); assert.equal(s.match(/<tspan/g).length, 3); assert.ok(!toSvg(l, { measure, background: '' }).includes('<rect')); assert.ok(within(union(l.map((i) => bounds(i))), { x: 0, y: 0, w: 300, h: 100 }));
});
