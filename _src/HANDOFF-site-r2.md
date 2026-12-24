# Handoff: website r2 (Home flow, language button, plan comparison)

Temporary file. Delete it before the pull request is marked ready.

## Goal and done when

Build the approved design r2 (item 560) from the frozen folder `~/.claude/handoffs/site-flow-2026-12-24/frozen/r2` (`SPEC.md`, `SHA256SUMS`, hash starts `4ecf14072a95`). Done when the "Done means" list in `SPEC.md` holds in Chrome and WebKit, the repo checks pass at the head, and the pull request has a `Tier:` line, pictures at phone and desktop widths and a way to open it locally. Then report the PR number and full head SHA.

Branch: `gowritegrisha/site-r2`, from `main` at `ec91660`. No pull request yet.

## Order and limits

- Never push to `main` or merge. It is the live site.
- Ships after PRs 44 and 37. Merge `main` in after both are up, before the final report. PR 37 changes `_tests/home.test.mjs` and `_src/home/README.md`.
- State 1 of the comparison may only be live while the server is on `observe`. Say so in the PR.
- When the PR is open, close PR 45 with one line naming it. Do not finish its fixes. Do not touch PR 34's branch.
- Use `GH_TOKEN=$(gh auth token --user gowritegrisha)`. Use no port 8412. Run browser sweeps with `nice`. The laptop gets very loaded.
- Write nothing into the Claude memory folder.

## Done

- Commit `1291e41`: draft sources ported; the built files matched the frozen draft byte for byte.
- Commit `d966a9f`: review fixes (see "Decisions").

## Left

1. CSS cleanup. Dead rules for `.lang`, `.hear`, `.hl`, `.sl`, `.hear3`, `.fxa`, `.tip`, `.note`, `.ro`, `.wh`, `.snd em`, and the appended block that overrides itself. Required: the draft was 70,966 bytes gzipped and the limit is 70,000 (`main` was 67,867). Compare geometry before and after at several sizes.
2. Rename to `home-v6.css`, `home-v6.js` and `pricing-v3.css`, keeping `home-v5.*` and `pricing-v2.css` as they are on `main` for cached visitors. Rename the sources and `check-home-v5.mjs` to match (PR 40 did the same).
3. Update checks: `_tests/home.test.mjs` (CTA ids gain `home-hero_more` before `home-hero_pause`; 9 `data-try` buttons; `.note` is gone; `.stop` now also matches the hero button, so use `.end .stop`), `_tests/pricing.test.mjs` (drop `compare` CTA id and `press("summary")`; sections are plans, compare, included, max, cmp, data), `_tests/analytics.test.mjs` (CTA id list), and `_src/home/tools/*.mjs`.
4. Add checks: no overlap in five scenes at 390, 768, 1280, 1440, 1920; language list keys and focus; pill width; browser language; each scene shows once; every table cell; 320 px without sideways scroll; comparison fits one screen at 1280×720 and 390×844; prices visible at 1440×900.
5. READMEs (root and `_src/home/`): new names, CTA ids, checks.
6. PR, pictures in `_preview/`, close PR 45, merge `main`, report.

## Current state

- Checks have not been run on the new code. The built files are current for `d966a9f`.
- Baseline on `main` (home and pricing tests) was running into `baseline-main.log` in the chat scratch folder.
- WebKit: the global Playwright 1.59.1 wants WebKit 2272, but 2248 is installed. Use `playwright-core@1.58.2`, installed with `--ignore-scripts` into a scratch folder, through `PLAYWRIGHT_MODULE`.

## Decisions

- Rule 3 ("a scene shows itself once"): the draft only did this for Say it. All five now do, with a flag separate from `.mine`.
- "There's your answer" and "You decide" come from the card's `said` callback, not from a first touch.
- Picking a language in the hero un-mutes, because the hero no longer has a sound button.
- The first table row reads "Dictation and calls on your Mac" (Mac 0.7.0, "Switches" table).
- The home page's hero line still says "free on Mac and iPhone". It was on `main` before and is outside r2. Report it, do not change it.
- After a recording ends in Catch it, the line still says "Listen" while Stop glows. That is the design's copy. Mention it to Design, do not invent words.

## How to verify

```sh
python3 -I _src/home/build.py
node --test --test-force-exit --test-concurrency=1 _tests/home.test.mjs _tests/pricing.test.mjs _tests/analytics.test.mjs _tests/addresses.test.mjs
node _src/home/tools/serve-home.mjs 8369
```

## Read first

`SPEC.md`, then `_src/home/README.md`, then `git log -p ec91660..HEAD -- _src`.
