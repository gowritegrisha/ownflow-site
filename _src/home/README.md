# The home and pricing pages' sources

`index.html`, `home-v4.css` and `home-v4.js` at the repo root are built from this folder, and `pricing.html`, `pricing-v2.css` and `pricing-v2.js` from `_src/pricing/`, by the one build here. Edit the sources, build, and commit both. Don't edit the outputs by hand.

Jekyll doesn't publish folders that start with `_`, so nothing here is served.

The page is "Just say the word": a hero with one dictation pill, five jobs (say it, fix it, catch it, ask it, done) where the scroll position picks the scene, the apps the agents act in, the iPhone keyboard, the plans and four questions, and a closing line.

## Files

| File | What it holds |
| --- | --- |
| `landing-v4.src.html` | The page. `<!--@name-->` takes `name.html`. `[[i name]]` is a line icon and `[[s name colour]]` a brand mark, both from `icons.json`. `[[w a sentence]]` wraps each word, so the script can show them in turn. |
| `mail-head.html`, `meet.html` | The two windows that appear twice: the mail and the call. |
| `orbit.html` | The eight marks around the Ownflow mark, with where each one ends up. |
| `json-ld.html`, `symbols-v4.html` | The structured data, and the SVG symbols (Gmail, the Ownflow eclipse). |
| `icons.json` | Line icons (`ui`) and Simple Icons paths (`brand`). |
| `lines.json` | The lines about calls and recordings, each in two wordings (see below). `{{name}}` in the page and in `json-ld.html` takes one. |
| `v4.css` | Becomes `home-v4.css`. |
| `v4.js` | Becomes `home-v4.js`. The hero's sound columns, the closing squares, the job scenes, the phone and Pause. `[[d name]]` in it is an icon's path. |
| `build.py` | Writes the three outputs. |
| `tools/check-home-v4.mjs` | Checks the built home page in headless Chrome or WebKit through Playwright. |
| `tools/check-pricing.mjs` | The same for the pricing page. |
| `tools/serve-home.mjs` | Serves the repo, for the checks and for a preview. |
| `landing-v3.src.html`, `v3.css`, `core.js`, `v3.js`, `symbols.html`, `gly.html`, `phone.html`, `tools/check-home.mjs` | The previous page. Nothing builds them any more. They stay so that `home.css` and `home.js` can be rebuilt from history. |

The pricing page's files, in `_src/pricing/`:

| File | What it holds |
| --- | --- |
| `page.src.html` | The page. `<!--@name-->` takes `name.html` from the same folder, and `{{name}}` a line from `lines.json`. |
| `free.html` | Free: dictation on the Mac, and on iPhone. |
| `write.html` | Write, with the text of each Rewrite style on its button (`data-out`). |
| `know.html` | Know: connected apps and a question. |
| `json-ld.html` | The structured data. |
| `pricing.css` | Becomes `pricing-v2.css`. |
| `pricing.js` | Becomes `pricing-v2.js`: the currency switch, the two paid buttons while payments are off, and the pictures. |

The pricing page keeps the home page's rules below, except that its sections carry no `data-section-view`, so it reports none. Its keyboard picture is `assets/pricing/keyboard.webp`. It loads no billing script and starts no sign-in (see "The pricing page" in the root README).

The older `home.css` and `home.js` stay in the repo root too: a visitor's cached `index.html` may still ask for them, and they make a quick rollback.

The font is `fonts/onest.woff2`, the five phone screens are `assets/home/*.webp`, the header logo is `lockup-dark.svg` and the share picture is `og-word.png`. No `data:` URLs.

## Build

```sh
python3 -I _src/home/build.py
```

A second run changes nothing. `_tests/home.test.mjs` fails if the committed files differ from what the sources build.

## Two wordings of the lines about calls and data

`lines.json` holds the Free line, the answer to "Who can hear my recordings?", the sign-in sentence of `download.html` and the pricing page's data lines (`pricing_*`), each as `design` (the approved page) and `today` (the app as it is released now). The build publishes `LINES` in `build.py`, `today` now. To publish the other one, change `LINES`, build, run the tests and commit the outputs. `python3 -I _src/home/build.py /tmp/x --lines=design` builds the other wording into a folder to look at. The build also sets that sentence in `download.html`, which is otherwise written by hand.

## Check

From the repo root, with Node 22 and Google Chrome (`CHROME_PATH` picks another one):

```sh
node --test --test-force-exit --test-concurrency=1 _tests/*.test.mjs
node _src/home/tools/serve-home.mjs 8090 &
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-home-v4.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
kill %1
gzip -9c index.html home-v4.css home-v4.js | wc -c    # 70000 or less
```

Name the test files: `node --test _tests/` runs no test on Node 22. Run one browser at a time. The checker takes a few minutes per engine and writes screenshots to the folder you give it, which has to be outside the repo.

## Preview

```sh
node _src/home/tools/serve-home.mjs 8369
```

Then open `http://127.0.0.1:8369/`. It serves the files as they are in the working tree.

## Rules the page keeps

- Nothing loads from another host. No microphone, storage or network calls in the script.
- The six funnel ids and their targets are pinned by `_tests/analytics.test.mjs` and `_tests/home.test.mjs`. On this page they come in this order: `home-header_download`, `home-hero_download`, `home-meetings_link` (the "Catch it." job), `home-connect_ai_link`, `home-close_download`, `home-pricing_link` (footer).
- Every link, button and summary has a `data-cta-id`. Change a button's icon by changing the path's `d`, not by replacing its content: `analytics.js` finds the button from the node that was clicked, and a replaced node is off the page by then.
- `<main id="main">` holds only sections, each with an `id` and `data-section-view`: `top`, `jobs`, `agents`, `iphone`, `price`, `close`. `#dictation` and `#meetings` stay, because the other pages link to them.
- Pause stops every motion on the page, and every scene and the phone come to rest on their last frame.
- With reduced motion, `?still=1` or no JavaScript, the five scenes stand one below the other in their last frame, and the phone shows its last screen. The script reads only `?still`; `analytics.js` removes other query names.
- `og-word.png` (1200 × 630) is the share picture of this page only. The other pages keep `og.png`.
- A first visit's analytics banner shows only while `#jobs` is above the screen (see `analytics.js`), so it covers neither the hero nor a scene. `_tests/home.test.mjs` and the checker start without a stored choice to see it; the other checks store "denied" first.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- No people in photos or drawings. The call shows Google Meet with cameras off.
- No sign-up form: "Download for Mac" goes to `download.html`, "Send myself the Mac link" opens a mail, "Log in" goes to `account.html`.
- The description in the structured data, the home lines in `llms.txt` and `llms-full.txt`, and the page tags say only what the page says.
