# Google Sans source

`google-sans-button.woff2` is Google Sans 14.000 at weight 500, by The Google Sans Project Authors, under the SIL OFL 1.1 (`GOOGLESANS-OFL.txt`, no Reserved Font Name). "Google" and "Google Sans" are trademarks of Google LLC. The font keeps its name and only labels Google's sign-in button, which Google's branding guidelines ask to be set in Google Sans Medium (https://developers.google.com/identity/branding-guidelines).

It holds only the letters of "Continue with Google" and "Continuar con Google", the two labels on `/account`. Any other letter falls back to the next font of `.provider` in `billing/account.css`, so cut the subset again when a label changes.

- Source: `ofl/googlesans/GoogleSans[GRAD,opsz,wght].ttf` in https://github.com/google/fonts, sha256 `d0a87d835a944b8b40d0e82a5651bb59ab97b936a2aeed5946eb57e7b2a3a90a`.
- Input of the cut: its Medium instance as the Ownflow iPhone app ships it, `GoogleSans-Medium.ttf`, sha256 `44c52adc94020a77605f291bd1f33c902f1302023f0771e3c1c88f29c95eab9b` (`fonttools varLib.instancer "GoogleSans[GRAD,opsz,wght].ttf" wght=500 opsz=18 GRAD=0 --update-name-table`, then a Latin and Cyrillic subset).
- Output: 2396 bytes, sha256 `e30e1a998713606493504223fb6675d3572b832d50a971891e82156d6151cd99`.
- Cut with fontTools 4.60.2:

```sh
pyftsubset GoogleSans-Medium.ttf --text="Continue with Google Continuar con Google" --layout-features=kern --name-IDs='*' --name-languages='*' --flavor=woff2 --output-file=google-sans-button.woff2
```

`--name-IDs='*'` keeps the licence description and address (name IDs 13 and 14) inside the font.
