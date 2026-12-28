# Books: reading and writing

Agreed 2026-12-28. Status: **slice 1, the throwaway test, accepted 2026-12-28; slice 2, reading (v0.33.0), too. Slice 3, the pen and writing, built in v0.34.0; phone verdict pending.**

The notebook opens before your eyes, its pages turn, and with the pen in the other hand you write in it by drawing letters.

## Opening and closing

- **As the compass, with a stop.** Pulled right in, a book is held up and opens by itself; that is reading. The same pull never goes on
  into the pocket: lift the fingers and spread again for that.
- **One clear pinch** shuts it and lowers it, and the usual gestures are back.
- It opens where it was left.
- Out of the pocket it comes open too, as the compass does. (built so in v0.33.0)
- Held lower it is carried like a tool, by its middle, its cover tipped towards you.
- **The view zooms in** (asked for 2026-12-28, v0.36.0). The book is small: to fill the view it was held 16 cm from the
  eyes, which had the body hold it in its face. Now it is 35 cm off, and in the same third of a second as it opens the
  view narrows from 72 to 33 degrees. The page looks the same; the room round it looks about 2.4 times nearer. With a wall
  or table close ahead it is held nearer and zoomed less. Reduced motion: no zoom, held as close as before.

## While reading

- **The screen belongs to the book.** No walking, looking, grabbing or using. Two fingers never draw: pinched or
  spread they are the push or pull, dragged they move the pen, whichever comes first, until lifted. They cancel a letter half drawn;
  one already drawn is typed.
- **The world goes on.** You sway, slide and are shoved, and hear everything. The book is carried with the head, so the swell never
  spoils a letter. A book knocked from the hand, or a chair tipping over, ends reading; what is written stays.
- **The other hand keeps what it holds:** the lantern, to read by, or the pen. Take the pen before opening the book. If that is too
  slow on the phone, one gesture while reading could draw it from its pocket.
- **The page is lit like everything else,** so a dark corner is harder to read in.

## The pages

- **Drawn at 240 lines like everything else,** in a pixel font, square to the eye. Slice 1 tests whether that can be read.
- **Two pages side by side,** for a phone held sideways. Held upright they are cut off at the sides; nothing is done about it, and
  nobody is told to turn the phone.
- **40 pages, each a sheet of its own.** Text put in the middle never moves another page. A full left page goes on at the top of the
  right one; when that is full the pen stops until the page is turned.
- **Turning:** a finger on a bottom outer corner lifts the page and bends it along. Let go past halfway, or flicked, it falls over;
  otherwise back. Right is forward, left is back. A stroke begun on a corner is never a letter. Works with the other hand full or empty.

- **Riffling:** up to four pages can be in the air at once, and one still falling can be caught again.
- Each page has its number in the bottom outer corner, so that a blank book shows where you are.
- The page that turns is a little darker while it stands on edge, or it could not be told from the one below.
- It stays square and on whole lines of the picture, and moves by up to four of them with the boat. That is what keeps
  letters clean: a page on half lines, or at a slant, breaks them up.

## Writing

- **A letter is drawn anywhere on the screen,** large, as ordinary printed letters in as many strokes as wanted. It is finished
  after about half a second without a stroke, or at once when the next stroke starts well away.
- **The pen is the text cursor.** Its tip rests where the next letter goes. While a letter is drawn it copies the finger in miniature
  there, with a quiet scratching, and a faint trail shows under the finger. Recognised, the trail goes, the letter stands typed, and the pen moves along.
- **The hand never leaves the pen.** The hand of the player's figure is on it as on anything held, wherever the pen goes.
- **Moving the pen** (2026-12-28): drag with two fingers, along for signs, up and down for lines; or tap in the text to put it there, on
  either page. Holding still and then sliding was tried first. No selecting, copying or undo.
- **Capitals locked:** two fingers tapped twice, and again to end it. The page marks the place while it is on.
- The pen leans towards the side of its hand, over the lines below and not over what is written. No pen: no cursor and no writing.
- **The best guess is nearly always typed** (2026-12-28; first agreed was nothing when in doubt, which felt rough). Only what looks
  like no letter at all fades.

- **Turned to other pages,** the pen goes to where the writing there ends. While a page is in the air it waits beside the book.
- **Moved past the end of the left page** it goes on to the right one, and back.
- **Full:** at the end of a full left page the unfinished word goes along to the right one, if that is empty. Put in the middle
  of a full page, or at the end of the right one, nothing is typed.
- **Unfinished letters:** the first of two fingers draws nothing, but a letter already drawn is typed, also as the book is pinched shut.

### Letters

- **Only capitals are drawn, at any size, and typed small** (2026-12-28), unless a capital is asked for, below. First agreed was by
  shape, and by size for look-alikes, and then either form; with a gesture for capitals the small forms only added look-alikes.
- **I** is a bare upright line, or one with its two bars.
- **Numbers** are told apart by their details: 1 with its diagonal tip, 0 with a dash through the middle, 5 with a
  sharp corner and a flat top, 2 with a round top (Z has corners), 6 with a curved back.
- **The sign before it settles what looks alike:** which letters go together in English, and numbers after numbers.
- **Symbols:** comma, `?` and `!`. A comma with a letter straight after it turns into an apostrophe. No hyphen.

### Strokes that are no letters

One stroke each. **A line along is a space or backspace however short, slow or bowed** (2026-12-28; it first had to be long, quick and
straight, and was mostly missed): nothing else is only that. A very long one counts at once; a shorter one after 0.3 s, as it may be
the bar of a T or E begun first. Drawn straight after a letter, it is a swipe if the letter makes clearly more sense without it.

| Stroke | Does |
| --- | --- |
| Along, to the left | Backspace |
| Along, to the right | Space |
| A line up (an I is drawn down) | The next letter is a capital; again takes it back. With capitals locked, a small one |
| Two spaces in a row | Full stop and a space |
| Down and then left with a sharp corner, as on an Enter key | New line |

## The pen

A small thing for the pocket, in the middle drawer beside the notebook. It never runs out. To a finger it is thicker than it looks:
as thin as it is, nobody would hit it.

## On PC

Scrolling opens, shuts and pockets, as for the compass. Once open it stays in the hand without the mouse button, also after it is shut. Corners are dragged with the mouse. With the pen in the other hand you type on
the keyboard, each key just itself (two spaces are two spaces), and the arrow keys move the pen; the mouse can draw letters too. While reading, keys do nothing else: M does not mute, WASD does not walk.

## Kept or not

Nothing is saved yet: a reload empties the notebook. The text is plain data per page, so that saving can be added. Lost overboard, the
notebook comes back dry with its writing. A phone call loses only the unfinished letter.

## Slices

A phone check after each.

1. A throwaway test: can text be read at 240 lines in the swell, and is handwriting understood? Both yes. Its last version is in commit f3d7679, `prototypes/book/`; it could also collect a player's own handwriting (Practice), if letters ever have to be learnt again.
2. Reading: open, turn, shut, pocket, be interrupted.
3. The pen and writing, and typing on PC.

Later: saving, and printed books (a logbook, a manual), which read the same but cannot be written in.
