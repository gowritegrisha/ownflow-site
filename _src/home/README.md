# The home and pricing pages' sources

`index.html`, `home-v6.css` and `home-v6.js` at the repo root are built from this folder, and `pricing.html`, `pricing-v3.css` and `pricing-v2.js` from `_src/pricing/`, by the one build here. Edit the sources, build, and commit both. Don't edit the outputs by hand.

Jekyll doesn't publish folders that start with `_`, so nothing here is served.

The page is "Just say the word": a hero where one of five languages can be heard, five jobs (say it, fix it, catch it, ask it, done) where the scroll position picks the scene (on a phone they stand one below the other), each with one line under it that says what to press, the apps the agents act in, the iPhone keyboard, the plans and four questions, and a closing line.

## Files

| File | What it holds |
| --- | --- |
| `landing-v6.src.html` | The page. `<!--@name-->` takes `name.html`. `[[i name]]` is a line icon and `[[s name colour]]` a brand mark, both from `icons.json`. `[[w a sentence]]` wraps each word, `[[say take]]` writes the words of a recording with their times, and `[[card name]]` puts a card as plain HTML in a shadow root, for a page without JavaScript. |
| `mail-head.html`, `meet.html`, `keyboard.html` | The two windows that appear twice (the mail and the call) and the slice of a Mac keyboard. |
| `orbit.html` | The eight marks around the Ownflow mark, with where each one ends up. |
| `json-ld.html`, `symbols-v4.html` | The structured data, and the SVG symbols (Gmail, the Ownflow eclipse). |
| `icons.json` | Line icons (`ui`) and Simple Icons paths (`brand`). |
| `v6.css` | Becomes `home-v6.css`. |
| `v6.js` | The script's frame: the hero's canvas, Pause, the line under each scene, the phone's line and the jobs. The build puts the five files below where its marks are, and the result is `home-v6.js`. `[[d name]]` is an icon's path. |
| `voice.js` | The one sound object, the language lists (written once, in the hero; the script copies it under Say it), the sound switch and the hero's wave. |
| `phone.js`, `mac.js` | The hosts of the iPhone keyboard and of the Mac's cards and pill, each in its own shadow root. |
| `scene1.js`, `scenes.js` | What the five scenes do and how they are tried. |
| `phone-lib.js`, `phone.css`, `mac-lib.js`, `mac.css` | The keyboard and the cards as drawn for the apps. They go into the script as they are, so change them only to follow the design. |
| `card-fix.html`, `card-call.html`, `card-ask.html`, `card-done.html` | The four cards as they end up. |
| `voice.json`, `call.json` | Each recording's length, its loudness every 0.05 s, and when every word starts and ends. A word with a fourth value is one that cleanup takes out. The build packs them into strings, one digit for each loudness, so a loudness stays between 0 and 9; the script unpacks them. |
| `tools/check-home-v6.mjs` | Checks the built home page in headless Chrome or WebKit through Playwright. |
| `tools/apart-home.mjs` | Sees that nothing lies on a control or on text, in the hero and all five scenes, at seven sizes. |
| `tools/try-home.mjs`, `tools/steady-home.mjs`, `tools/touch-home.mjs` | Try the hero, the scenes and the phone, by mouse, finger and keyboard; see that no button moves while a scene changes; touch the two keys and the four cards. `tools/browser.mjs` is what they share. |
| `tools/check-pricing.mjs` | The same as the home check, for the pricing page. |
| `tools/serve-home.mjs` | Serves the repo, for the checks and for a preview. |
| `landing-v3.src.html`, `v3.css`, `core.js`, `v3.js`, `symbols.html`, `gly.html`, `phone.html`, `tools/check-home.mjs` | An earlier page. Nothing builds them any more. They stay so that `home.css` and `home.js` can be rebuilt from history. |

The recordings are `assets/home/voice/*.m4a`, a computer-made voice. The page requests a recording only when somebody presses for it. A new take needs its times and loudness in `voice.json` or `call.json`.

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
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-home-v6.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-home-v6.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
for check in try steady touch apart; do
  PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/$check-home.mjs http://127.0.0.1:8090/ chrome
  PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/$check-home.mjs http://127.0.0.1:8090/ webkit
done
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" chrome
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-pricing.mjs http://127.0.0.1:8090/ "$(mktemp -d)" webkit
kill %1
gzip -9c index.html home-v6.css home-v6.js | wc -c    # a rough figure; home.test.mjs holds the limit of 70000, with Node's gzip
```

Name the test files: `node --test _tests/` runs no test on Node 22. Run one browser at a time: sound starts late on a loaded machine. The browsers are headless and play the recordings at volume 0. `touch-home` holds and drags a finger in Chrome only. In WebKit it runs the taps, and sends a swipe on a card as `pointerdown` and `pointercancel`. The page checker takes a few minutes per engine and writes screenshots to the folder you give it, which has to be outside the repo.

## Preview

```sh
node _src/home/tools/serve-home.mjs 8369
```

Then open `http://127.0.0.1:8369/`. It serves the files as they are in the working tree.

## Rules the page keeps

- Nothing loads from another host. No microphone, storage or network calls in the script. No sound is asked for or played without a press.
- Windows up to 600 px wide are phones. The first screen is one column: the wave under the pill falls into the sentence, one letter at a time, and its words stay readable. The iPhone comes right after it, and each job is a block with its title, sentence, window and line. A scene starts when 60% of its window is in view and stops only when it has left the screen.
- Before any press, a phone shows the hero words that start before 2 s (`H.lim` in `voice.js`). In every hero recording those words have to be exactly the first sentence, and `home.test.mjs` checks it.
- A phone has no Pause and no sound switch: the button that starts a voice stops it. The first screen moves once for about three seconds, and the wave at the end of the page for five seconds each time it comes into view.
- One line stands under every scene: "Showing you how" with a bar, then "Your turn." and what to press, then what the press did. It follows what the card really did, not the first touch. During "Your turn" one thing is gold, or one group of choices.
- A scene shows itself once and then waits. There is no button to show it again.
- The voice note is only where a voice can speak: Say it and Catch it. On screens wider than a phone the sound switch is there too.
- The voice starts in the browser's first language if it is English, Spanish, French, German or Russian, otherwise English. The choice is not stored, and the page's text stays English.
- A button that only tries the page has `data-try` and no `data-cta-id`, so analytics sends nothing for it. Every other link, button and summary has an id.
- The six funnel ids and their targets are pinned by `_tests/analytics.test.mjs` and `_tests/home.test.mjs`. On this page they come in this order: `home-header_download`, `home-hero_download`, `home-meetings_link` (the "Catch it." job), `home-connect_ai_link`, `home-close_download`, `home-pricing_link` (footer).
- Change a button's icon by changing the path's `d`, not by replacing its content: `analytics.js` finds the button from the node that was clicked, and a replaced node is off the page by then.
- `<main id="main">` holds only sections, each with an `id` and `data-section-view`: `top`, `jobs`, `agents`, `iphone`, `price`, `close`. That is the order of the file; on a phone the script moves `iphone` up under `top`. `#dictation` and `#meetings` stay, because the other pages link to them.
- On screens wider than a phone, Pause stops every motion on the page, and every scene and the phone come to rest on their last frame. A scene somebody is using keeps answering.
- With reduced motion, `?still=1` or no JavaScript, the five scenes stand one below the other in their last frame, and the phone shows its message. Without JavaScript the cards are the plain HTML in their shadow roots, and no control that needs a script shows. The script reads only `?still`; `analytics.js` removes other query names. With reduced motion or `?still=1` the first screen does not move. It shows the words up to the first sentence of the chosen language, and its voice still ends by itself and stops when the visitor scrolls away.
- When a key press takes its button away, the focus moves on: Hear the call gives it to Pause, Stop to the notes card, and Stop in Ask it to the card in Done. Clicks and taps move no focus. It lands on `.st`, the card's box inside its shadow root. Don't put it on the host: with `tabindex="-1"` there, WebKit's Tab skips the whole card.
- `og-word.png` (1200 × 630) is the share picture of this page and of the inner pages.
- A first visit's analytics banner shows only while `#jobs` is above the screen (see `analytics.js`), so it covers neither the hero nor a scene. `_tests/home.test.mjs` and the checker start without a stored choice to see it; the other checks store "denied" first.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- No people in photos or drawings. The call shows Google Meet with cameras off.
- No form on this page. From 601 px "Download for Mac" goes to `/download`. At 600 px and below the header says "Log in" (`/account`) instead of "Download", each download button says "Sign up free" (`/account#sign-up`), and the line under the first one leaves out "No account."
- The description in the structured data, the home lines in `llms.txt` and `llms-full.txt`, and the page tags say only what the page says.
