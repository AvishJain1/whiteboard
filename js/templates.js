// Boards to start from. Each returns a fresh list of things.
import { uid } from './dates.js';

const note = (x, y, text, bg = 'yellow', w = 170, h = 150) => ({ id: uid(), t: 'note', x, y, w, h, bg, text });
const text = (x, y, t, size = 30, c = 'ink', w = t.length * size * 0.56) => ({ id: uid(), t: 'text', x, y, w, h: size * 1.25, size, c, text: t });
const shape = (t, x, y, w, h, c, label = '', fill = 'none') => ({ id: uid(), t, x, y, w, h, c, sw: 3, fill, text: label });
const link = (a, b, c = 'ink', t = 'arrow') => ({ id: uid(), t, a: { x: a.x, y: a.y, on: a.id }, b: { x: b.x, y: b.y, on: b.id }, c, sw: 3 });
const line = (x, y, x2, y2, c = 'ink', sw = 3) => ({ id: uid(), t: 'line', a: { x, y }, b: { x: x2, y: y2 }, c, sw });
const ink = (pts, c = 'ink', w = 4, t = 'ink') => ({ id: uid(), t, pts: pts.map(([x, y]) => [x, y, 0.5]), c, w });
const curve = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

export const TEMPLATES = [
  ['Blank', () => []],
  ['Three columns', () => [...['To do', 'Doing', 'Done'].flatMap((t, i) => [text(i * 420 + 20, 0, t, 34, ['red', 'orange', 'green'][i]), shape('rect', i * 420, 60, 390, 640, 'ink')]), note(30, 90, 'First job'), note(450, 90, 'What’s on now', 'orange'), note(870, 90, 'Finished', 'green')]],
  ['Mind map', () => { const m = shape('oval', 380, 240, 240, 130, 'purple', 'The big idea', 'tint'); const b = [[40, 40, 'blue'], [740, 40, 'green'], [40, 430, 'orange'], [740, 430, 'red']].map(([x, y, c], i) => shape('rect', x, y, 200, 90, c, `Branch ${i + 1}`)); return [m, ...b, ...b.map((x) => link(m, x, x.c, 'line'))]; }],
  ['Pros and cons', () => [text(0, 0, 'What are we deciding?', 38), line(0, 80, 900, 80), line(450, 80, 450, 720), text(20, 100, 'For', 30, 'green'), text(480, 100, 'Against', 30, 'red'), note(20, 170, 'A good reason', 'green'), note(480, 170, 'A worry', 'pink')]],
  ['Week', () => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((d, i) => [text(i * 230 + 14, 0, d, 30, i > 4 ? 'orange' : 'blue'), shape('rect', i * 230, 52, 215, 460, 'ink')])],
];

/** The first board: a trip being planned, using a bit of everything. */
export function welcome() {
  const go = shape('diamond', 890, 150, 240, 150, 'red', 'Rain forecast?'); const camp = shape('rect', 1230, 60, 220, 90, 'green', 'Camp by the lake', 'tint'); const cabin = shape('rect', 1230, 300, 220, 90, 'blue', 'Book the cabin', 'tint'); const start = shape('oval', 610, 165, 190, 120, 'ink', 'Friday, 4pm');
  const tent = [ink([[205, 640], [330, 430], [455, 640], [205, 640]], 'orange', 6), ink([[330, 430], [300, 640]], 'orange', 5), ink([[330, 430], [372, 640]], 'orange', 5), ink([[330, 430], [330, 400], [362, 410], [331, 421]], 'red', 4), ink(curve(26, (t) => [150 + t * 400, 645 + Math.sin(t * 19) * 5]), 'green', 5)];
  const sun = [ink(curve(30, (t) => [500 + Math.cos(t * 6.5) * 38, 440 + Math.sin(t * 6.5) * 38]), 'orange', 5), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = (k * Math.PI) / 4 + 0.2; return ink([[500 + Math.cos(a) * 54, 440 + Math.sin(a) * 54], [500 + Math.cos(a) * 74, 440 + Math.sin(a) * 74]], 'orange', 5); })];
  return [ink(curve(20, (t) => [62 + t * 350, 116 + Math.sin(t * 5) * 3]), 'yellow', 26, 'hi'), text(60, 68, 'Lake weekend', 52), text(62, 150, 'Drag things around. Double-click to write.', 21, 'blue'), start, go, camp, cabin, link(start, go), link(go, camp, 'green'), link(go, cabin, 'blue'), text(1130, 142, 'no', 22, 'green'), text(1130, 285, 'yes', 22, 'blue'),
    ...tent, ...sun, note(640, 430, 'Sam brings the stove. And matches this time.', 'yellow'), note(830, 445, 'Swim before breakfast?', 'blue'), note(1020, 430, 'Marshmallows', 'pink'), text(1240, 440, 'Car is full at 5:', 26, 'ink'), text(1240, 480, 'Priya, Sam, Jo, Ade, me', 22, 'purple'), ink(curve(24, (t) => [1236 + t * 262, 520 + Math.sin(t * 24) * 5]), 'purple', 4)];
}
