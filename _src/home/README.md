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
| `voice.js` | The one sound object, the language list, the sound switch and the hero's wave from 601 px. |
| `hero-phone.js` | A phone's hero: the line of words and bars through the pill, playback from the word on screen, and the glide to the draft on the story's phone. |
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
| `tools/serve-home.mjs` | Serves the published files, for the checks, a preview and a try on a phone. |
| `tools/check-voice.mjs` | Looks at a phone's hero in Chrome or WebKit: the line at four widths, playback, the glide, reduced motion and no JavaScript, with a picture of each state. |
| `tools/story-stills.mjs` | Takes the four pictures of a phone's story that a page without the script shows (`assets/home/story-*.webp`). Run it after a change to the story's look. |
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
PLAYWRIGHT_MODULE=<path to playwright> node _src/home/tools/check-voice.mjs http://127.0.0.1:8090/ chrome "$(mktemp -d)"
PLAYWRIGHT_MODULE=<path to playwright-core> node _src/home/tools/check-voice.mjs http://127.0.0.1:8090/ webkit "$(mktemp -d)"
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

Then open `http://127.0.0.1:8369/`. It serves the files as they are in the working tree, without the folders that start with `_` or `.`.

To try the page on a phone on the same home network:

```sh
node _src/home/tools/serve-home.mjs 8369 --lan
```

It prints the address to open. Anyone on that network can reach it while it runs, so stop it with Ctrl-C afterwards. If macOS asks whether `node` may accept incoming connections, allow it.

## Rules the page keeps

- Nothing loads from another host. No microphone, storage or network calls in the script. No sound is asked for or played without a press.
- Windows up to 600 px wide use the phone layout, including narrow windows on a Mac. The first screen is one column, with the pill over the middle of one line 132 px high: the words of the sample leave its left end and the bars of the coming sound go in at its right. The story comes right under it, and the iPhone after the story. Up to 1000 px the story is the phone's, from 1001 px it is the computer's.
- A phone's line runs in silence while it is on screen, and a tap on it holds it. Play goes on from the word on screen and turns into Pause. The words, the bars and the sound keep one clock.
- Only a recording that ends by itself after Play moves a phone's page, once: about 600 ms to the story, where the sentence stands as an unsent draft for 2.2 s before the story starts. A touch, key, scroll, blur, link or hidden tab cancels the move, also on the way, and nothing scrolls back.
- A phone has no page Pause and no sound switch. The wave at the end of the page moves for five seconds each time it comes into view.
- A story plays by itself while it is in view, stops at its end and does not loop. It never answers for the visitor. When a tall window shows both stages, the second waits for the first.
- A stage starts when 55% of it is in view and the phone's story when 60% of its window is; a stage stops when less than a fifth is left, the phone's story when it has left the screen.
- A press takes the story over: the clock stops and the picture stays. A title over a stage and a bar over the phone go to their part.
- A voice can be heard only in the hero, on the iPhone, and on the second stage ("Hear it" and the two keys). All of them use the one sound object, so a new voice stops the last, and a voice stops when its place leaves the screen.
- The voice starts in the browser's first language if it is English, Spanish, French, German or Russian, otherwise English. At 600 px and below it starts in the first of these five anywhere in the browser's list of languages. The choice is not stored, and the page's text stays English. On a phone with a Spanish voice, Play, Pause, Resume, "See the demo" and "Audio unavailable." are in Spanish.
- A button that only tries the page has `data-try` and no `data-cta-id`, so analytics sends nothing for it. Every other link, button and summary has an id. Buttons inside the stories' shadow roots send nothing.
- The five funnel ids and their targets are pinned by `_tests/analytics.test.mjs` and `_tests/home.test.mjs`. On this page they come in this order: `home-hero_download`, `home-meetings_link` (the "You talk." title over the first stage), `home-connect_ai_link`, `home-close_download`, `home-pricing_link` (footer).
- Change a button's icon by changing the path's `d`, not by replacing its content: `analytics.js` finds the button from the node that was clicked, and a replaced node is off the page by then.
- `<main id="main">` holds only sections, each with an `id` and `data-section-view`: `top`, `jobs`, `agents`, `iphone`, `price`, `close`. That is the order of the file; on a phone the script moves `iphone` up under `jobs`. Both stories stand in `jobs`, which the other pages link to.
- `#meetings`, `#ready`, `#done`, `#dictation`, `#rewrite` and `#ask` are addresses of parts. The script moves each anchor to where its part is drawn at the window's width, before the browser jumps. On a phone or tablet `#dictation` is the iPhone's section, and `#rewrite` and `#ask` are the two lines under the story. `#dictation` and `#meetings` stay, because the other pages link to them.
- Pause stops every motion on the page: the hero, the close, the iPhone and both stories come to rest on their last picture. A story somebody is using keeps answering, and playback the visitor starts still runs.
- With reduced motion or `?still=1`, nothing moves. The stories of a computer and a tablet stand at their last picture and a phone's at "You talk", and a title or a bar switches to the still picture of its part. A phone's line stands still too: Play starts the voice at the beginning, and "See the demo" opens the story.
- Reduced motion can be switched while the page is open. Hear of it through `onCalm` in `story-kit.js`, never through a listener on `RM`: Chrome drops the change event of a media query whose `.matches` is read every frame.
- Without JavaScript the titles and lines of the stories stand alone, at each width's own wording. No empty stage, bar or button shows. A phone also gets a still line with a drawn pill that leads to the story, and the story in four pictures.
- `og-word.png` (1200 × 630) is the share picture of this page and of the inner pages.
- A first visit's analytics question stands in the page after `#jobs`, and at 600 px and below after `#iphone`, so it covers neither a story nor the keyboard demo (see `analytics.js`). `_tests/home.test.mjs` starts without a stored choice to see it; the checker stores "denied" first.
- The footer's only `<ul>` is the Legal list, because `analytics.js` adds its "Analytics" button to the first `ul` inside a footer `nav`.
- The stories show photographs (`assets/home/photo-*.webp`), named once in `story-kit.css` (`--photo-a0` to `--photo-a2`): in both stories, wherever Mira, Leo and You appear (call tiles, transcript, calendar, tickets and the sharing question). A circle shows its initial only if its photo does not load. The photos are cropped and resized only, never generated or retouched, and carry no metadata; the originals are not in the repo.
- No form on this page. The header keeps "Log in" at every width. Computers get "Download for Mac" (`/download`) and the system requirements. Phones and tablets get "Sign up free" (`/account#sign-up`) and omit "No account." The inline head script chooses before first paint. With JavaScript off, windows up to 600 px default to sign-up.
- The description in the structured data, the home lines in `llms.txt` and `llms-full.txt`, and the page tags say only what the page says.
