# Contributing

The best contribution is a fault the check missed, or a good page it blamed, as a few lines of HTML.

1. Add it to `CASES` in `tests/rules.mjs`: the page with the fault, and the same page without it. Watch it fail.
   Make the fault a clear one: letters are a little taller or shorter on another computer.
2. Fix the rule in `skills/layout-check/scripts/rules.js`. A new rule also needs a row in `references/rules.md`; the
   tests check that both name the same rules.
3. From a folder that has Playwright installed, run `node <repo>/tests/rules.mjs` and `node <repo>/tests/run.mjs`.
4. Try it on a real app before calling it done. A rule that is right on a test page is often noisy on a real one.

Keep `SKILL.md` short. Use only code, text and pictures you made or may share, and no real customer data.
