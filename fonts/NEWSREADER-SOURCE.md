# Newsreader source

`newsreader.woff2` is Newsreader 1.003 by The Newsreader Project Authors (Production Type), under the SIL OFL 1.1 (`NEWSREADER-OFL.txt`, no Reserved Font Name). The site uses it for page titles and section headings only. Onest stays the face for everything else.

- Source: `ofl/newsreader/Newsreader[opsz,wght].ttf` in https://github.com/google/fonts at commit `8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5`, sha256 `8a08d13f8a6c0d51be379a60af84f945f65369a67e509ee3c3bdcc421254d7c1`. It was downloaded once from GitHub. The site never loads a font from Google or any other host.
- Output: `newsreader.woff2`, 31492 bytes, sha256 `8e553402a62db9a3856e69c312d49d463e5ddef469f184f3e08fc396015bbb16`. A static instance: weight 500, optical size 36.
- Cut with fontTools 4.60.2:

```sh
pyftsubset "Newsreader[opsz,wght].ttf" --unicodes="U+0000-00FF,U+0100-017F,U+0131,U+0152-0153,U+0218-021B,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+FEFF,U+FFFD" --layout-features='*' --name-IDs='*' --name-languages='*' --output-file=sub.ttf
fonttools varLib.instancer sub.ttf wght=500 opsz=36 -o final.ttf
python3 -c "from fontTools.ttLib import TTFont; f = TTFont('final.ttf'); f.flavor = 'woff2'; f.save('newsreader.woff2')"
```

The ranges are Basic Latin, Latin-1, Latin Extended-A, general punctuation and the euro sign. Newsreader has no arrows or macOS key symbols (→ ⌥ ⌘), so those fall back per glyph to the system font. Headings are sentence case and English, so the cut has no Cyrillic: a Russian heading would fall back to Georgia.
