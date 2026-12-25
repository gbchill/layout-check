# Testing

## Run the tests

From a folder that has Playwright installed (with Chromium and WebKit):

    node <repo>/tests/rules.mjs    # every rule: a page with the fault, and the same page without it
    node <repo>/tests/run.mjs      # the whole check on a made-up bike shop

`rules.mjs` also fails when a rule has no test or no row in `references/rules.md`. `run.mjs` checks that pages are found,
that no save reaches the server, that nothing signs out, that long names and pop-ups are tried, that an ignored finding
needs a reason, and that a page behind a sign-in is reported as not checked.

## Results, 2026-12-24, version 0.1.0

Windows 11, Node 24, Playwright 1.62.1.

**Faults made on purpose** (`selftest`)

| Pages | Noticed |
|---|---|
| A real staff app, 8 pages at 2 sizes, first try | 82 of 94 (87%) |
| The same pages, after closing the holes that showed | 76 of 76 |
| 12 other pages of that app at 3 sizes, **never used for tuning** | 131 of 141 (93%) |
| A public website, 7 pages at 2 sizes, **never used for tuning** | 45 of 45 |

The number to trust is the one from pages it had not seen: **176 of 186, 95%**. Two more holes were closed after that. The
total went from 94 to 76 because some "faults" changed nothing anyone could see, and no longer count. The faults are of
twelve kinds that we thought of, so this says nothing about other kinds.

**A real app, before and after its layout was repaired** (a private front-desk app)

| | Broken | Untidy |
|---|---|---|
| Older version, 10 pages at 3 sizes | 3 | 23 |
| Repaired version, 12 pages at 4 sizes | 0 | 7, all one false alarm |
| Repaired version after fixing that false alarm, 7 pages at 5 sizes | 0 | 0 |

Its layout had been repaired with an earlier, private version of these rules, so a clean result there is no surprise. The
findings on the older version are the useful part: they include a Refund button out of sight on tablets, a Delete button cut
at the edge of a phone, and codes hidden behind "…".

## Not tested

- The skill followed from start to finish by an agent in a fresh session, with or without it for comparison
- Codex, Cursor and other agents, and installing through `/plugin marketplace add`
- Signing in by hand to a real app (the test signs in without a person)
- macOS
- Right-to-left pages, dark mode, zoomed text, very large pages
- Apps other than the ones above. Expect false alarms, and please report them
