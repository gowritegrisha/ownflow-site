# The home and pricing pages' sources

`index.html`, `home-v7.css` and `home-v7.js` at the repo root are built from this folder, and `pricing.html`, `pricing-v3.css` and `pricing-v2.js` from `_src/pricing/`, by the one build here. Edit the sources, build, and commit both. Don't edit the outputs by hand.

Jekyll doesn't publish folders that start with `_`, so nothing here is served.

The page is "Just say the word": a hero where one of five languages can be heard, two stories that play by themselves and can be tried, the apps the agents act in, the iPhone keyboard, the plans and four questions, and a closing line. Which story a window gets depends on its width:

- From 1001 px, two stages drawn as a Mac. The first turns one sentence said on a call into a plan, a free hour and four tickets ("You talk.", "Biscuit gets it ready.", "You decide."). The second shows dictation, Rewrite and a question about a call ("Say it.", "Fix it.", "Ask it.").
- Up to 1000 px, phones and tablets alike, the first of those stories on one iPhone, with "Fix it." and "Ask it." as two lines under it. A tablet draws it at a phone's width.

## Files

| File | What it holds |
| --- | --- |
| `landing-v7.src.html` | The page. `<!--@name-->` takes `name.html`. `[[i name]]` is a line icon and `[[s name colour]]` a brand mark, both from `icons.json`. |
| `v7.css` | Becomes `home-v7.css`. The page's own rules; the stories' glass and cards live in their shadow roots. |
| `v7.js` | The script's frame: the hero's canvas, Pause, the iPhone section, and the addresses that lead into the stories. The build puts the files below where its marks are, and the result is `home-v7.js`. `[[d name]]` is an icon's path. |
| `voice.js` | The one sound object, the language list, the sound switch and the hero's wave. |
| `phone.js`, `phone-lib.js`, `phone.css` | The iPhone keyboard in its own shadow root. The library and its stylesheet are as drawn for the app, so change them only to follow the design. |
| `story-kit.js`, `story-kit.css` | What the two stories share: icons, the sentence, the three cards and the glass. |
| `story.js`, `story.css` | The phone's story and its shadow stylesheet. |
| `stages.js`, `stages.css` | The computer's two stages and their shadow stylesheet. A stage is drawn 1300 px wide and scaled to its box. |
| `orbit.html` | The eight marks around the Ownflow mark, with where each one ends up. The stories copy the brand marks from here. |
| `json-ld.html`, `symbols-v4.html` | The structured data, and the SVG symbols (Gmail, the Ownflow eclipse). |
| `icons.json` | Line icons (`ui`) and Simple Icons paths (`brand`). |
| `voice.json` | Each recording's length, its loudness every 0.05 s, and when every word starts and ends. A word with a fourth value is one that cleanup takes out. The build packs them into strings, one digit for each loudness, so a loudness stays between 0 and 9; the script unpacks them. |
| `tools/check-home-v7.mjs` | Checks the built home page in headless Chrome or WebKit through Playwright: each width's story, every button, the addresses, Pause, reduced motion and no JavaScript, with a picture of every part. `tools/browser.mjs` is what it starts a browser with. |
| `tools/check-pricing.mjs` | The same kind of check for the pricing page. |
| `tools/serve-home.mjs` | Serves the repo, for the checks and for a preview. |
| `landing-v3.src.html`, `v3.css`, `core.js`, `v3.js`, `symbols.html`, `gly.html`, `phone.html`, `tools/check-home.mjs` | An earlier page. Nothing builds them any more. They stay so that `home.css` and `home.js` can be rebuilt from history. |

The recordings are `assets/home/voice/*.m4a`, a computer-made voice. The page requests a recording only when somebody presses for it. A new take needs its times and loudness in `voice.json`. The `*_say` takes other than `en_say`, and `call.m4a`, are no longer in the script; they stay for visitors who still hold the page before this one.

The pricing page's files, in `_src/pricing/`:

| File | What it holds |
| --- | --- |
| `page.src.html` | The page. `<!--@name-->` takes `name.html` from the same folder, also inside another of these files. |
| `mark.html` | The round mark, in every place the page shows one. Its shape and level come from the `.mk` rules in `pricing.css`, so change the two together. |
| `free.html` | Free: dictation on the Mac, and on iPhone. |
| `write.html` | Write, with the text of each Rewrite style on its button (`data-out`). |
| `know.html` | Know: connected apps and a question. |
| `json-ld.html` | The structured data. |
| `pricing.css` | Becomes `pricing-v3.css`. |
| `pricing.js` | Becomes `pricing-v2.js`: the two paid buttons while payments are off, and the pictures. |

The pricing page keeps the home page's rules below, except that its sections carry no `data-section-view`, so it reports none. Its keyboard picture is `assets/pricing/keyboard.webp`. It loads no billing script and starts no sign-in (see "The pricing page" in the root README).

The older `home.css`, `home.js`, `home-v4.*`, `home-v5.*` and `pricing-v2.css` stay in the repo root too: a visitor's cached page may still ask for them, and they make a quick rollback. When the markup changes in a way the old script or style can't serve, give the output a new number.

The font is `fonts/onest.woff2`, the phone's picture without JavaScript is `assets/home/keyboard-done.webp`, the icon among the agents is `assets/home/app-icon.svg`, the header logo is `lockup-dark.svg` and the share picture is `og-word.png`. No `data:` URLs.

## Build

```sh
python3 -I _src/home/build.py
```

A second run changes nothing. `_tests/home.test.mjs` fails if the committed files differ from what the sources build.

## Check

From the repo root, with Node 22 and Google Chrome (`CHROME_PATH` picks another one):

```sh
node --test --test-force-exit --test-concurrency=1 _tests/*.test.mjs
node _src/home/tools/serve-home.mjs 8090 &
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-home-v7.mjs http://127.0.0.1:8090/ chrome "$(mktemp -d)"
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-home-v7.mjs http://127.0.0.1:8090/ webkit "$(mktemp -d)"
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
kill %1
gzip -9c index.html home-v7.css home-v7.js | wc -c    # a rough figure; home.test.mjs holds the limit of 70000, with Node's gzip
```

Name the test files: `node --test _tests/` runs no test on Node 22. Run one browser at a time: sound starts late on a loaded machine. The browsers are headless and play the recordings at volume 0. The WebKit build has to match the Playwright version that launches it. The screenshot folder has to be outside the repo.

## Preview

```sh
node _src/home/tools/serve-home.mjs 8369
```

Then open `http://127.0.0.1:8369/`. It serves the files as they are in the working tree.

## Rules the page keeps

- Nothing loads from another host. No microphone, storage or network calls in the script. No sound is asked for or played without a press.
- Windows up to 600 px wide are phones. The first screen is one column: the wave under the pill falls into the sentence, one letter at a time, and its words stay readable. The iPhone comes right after it. Up to 1000 px the story is the phone's, from 1001 px it is the computer's.
- Before any press, a phone shows the hero words that start before 2 s (`H.lim` in `voice.js`). In every hero recording those words have to be exactly the first sentence, and `home.test.mjs` checks it.
- A phone has no Pause and no sound switch: the button that starts a voice stops it. The first screen moves once for about three seconds, and the wave at the end of the page for five seconds each time it comes into view.
- A story plays by itself while it is in view, stops at its end and does not loop. It never answers for the visitor. When a tall window shows both stages, the second waits for the first.
- A stage starts when 55% of it is in view and the phone's story when 60% of its window is; a stage stops when less than a fifth is left, the phone's story when it has left the screen.
- A press takes the story over: the clock stops and the picture stays. A title over a stage and a bar over the phone go to their part.
- A voice can be heard only in the hero, on the iPhone, and on the second stage ("Hear it" and the two keys). All of them use the one sound object, so a new voice stops the last, and a voice stops when its place leaves the screen.
- The voice starts in the browser's first language if it is English, Spanish, French, German or Russian, otherwise English. The choice is not stored, and the page's text stays English.
- A button that only tries the page has `data-try` and no `data-cta-id`, so analytics sends nothing for it. Every other link, button and summary has an id. Buttons inside the stories' shadow roots send nothing.
- The six funnel ids and their targets are pinned by `_tests/analytics.test.mjs` and `_tests/home.test.mjs`. On this page they come in this order: `home-header_download`, `home-hero_download`, `home-meetings_link` (the "You talk." title over the first stage), `home-connect_ai_link`, `home-close_download`, `home-pricing_link` (footer).
- Change a button's icon by changing the path's `d`, not by replacing its content: `analytics.js` finds the button from the node that was clicked, and a replaced node is off the page by then.
- `<main id="main">` holds only sections, each with an `id` and `data-section-view`: `top`, `jobs`, `agents`, `iphone`, `price`, `close`. That is the order of the file; on a phone the script moves `iphone` up under `top`. Both stories stand in `jobs`, which the other pages link to.
- `#meetings`, `#ready`, `#done`, `#dictation`, `#rewrite` and `#ask` are addresses of parts. The script moves each anchor to where its part is drawn at the window's width, before the browser jumps. On a phone or tablet `#dictation` is the iPhone's section, and `#rewrite` and `#ask` are the two lines under the story. `#dictation` and `#meetings` stay, because the other pages link to them.
- Pause stops every motion on the page: the hero, the close, the iPhone and both stories come to rest on their last picture. A story somebody is using keeps answering, and playback the visitor starts still runs.
- With reduced motion or `?still=1`, nothing moves: each story stands at its last picture, and a title or a bar switches to the still picture of its part. The first screen shows the words up to the first sentence of the chosen language, and its voice still ends by itself and stops when the visitor scrolls away.
- Without JavaScript the titles and lines of the stories stand alone, at each width's own wording. No empty stage, bar or button shows.
- `og-word.png` (1200 × 630) is the share picture of this page and of the inner pages.
- A first visit's analytics banner shows only while `#jobs` is above the screen (see `analytics.js`), so it covers neither the hero nor a story. `_tests/home.test.mjs` starts without a stored choice to see it; the checker stores "denied" first.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- The stories show photographs (`assets/home/photo-*.webp`), named once in `story-kit.css` (`--photo-a0` to `--photo-a2`): on the computer's three call tiles and its transcript lines, and in the phone's story wherever the three appear. The computer's calendar, tickets and question show initials, and so does any circle whose photo does not load. The photos are cropped and resized only, never generated or retouched, and carry no metadata; the originals are not in the repo.
- No form on this page. From 601 px "Download for Mac" goes to `/download`. At 600 px and below the header says "Log in" (`/account`) instead of "Download", each download button says "Sign up free" (`/account#sign-up`), and the line under the first one leaves out "No account."
- The description in the structured data, the home lines in `llms.txt` and `llms-full.txt`, and the page tags say only what the page says.
