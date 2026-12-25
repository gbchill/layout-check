---
name: layout-check
description: Use when a screen, button, list, form or pop-up in a web app was added or changed, before calling UI work done, before a release, or when someone says something looks off, cut off, squashed, uneven, overlapping or not centered, or asks for a layout or UI audit on phones, tablets and computers. Needs the app running and a browser. Not for choosing a new design.
license: MIT
---

# layout-check

A screenshot that "looks fine" hides a button 10px off center. So measure first, then look.

1. **The script measures.** It opens every page at real device sizes, puts very long names in the data, and compares
   positions in pixels against 25 rules. No AI, so the same page always gives the same answer.
2. **You look.** You open the pictures it took and judge what no rule can: taste, meaning, and whether a finding matters.

Neither is enough alone. Paths such as `scripts/check.mjs` are relative to this skill's folder; run the commands from the
user's project.

## 1. Set up

    node <skill>/scripts/check.mjs setup

If something is missing it prints what it would install. That changes the project, so ask first, then add `--install`.

The app must be running. Use a local or test site with made-up data. For pages behind a sign-in, ask the user to run this
themselves, sign in, and close the tab (never ask for a password):

    node <skill>/scripts/check.mjs login http://localhost:3000/login

## 2. Run

    node <skill>/scripts/check.mjs run http://localhost:3000 --pages /orders    # after changing that page
    node <skill>/scripts/check.mjs run http://localhost:3000                    # every page it can reach by links
    node <skill>/scripts/check.mjs run http://localhost:3000 --open             # before a release: buttons, menus, pop-ups too

- It finds pages by following links. **List the routes in the source yourself and compare**; add what no link leads to
  with `--also /a,/b`.
- `--open` presses buttons. Saves are stopped in the browser, but a page that saves with a plain GET or over a WebSocket is
  not protected. Test data only.
- If it says a POST was stopped and a page came up empty, that app reads its data with a POST: add `--allow-post /graphql`.
- Long runs go in the background. The answer is in `.layout-check/report.md`.

Ends with 0 (clean), 1 (findings) or 2 (**something was not checked**: say so, and fix that first).

## 3. Judge every finding

Open its picture in `.layout-check/findings/` (the red ring marks it) and decide:

- **Real:** find the cause with the `tag` in the report. [references/rules.md](references/rules.md) has the usual cause and
  fix for each rule. Fix the shared piece, then check the other places that use it.
- **On purpose, or a false alarm:** say which, and why. Only then add it to `layout-check.json` in the project:

      { "ignore": [{ "rule": "shortened", "what": "the exact words from the report", "why": "opens in full on tap" }] }

  Never turn a rule off because it is noisy on one page. Never ignore something you didn't open.

## 4. Look for what it can't measure

Open **every** file in `.layout-check/sheets/` and go through [references/look.md](references/look.md). Do this when the
result says CLEAN too. Name each sheet you looked at.

## 5. Fix, and run again

Fix only what the user asked you to fix; list the rest. After a fix, run the changed pages at every size: a fix for a phone
often breaks a tablet. Show before and after as whole screens, not cut-outs.

## 6. Report

In this order: what is broken, what is untidy, what was **not** checked, what you looked at by eye. Give sizes and pages.

If asked how far to trust it, run `check.mjs selftest <url>`: it breaks the user's own pages on purpose and counts what gets
noticed. Give that number, and say that it covers only the kinds of faults the rules know.

| Tempting to say | Say instead |
|---|---|
| "The layout is perfect" | "No findings from 25 rules on 12 pages at 9 sizes, and I looked at the sheets" |
| "Clean", after exit code 2 | "Clean except these pages, which I couldn't check" |
| "That was already like that" | List it. They want to know |

## Settings (optional): `layout-check.json` in the project

    {
      "pages": ["/settings/billing"],
      "sizes": { "shop-tablet": { "width": 1280, "height": 620, "touch": true } },
      "allowPost": ["/graphql"],
      "skip": ["#chat-widget"],
      "off": [],
      "ignore": []
    }

`sizes` adds to the built-in ones (same name replaces it). Ask which devices the users really have, and add those.
