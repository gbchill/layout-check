# layout-check

**An agent skill that finds layout faults by measuring, not by glancing at a screenshot.**

Ask an AI if a screen looks right and it usually says yes. A button 14px off center, a name cut in half, a menu that opens
below the edge of a tablet: they all pass as "looks good". `layout-check` opens every page of your web app at real device
sizes, measures where everything is, and hands your agent a list with a picture of each fault.

![Three phone screens of a made-up bike shop, each with a red ring around a fault: a long name cut off, the word Save too far right in its button, and a menu that opens past the bottom of the screen](docs/finds.png)

*A made-up bike shop on a phone. The red rings are drawn by the check.*

Works with Claude Code and other agents that read [Agent Skills](https://agentskills.io/specification). The script also
runs on its own.

## How does it know?

It asks the browser where everything is, and does the math. This button has 35px of space on the left of the word and 7px on
the right, so the word sits 14px too far right:

<img src="docs/measures.png" width="560" alt="The Save button enlarged. Found: 35px on the left, 7px on the right. Fixed: 19px on both sides">

**Does it use AI to read the screenshots?** Not to find things. There are two separate steps, on purpose:

1. **Finding: no AI.** A script compares numbers. The same page always gives the same answer, and it needs no approved
   screenshots to compare with.
2. **Judging: your agent.** It opens the picture of each finding, tells real faults from things done on purpose, then looks
   over every page for what no rule can know, such as taste, wording and meaning.

## What it does

- **Finds your pages** by following links, one of each kind (`/orders/1` stands for all orders).
- **Uses the space people really have:** nine sizes from a small phone to a desktop, with the browser's own bars taken off.
  iPad and iPhone sizes run in Safari's engine.
- **Tries very long names.** The first row of each list gets a 35-letter name. Most layouts only break on real data.
- **Opens things** (`--open`): menus, pop-ups and tabs, and the buttons inside them.
- **Stops saves.** Every request that isn't a plain read is stopped before it leaves the browser (two exceptions below).
- **Says what it didn't check.** A page behind a sign-in is never reported as clean.
- **Tests itself on your app** (`selftest`): breaks your pages on purpose, in the browser only, and tells you how many of
  those faults it noticed.

## What you get

A list, worst first. Each line says what is wrong, by how much, on which screens and on which page:

```
!! text-cut | Maximiliana Vandenberghe-Whittington | 141px of it is hidden | laptop,phone,ipad-wide | /rentals
!! popup-past-screen | Merge two customers Show old customers | out of reach | laptop,phone,ipad-wide | /customers | after: More
 ! off-center | Save | 14px too far right | laptop,phone,ipad-wide | /settings
NOT CLEAN: 2 broken, 1 untidy, 0 ignored · 15 screens, 21 things opened · 27s
```

A ringed picture of each finding, and one sheet per screen size with every page side by side, for your agent (and you) to
look over:

![A sheet with five phone screens of the bike shop side by side: today, customers, rentals, settings and one customer](docs/sheet.png)

## The 25 rules

Six of them, found and fixed:

![Six faults, each ringed in red beside its fixed version: a button out of sight, words on top of words, a circle squashed into an oval, one field lower than the other, a code broken over two lines, and two buttons with different heights](docs/rules.png)

All of them:

| Can't be read or reached | Works, but looks wrong |
|---|---|
| Words cut off by a box | Words or icons off center in a button |
| Words on top of other words | Uneven gaps between things in a row |
| Something lying over words | A line that misses the middle of a circle |
| A few letters on each line | Two buttons side by side, almost the same height |
| Words running out of a button | Two fields side by side, one lower |
| A list wider than its box, with buttons out of sight | A block a few pixels off the line the others share |
| A button cut at the edge | Boxes in a stack that end at different widths |
| A pop-up with buttons no scrolling can reach | Circles and icons squashed into ovals |
| A bar lying over the last button | Pictures drawn in the wrong proportions |
| A bar lying over the menu | A code, date or phone number broken over two lines |
| Something sticking out of its card | Words shortened with "…" and no way to see the rest |
| A page that slides sideways | A hint longer than its box |
| | A sliding row that doesn't show it slides |

[references/rules.md](skills/layout-check/references/rules.md) says how each one knows, the usual fix, and when it is a
false alarm.

## Install

**Claude Code**, as a plugin:

    /plugin marketplace add gbchill/layout-check
    /plugin install layout-check@layout-check

**Any agent:** copy the folder `skills/layout-check` into your project, to `.claude/skills/` for Claude Code or
`.agents/skills/` for Codex and Cursor.

Then ask: *"Run layout-check on my app at localhost:3000."*

**Without an agent:** it needs Node 18 or newer, and Playwright in your project.

    node skills/layout-check/scripts/check.mjs setup                        # what is missing?
    node skills/layout-check/scripts/check.mjs run http://localhost:3000    # the check
    node skills/layout-check/scripts/check.mjs selftest http://localhost:3000

The report and pictures go to `.layout-check/`, which git ignores. It ends with 0 (clean), 1 (findings) or 2 (something
wasn't checked), so it also works in CI.

**Try it now** on the made-up bike shop in this repo, which has three faults put in:

    node tests/bike-desk.mjs 4100 faulty
    node skills/layout-check/scripts/check.mjs run http://localhost:4100 --open

## Pages behind a sign-in

    node skills/layout-check/scripts/check.mjs login http://localhost:3000/login

A window opens; you sign in and close the tab. The session is saved in `.layout-check/auth.json`. **It works like a
password:** use a test account, don't share the file, and delete it with `check.mjs logout`.

## How good is it?

Breaking pages of a real app that it had never been tuned on, it noticed **176 of 186** faults (95%). Every rule also has
a page with the fault and a page without it in the tests. How that was measured, and what was never tested:
[docs/TESTING.md](docs/TESTING.md).

**What it can't see:** taste, color, wrong words, content that jumps while it loads, drawings on a canvas, and anything
inside an iframe or a closed web component. "Clean" means "none of these 25 rules found anything", not "perfect".

**Use a test site.** Two kinds of saves are not stopped: over a WebSocket, and apps that save with a plain GET.

## Other tools

- **Percy, Chromatic, Applitools** compare today's screen with an approved picture. Great for "did anything change?". A
  fault that was already in the approved picture stays there. `layout-check` needs no approved picture.
- **[Boxy](https://github.com/luptonm/boxy)** adds layout checks to Playwright tests you already have.
- **[ReDeCheck](https://github.com/redecheck/redecheck)** is the research tool that showed
  layout failures can be found without a baseline.
- **[frontend-visual-qa](https://github.com/daymade/claude-code-skills)** is a broader visual audit skill.

[MIT](LICENSE). Found a fault it missed? [CONTRIBUTING.md](CONTRIBUTING.md): a few lines of HTML are the best bug report.
