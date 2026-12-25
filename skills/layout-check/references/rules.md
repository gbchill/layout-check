# The rules

Each one compares positions and sizes the browser reports. None of them uses AI or a saved picture.
**Broken**: something can't be read or reached. **Untidy**: it works, and looks wrong.

## Broken

| Rule | How it knows | Usual cause, and the fix | False alarm when |
|---|---|---|---|
| `text-spills` | Words in a button or badge end outside its edge | A fixed width. Let it grow, or let the words wrap | Never seen |
| `squeezed-text` | Three or more lines with under five letters each, and words broken up | A flex or grid child crushed by its neighbor. `min-width`, or let the row wrap | A design with vertical words |
| `text-overlap` | Two lines of text share the same spot, and both are in front | Negative margins, fixed heights, absolute positions | Two layers of one animation |
| `text-cut` | Words run past a box that hides what sticks out, with no "…" | `overflow: hidden` with a fixed width | A slider that moves by itself |
| `words-covered` | At the start, middle or end of the words, something painted is in front | A sticky last column, an absolute button | A tooltip that was left open |
| `outside-card` | A block ends past the border of the card it is in | A fixed width inside a narrower card. `max-width: 100%`, `min-width: 0` | A ribbon that sticks out on purpose |
| `past-the-edge` | A list is wider than its box. Broken when a button is out of sight, untidy when only words are cut | Too many columns. Fold some under the name on narrow screens | A big data table people expect to scroll |
| `button-cut` | Part of a button is outside the screen or its box, and nothing scrolls there | A row that doesn't wrap | A carousel moved by a script |
| `popup-past-screen` | A dialog or menu holds a button above or below the screen that no scrolling reaches | No `max-height` and `overflow-y: auto` | Never seen |
| `bar-over-button` | Scrolled to the very end, a fixed bar still lies over a button | No space left under the content for the bar | A chat bubble you accept |
| `bar-over-menu` | A fixed bar is in front of a menu link | `left: 0` on a page that has a side menu | Never seen |
| `page-slides` | The page is wider than the screen | One child with a fixed width, or `100vw` | Never |

## Untidy

| Rule | How it knows | Usual cause, and the fix | False alarm when |
|---|---|---|---|
| `off-center` | Middle of the words against the middle of the button: over 1.6px sideways, 2.6px up or down | Uneven padding, an invisible icon that still takes room | A "play" triangle nudged on purpose |
| `uneven-gaps` | Three to eight same-size shapes in a row, gaps that differ by over 2px | Items as wide as their words. Give them equal width | Groups set apart on purpose |
| `line-not-level` | A thin line beside a circle, over 1.5px off its middle | A line centered on circle plus label | Never seen |
| `hint-cut` | The gray hint needs more room than the box has | A long hint. Shorten it, or `text-overflow: ellipsis` | Never |
| `shortened` | "…" hides words and no `title` gives them | `truncate` where there is room to wrap | The full words are one tap away |
| `code-split` | A code, date or phone number with a dash is on two lines | Browsers break at dashes. `white-space: nowrap` around it | Never |
| `squashed` | An icon, circle or square that is narrower than it is tall | A flex child that shrinks. `flex-shrink: 0` | An upright pill drawn on purpose |
| `image-stretched` | Drawn proportions over 4% off the picture's own | Width and height set, no `object-fit` | A texture or gradient |
| `row-not-level` | Two controls side by side, 1 to 11px different in height, or 1 to 9px off level | Two button sizes in one row | A small icon button inside a tall row, on purpose |
| `fields-not-level` | Boxes to type in, side by side, one 2 to 40px lower | One label wraps to two lines. Align the boxes, not the labels | Never seen |
| `off-the-line` | In a stack, one block starts 1 to 7px off the line the others share | A stray margin or padding | A quote or icon pulled out on purpose |
| `widths-differ` | Two boxes on top of each other start level and end 2 to 60px apart | Different `max-width` | Never seen |
| `slides-unseen` | On a touch screen, a row slides but its next item starts exactly at the edge | Items that fill the row. Let the next one peek in | Arrows or dots already show it |

## What no rule knows

Taste, color, wrong words, two lines beside an empty column, content that jumps while it loads, pictures drawn on a
canvas, anything inside an iframe or a closed web component. See [look.md](look.md).
