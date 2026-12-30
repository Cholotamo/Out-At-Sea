/**
 * Where scribbles stand on the lines of the notebook, and where the pen goes among them: src/interaction/scribbleLines.js by
 * itself, without the game or a browser. `npm run test:lines`. What the fingers do with it: tests/writing.mjs.
 */
import { PAGE } from '../src/config/book.js';
import { CELL } from '../src/config/pen.js';
import { addScribble, cellAt, firstPlace, placeAlong, placeDown } from '../src/interaction/scribbleLines.js';

let failed = 0;
function is(got, want, what) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${what}${ok ? '' : `: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`}`);
}
const A = PAGE.margin, FULL = CELL.w - 1, LAST = CELL.lines - 1;
/** Two open pages and a pen on them. */
function book(side = 0, line = 0, x = A) {
  const list = [];
  let at = { ...firstPlace(), side, line, x };
  const me = {
    list, at: () => [at.side, at.line, at.x], cell: () => cellAt(list, at), place: () => at,
    /** A scribble `w` dots wide in the cell; gives where its ink came to lie. */
    put: (w, from = 0) => { const l = cellAt(list, at).x + from, by = addScribble(list, at, l, l + w - 1); at = placeAlong(list, at, 1); return [l + by, l + by + w - 1]; },
    along: (n) => { for (let i = 0; i < Math.abs(n); i++) at = placeAlong(list, at, Math.sign(n)); return me.at(); },
    down: (n) => { for (let i = 0; i < Math.abs(n); i++) at = placeDown(list, at, Math.sign(n)); return me.at(); }
  };
  return me;
}

let b = book();
is([b.put(7), b.put(1, 3), b.put(4, 2), b.at()], [[9, 15], [17, 17], [19, 22], [0, 0, 24]], 'scribbles close up, a dot apart, each as wide as it is');
is([b.along(1), b.put(2)], [[0, 0, 28], [28, 29]], 'a blank stays between them');
is([-1, -1, -1, -1, -1, -1].map((n) => b.along(n)[2]), [28, 24, 19, 17, 9, 9], 'back over each scribble and the blank, and no further than the first place');

b = book(); for (let i = 0; i < 16; i++) b.put(FULL);
is([b.list[15].x, b.at()], [129, [0, 1, A]], 'a full line goes on to the next');
is(b.along(-1), [0, 0, 129], 'back onto a full line: on its last scribble, not over it');
b = book(0, 1); b.list.push({ side: 0, line: 0, x: A, w: 7, end: 16 });
is(b.along(-1), [0, 0, 17], 'back onto a line with room: just after what is written');
b = book(0, 0, CELL.most); b.put(FULL); is(b.along(-1), [0, 0, CELL.most], 'back onto a scribble at the very end of a line');

b = book(0, LAST, CELL.most);
is([b.along(1), b.along(-1)], [[1, 0, A], [0, LAST, A]], 'over the fold, and back to the start of an empty line');
b = book(1, LAST, CELL.most); b.put(FULL); is([b.at(), b.along(1)], [[1, LAST, CELL.most], [1, LAST, CELL.most]], 'at the end of the right page it stays');

b = book(); b.put(1); b.along(-1); const ink = b.put(FULL);
is([ink, b.at(), b.list.length], [[9, 15], [0, 0, 17], 1], 'a thin scribble crossed out: nothing moves, the pen goes on to after the new ink');
b.along(-1); is(b.cell().x, 9, 'and once more it is crossed out at the same spot');
b = book(); b.put(FULL); b.along(1); b.put(FULL); b.along(-2);
is([b.at(), b.put(FULL), b.at()], [[0, 0, 17], [17, 23], [0, 0, 21]], 'in a narrow blank it runs into the next scribble, which stays, and is next');

b = book(); b.put(FULL); b.along(1); b.down(1);
is([b.at(), b.down(1), b.place().wish], [[0, 1, 21], [0, 2, 21], 21], 'down, keeping to where it was along');
b = book(0, 1); b.put(4); b.along(1); b.down(-1);
is([b.down(1), b.along(1) && b.place().wish], [[0, 1, 18], null], 'back up and down to the same place; along, that is forgotten');
is([book().down(-1), book(0, LAST).down(1)], [[0, 0, A], [0, LAST, A]], 'not off the top or bottom of a page');

// Anything, in any order: always at a place that exists, on the paper.
let seed = 7, bad = 0; const any = (n) => (seed = (seed * 16807) % 2147483647) % n;
for (let run = 0; run < 60; run++) {
  b = book();
  for (let i = 0; i < 150; i++) {
    const what = any(4), w = 1 + any(FULL);
    if (what === 0) b.along(any(9) - 4); else if (what === 1) b.down(any(5) - 2);
    else { const [l, r] = b.put(w, any(FULL - w + 1)); if (l < A || r >= PAGE.w - A) bad++; }
    const [side, line, x] = b.at(), c = b.cell();
    if (side < 0 || side > 1 || line < 0 || line > LAST || x < A || x > CELL.most || c.x < A || c.x > CELL.most) bad++;
  }
  for (let i = 0; i < 1500; i++) b.along(-1);
  if (b.at()[0] || b.at()[1]) bad++;
}
is(bad, 0, 'scribbled and moved about at random: never off the paper, and always back to the first line');

console.log(failed ? `${failed} FAILED` : 'ALL LINE CHECKS PASSED');
process.exit(failed ? 1 : 0);
