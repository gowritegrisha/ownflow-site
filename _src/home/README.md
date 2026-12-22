# The home page's sources

`index.html`, `home-v4.css` and `home-v4.js` at the repo root are built from this folder. Edit the sources, build, and commit both. Don't edit the three outputs by hand.

Jekyll doesn't publish folders that start with `_`, so nothing here is served.

The page is "one working day": a sunrise hero with a race between typing and talking, then morning (dictation in any app and language), midday (a call written down), afternoon (a follow-up draft), an iPhone evening, and a night section with the plans and four questions. The background moves from sunrise to night, so don't reorder the sections or give one its own background. The design is frozen in `~/.claude/handoffs/ownflow-home-frozen/day-r1/` (Home's hand-off folder, not in this repo).

## Files

| File | What it holds |
| --- | --- |
| `landing-v4.src.html` | The page. `<!--@name-->` takes `name.html`. `[[i name]]` is a line icon and `[[s name]]` a brand mark, both from `icons.json`. |
| `json-ld.html`, `symbols-v4.html` | The structured data, and the SVG symbols (Gmail, Meet, the Ownflow eclipse). |
| `lane-marco.html`, `lane-leo.html`, `lane-you.html` | The three voice tracks of the call window. |
| `keys.html` | The rows of the iPhone keyboard. |
| `icons.json` | Line icons (`ui`) and Simple Icons paths (`brand`). |
| `v4.css` | Becomes `home-v4.css`. |
| `v4.js` | Becomes `home-v4.js`. The race and the four scenes that play once. |
| `build.py` | Writes the three outputs. Also holds `SAY_SECONDS`. |
| `tools/check-home-v4.mjs` | Checks the built page in headless Chrome or WebKit through Playwright. |
| `tools/serve-home.mjs` | Serves the repo for that check. |
| `landing-v3.src.html`, `v3.css`, `core.js`, `v3.js`, `symbols.html`, `gly.html`, `phone.html`, `tools/check-home.mjs` | The previous page. Nothing builds them any more. They stay so that `home.css` and `home.js` can be rebuilt from history. |

The older `home.css` and `home.js` stay in the repo root too: a visitor's cached `index.html` may still ask for them, and they make a quick rollback.

The font is `fonts/onest.woff2`, the three app icons are `assets/home/*.webp`, and the header and footer logo is `lockup-dark.svg`. No `data:` URLs.

## Build

```sh
python3 -I _src/home/build.py
```

A second run changes nothing. `_tests/home.test.mjs` fails if the committed files differ from what the sources build.

## The 8 seconds

The race says the 20-word email takes 8 seconds to say. That is speaking time at 150 words a minute, not a measurement of Ownflow. After someone times it on a real Mac, change `SAY_SECONDS` at the top of `build.py` and rebuild. The race label, both clocks, the typed text shown without JavaScript and the script all follow. The FAQ answer "How did you time the email?" is plain text: change it by hand if the benchmark changes.

## Check

From the repo root, with Node 22 and Google Chrome (`CHROME_PATH` picks another one):

```sh
node --test --test-force-exit --test-concurrency=1 _tests/*.test.mjs
node _src/home/tools/serve-home.mjs 8090 &
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
kill %1
gzip -9c index.html home-v4.css home-v4.js | wc -c    # 70000 or less
```

Name the test files: `node --test _tests/` runs no test on Node 22. Run one browser at a time. The checker takes about a minute per engine and writes screenshots to the folder you give it, which has to be outside the repo.

## Rules the page keeps

- Nothing loads from another host. No microphone, storage or network calls in the script.
- The six funnel ids and their targets are pinned by `_tests/analytics.test.mjs` and `_tests/home.test.mjs`. On this page they come in this order: `home-meetings_link` (header, Calls), `home-header_download`, `home-hero_download`, `home-close_download`, `home-pricing_link` (footer), `home-connect_ai_link` (footer).
- Every link, button and summary has a `data-cta-id`, the race button included (`home-race_skip`, then `home-race_again`). The button takes its new id after the click is handled, because `analytics.js` reads the id during the click.
- `<main id="main">` holds only sections, each with an `id` and `data-section-view`. The first is `top`. `#dictation` and `#meetings` stay.
- `og-day.png` (1200 × 630) is the share picture of this page only. The other pages keep `og.png`.
- A first visit's analytics banner waits for `#top` to leave the screen (see `analytics.js`). `_tests/home.test.mjs` and the checker start without a stored choice to see it; the other checks store "denied" first.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- With reduced motion, `?still=1` or no JavaScript, every scene shows its finished picture. The race then shows second 8. The script reads only `?still`; `analytics.js` removes other query names.
- No people in photos or drawings, and no drawn shortcut key.
- No sign-up form: "Download for Mac, free" downloads, "Send myself the Mac link" opens a mail, "Log in" goes to `account.html`.
