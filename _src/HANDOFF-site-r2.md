# Handoff: website r2 (Home flow, language button, plan comparison)

Final handoff of the first session, 24 December 2026, which stopped at its context limit. Task `task_e5d693734537`. Delete this file before the pull request is marked ready.

## Goal and done when

Build the approved design r2 (item 560) from `~/.claude/handoffs/site-flow-2026-12-24/frozen/r2` (`SPEC.md`, `SHA256SUMS`, hash starts `4ecf14072a95`, verified on 24 December). Done when the "Done means" list in `SPEC.md` holds in Chrome and WebKit, the repo checks pass at the head, and the pull request has a `Tier:` line, pictures at phone and desktop widths and a way to open it locally. Then report the PR number and full head SHA. The coordinator asks Ownflow Design to compare and starts the reader.

Branch `gowritegrisha/site-r2`, from `main` at `ec91660`. No pull request yet, nothing pushed.

## Rules from the task

- Check `claude auth status --json` first: the email must be the personal Gmail, never `@amiro.health`.
- Never push to `main` or merge a pull request. `main` is the live site.
- Use `GH_TOKEN=$(gh auth token --user gowritegrisha)`. Use no port 8412. Run browser sweeps with `nice`, one at a time.
- Write nothing into the Claude memory folder. No subagents except small search or reading ones.
- State 1 of the comparison may be live only while the server is on `observe`. Say so in the PR.
- When the PR is open, close PR 45 with one line naming it. Do not finish its fixes. Do not touch PR 34's branch.
- Not in scope: state 2, Max on the sale day, sign-up on the site, translation.

## Left to do, in order

1. `_src/home/tools/touch-home.mjs` was never updated. In `state()` use `(document.querySelector('#tip b')||document.querySelector('#tip')).textContent`. The words now end with a period (`Held down for you.`, `Keep holding.`, `Let go to hear it.`). The swipe case can't expect an unchanged line, because the scene's own show changes it: check the line is none of those three.
2. `_src/home/tools/check-home-v6.mjs` still has old probes: `clock(p)` reads `#clk` (use `p.evaluate(() => Math.round(clock * 100))`), `noteContrast` reads `.note` (use `.cue[data-cue=dictation] small`), the no-JavaScript case looks for `.lang` (now `.lng`), and the phone pill formula is now `min(150, max(116, h * 0.165))`.
3. `_src/home/tools/apart-home.mjs` reports hidden text: the four other job descriptions have `opacity: 0` and are still hit-testable. Use `elementsFromPoint` (document and shadow roots) and take the first element that `shown()` accepts.
4. Fix one real overlap. At 600px wide or less and 781px high or more, the call card (`top:180px`) covers the bottom of both tiles and their names in Catch it and Ask it (tiles are 186px high from 10px). `SPEC.md` names this as a fault. In `_src/home/v6.css` change `.tiles{grid-template-rows:186px}` to `164px`, build, look at 390x844. The draft had the same numbers, so say it in the PR. On short phones (390x664) the card covers the whole call by design (rule 4, "a card that belongs there"); leave it and mention it.
5. Rerun apart, check-home and touch in both engines, then the Node suites.
6. `git merge origin/main`. PRs 44 and 37 are merged. PR 37 changed `_tests/home.test.mjs`, `_src/home/README.md`, `llms.txt`, `llms-full.txt`, `analytics.js`, `_tests/billing.test.mjs` and added `_tests/pages.test.mjs`. Check whether PR 46 is in too. Build and rerun everything.
7. Pictures into `_preview/` (add a line each to `_preview/README.md`), at 1440 and 390: home, Say it, comparison, plus pricing at 1440. Script: `~/.claude/handoffs/site-r2-build/pictures.mjs`.
8. Delete this file, push, open the PR. Draft body: `~/.claude/handoffs/site-r2-build/pr-body.md` (fill `PICTURES`, `PRNUMBER`, `WEIGHT`, `CHECKS`; add the tiles change). Title idea: "Home: one line under every scene, a small language button, and the plans compared in the open". End it with the attribution line from the session reminder.
9. Close PR 45, then report with `worker_done`.

## Done so far

Run `git log --oneline ec91660..HEAD`. In short: the draft sources were ported byte for byte; review fixes; the stylesheet folded together; new asset names `home-v6.*` and `pricing-v3.css` with the old files restored as on `main`; repo tests and `try-home`, `check-pricing` updated; a new `apart-home`; both READMEs.

## State of the checks

Before the merge of `main`:

| Check | Result |
| --- | --- |
| `node --test` home 58, pricing 36 | all pass |
| all of `_tests/*.test.mjs` (270) | only 4 `auth-callback` cases fail, the same 4 on untouched `main`; 5 skipped |
| `try-home` Chrome and WebKit | 312 checks each; all pass after two fixes to the checks (re-run of only the changed cases) |
| `check-pricing` Chrome and WebKit | 262 of 262 each |
| `steady-home` Chrome and WebKit | 276 comparisons each, all steady |
| `check-home-v6`, `touch-home` | fail on old probes in the tools (items 1 and 2) |
| `apart-home` | items 3 and 4 |

Home files: 69,770 bytes gzipped by Node, limit 70,000 (`main` 68,479, draft 71,618). `gzip -9` from the shell gives a smaller number than the test, so use the test. Re-check after the merge.

## Decisions

- All five scenes show themselves once (rule 3); the draft did it only for Say it. The flag is separate from `.mine`.
- "There's your answer" and "You decide" come from the card's `said` callback, not the first touch. Demo taps stop after a take-over.
- A language picked in the hero un-mutes, since the hero lost its sound button.
- The stop icon shows next to "Stop": a rule of the old language bar had hidden it.
- On phones the pricing sky turns to rose 1.5% higher, or "Max" fails 4.5:1.
- The language list is written once in the HTML and copied by the script, to stay under the weight limit.
- First table row is "Dictation and calls on your Mac" (Mac 0.7.0).

## Report, do not change

- Home still says free "on Mac and iPhone" (hero line and Free). The iPhone app isn't public.
- In Catch it, after the recording ends the line still says "Listen" while Stop glows. The design has no words for it.

## How to run

```sh
python3 -I _src/home/build.py
node --test --test-force-exit --test-concurrency=1 _tests/*.test.mjs
node _src/home/tools/serve-home.mjs 8371 &
PLAYWRIGHT_MODULE="$(npm root -g)/playwright" nice -n 10 node _src/home/tools/try-home.mjs http://127.0.0.1:8371/ chrome
~/.claude/handoffs/site-r2-build/sweeps.sh ~/.claude/handoffs/site-r2-build
```

WebKit needs `playwright-core@1.58.2` (the global 1.59.1 wants a WebKit that isn't installed). It is in `~/.claude/handoffs/site-r2-build/pw`.

## Do not repeat

- Don't edit built files; edit `_src/` and build.
- Don't compare sizes with Python or shell gzip.
- The test helper `press` scrolls, and a scroll closes the language list: use `tap`.
- A scene's line starts at "Your turn" before its show, so wait for `demo` first.
- Don't print the whole `auth-callback` failure output: each error is huge.
