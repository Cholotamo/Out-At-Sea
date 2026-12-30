# Books: reading and writing

Reading agreed and accepted 2026-12-28 (v0.33.0 to v0.34.1). Writing reworked round scribbles in place of recognised
letters, agreed 2026-12-29 (v0.39.0), with fitted widths and swipes over the book 2026-12-30 (v0.40.0).

The notebook opens before your eyes, its pages turn, and with the pen in the other hand your own scribbles go into it.

## Opening and closing

- **As the compass, with a stop.** Pulled right in, a book is held up and opens by itself; that is reading. The same pull never goes on
  into the pocket: lift the fingers and spread again for that.
- **One clear pinch** shuts it and lowers it, and the usual gestures are back.
- It opens where it was left.
- Out of the pocket it comes open too, as the compass does. (built so in v0.33.0)
- Held lower it is carried like a tool, its cover tipped towards you.
- **Each hand has it by its own side,** the left one by the left, the right one by the right, low down; as it opens the left hand goes
  along with the left cover (2026-12-30). By the spine was tried in v0.40.0: shut, that is the far side for the right hand, whose arm
  went across the chest. The chest turns towards the book, not towards that hand, or it is turned aside while writing.
- **The view zooms in** (asked for 2026-12-28, v0.36.0). The book is small: to fill the view it was held 16 cm from the
  eyes, which had the body hold it in its face. Now it is 35 cm off, and in the same third of a second as it opens the
  view narrows from 72 to 33 degrees. The page looks the same; the room round it looks about 2.4 times nearer. With a wall
  or table close ahead it is held nearer and zoomed less. Reduced motion: no zoom, held as close as before.

## While reading

- **The screen belongs to the book.** No walking, looking, grabbing or using. Two fingers never draw: pinched or
  spread they are the push or pull.
- **The world goes on.** You sway, slide and are shoved, and hear everything. The book is carried with the head, so the swell never
  spoils a scribble. A book knocked from the hand, or a chair tipping over, ends reading; what is written stays.
- **The other hand keeps what it holds:** the lantern, to read by, or the pen. Take the pen before opening the book. If that is too
  slow on the phone, one gesture while reading could draw it from its pocket.
- **The page is lit like everything else,** so a dark corner is harder to read in.

## The pages

- **Drawn at 240 lines like everything else,** square to the eye. Small writing can be read, also in the swell.
- **Two pages side by side,** for a phone held sideways. Held upright they are cut off at the sides; nothing is done about it, and
  nobody is told to turn the phone.
- **40 pages, each a sheet of its own.**
- **Turning:** one finger swiped from beside the book, on either side: left is forward, right is back. The page goes along with
  it. Let go past halfway, or flicked, it falls over; otherwise back. Works with the other hand full or empty. Until v0.39.0 a
  finger on a bottom corner turned it; given up because one could not write or draw there.
- Where the book fills the screen, the outer strip of the screen counts as beside it.

- **Riffling:** up to four pages can be in the air at once, and one still falling can be caught again.
- Each page has its number in the bottom outer corner, so that a blank book shows where you are.
- The page that turns is a little darker while it stands on edge, or it could not be told from the one below.
- It stays square and on whole lines of the picture, and moves by up to four of them with the boat. That is what keeps
  ink clean: a page on half lines, or at a slant, breaks them up.

## Writing

What the finger makes is what stands there. Until v0.39.0 drawn letters were recognised and typed in a font; that is gone, with
its capitals, backspace and keyboard typing (last in v0.38.15).

- **Ink is only added.** No backspace and no eraser: crossing out is more strokes.
- **Two modes,** switched by tapping twice with two fingers anywhere. The book remembers which, also while shut.
- **The hand never leaves the pen,** whose tip copies the finger on the page, with a quiet scratching: one steady drag bed, in time with the finger. The recording
  itself, of somebody writing, stuttered under a long line. No pen: no pad and no writing.
- **Two fingers leave no ink:** a stroke that a second finger or a phone call cuts short in its first 0.15 s is none. Any other stays as far as it went.

### Write mode

- **A pad on the screen, a cell on the page.** The finger scribbles in the writing pad, fixed in the bottom corner on the side of
  the pen's hand, beside the page. It lands small in the cell, which is outlined on the page. A box on the page to scribble in
  directly was the first idea: as large as a finger needs, only some 30 would go on a page.
- **Only what is in the pad counts.** A stroke is cut at its edge. The page itself takes nothing.
- **The pad shows only the scribble being made,** not what already stands in the cell. (offered, not wanted)
- **The pen goes on by itself** to the next cell, 0.6 s after the last stroke. Lifting the finger cannot be the sign: many letters take
  more than one stroke. A tap is a dot.
- **As wide as it is.** Done, a scribble closes up to the one before, a dot apart, and the pen goes on to just after it. It is not
  stretched. Cells all of one width, 10 by 14 dots and then 7 by 10, were tried first: gaps round every thin letter.
- **The cell is 8 by 11 dots,** 17 lines to a page (`CELL` in `src/config/pen.js`).
- **On top of an old scribble nothing moves over:** the cell lies over its middle, and the pen then goes on to the next. So crossing out hits.
  What is wider than the scribble below it, or than the blank it was put in, may run into the next one, as on paper (2026-12-30). But a
  place there was not yet is clear of it: after crossing out a thin scribble the pen goes on to after the new ink.
- **Moving the pen:** one finger swiped over the book. A short swipe is one place, a longer one goes on, and may turn. Along, the places are
  the scribbles, and blanks of 4 dots where there is none, which is how a space is made; on over the ends of lines and the fold. Up and
  down it is a line, to whatever is nearest. It replaced two fingers on the pad. Swipes across the pad, and holding the pad to make
  it a joystick, were thought of and dropped: this does both.
- **The end:** the left page goes on to the right one. In the last cell of that the pen stays, and can still write there; pages are turned by hand.
- **Each pair of pages keeps the pen's place.** New ones begin at the top left.

### Draw mode

- No pad and no cell: the pen follows the finger anywhere on both pages, over the fold and into the corners. Only the outer edges cut it.
- Back in write mode the cell is where it was.

### How it is kept

A page is its grid of dots, 4 KB, however much is put on it. Strokes kept as points were asked for first, thinned out when the book shuts;
with one colour of ink their order cannot be seen, so there is nothing to keep or to thin. The price: it cannot be played back or drawn sharper.

## The pen

A small thing for the pocket, in the middle drawer beside the notebook. It never runs out. To a finger it is thicker than it looks:
as thin as it is, nobody would hit it.

## On PC

Scrolling opens, shuts and pockets, as for the compass. Once open it stays in the hand without the mouse button, also after it is shut. Pages are
dragged with the mouse from beside the book. The mouse scribbles in the pad too, the arrow keys and Space move the pen, and Tab switches
modes. While reading, keys do nothing else: M does not mute, WASD does not walk.

## Kept or not

Nothing is saved yet: a reload empties the notebook. All that is written is plain data in one piece (`emptyNotebook` in `src/interaction/ink.js`), so that saving can be added. Lost overboard, the
notebook comes back dry with its writing.

Later: saving, and printed books (a logbook, a manual), which read the same but cannot be written in.
