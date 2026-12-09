# The home page's sources

`index.html`, `home.css` and `home.js` at the repo root are built from this folder. Edit the sources, build, and commit both. Don't edit the three outputs by hand.

Jekyll doesn't publish folders that start with `_`, so nothing here is served.

## Files

| File | What it holds |
| --- | --- |
| `landing-v3.src.html` | The page. `<!--@name-->` takes `name.html`. |
| `symbols.html`, `gly.html` | Inline SVG symbols and the Ownflow mark. |
| `v3.css` | Becomes `home.css`. |
| `core.js`, `v3.js` | The demo engine, then the page's own script. Together they become `home.js`. |
| `phone.html` | An iPhone fragment that came with the sources. The page doesn't include it. |
| `build.py` | Writes the three outputs. |
| `tools/check-home.mjs` | Checks the built page in headless Chrome. |

## Build

```sh
python3 -I _src/home/build.py
```

A second run changes nothing. `_tests/home.test.mjs` fails if the committed files differ from what the sources build.

## Check

From the repo root, with Node 22 and Google Chrome (`CHROME_PATH` picks another one):

```sh
node --test --test-force-exit --test-concurrency=1 _tests/*.test.mjs
python3 -m http.server 8090 --bind 127.0.0.1 &
node _src/home/tools/check-home.mjs http://127.0.0.1:8090/ "$(mktemp -d)"
kill %1
gzip -9c index.html home.css home.js | wc -c    # 70000 or less
```

Name the test files: `node --test _tests/` runs no test on Node 22.

`check-home.mjs` takes about 13 minutes with all four configurations. A third argument runs fewer: `1440:r,390:r` is Reduce Motion only, and `none` keeps just the width, keyboard, share-button and host checks (2 minutes). It writes screenshots to the folder you give it, which has to be outside the repo.

## Rules the page keeps

- Nothing loads from another host. The font is `fonts/onest.woff2`.
- No microphone, storage or network calls in the demos.
- The six `data-cta-id` values and their order are pinned by `_tests/analytics.test.mjs`.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- No sign-up form: every call to action downloads the Mac app.
