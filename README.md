# Nex Group Supplies — supplies.nex-mgmt.com

Static one-page site (plain HTML / CSS / JS, no framework, no runtime dependencies).

It reproduces the company's original page one-to-one: the original style rules are kept unchanged in
`src/styles.css`, and the pictures are the original files. The build adds what a public site needs on top
(content already in the HTML for search engines, pictures loaded as you scroll, keyboard access, security headers).

## Build

```
node tools/build.cjs            # src/ -> dist/   (what Netlify runs)
node tools/build.cjs --inline   # + dist-preview/nex-group-supplies-preview.html (single self-contained file)
```

Netlify: build command `node tools/build.cjs`, publish directory `dist` (see `netlify.toml`).
Every production deploy costs Netlify credits, so collect changes on a branch, open a pull request
(its Deploy Preview is free) and merge once.

## Where things are

| Path | What |
| --- | --- |
| `src/data.json` | All editable content: 35 lock models, 16 linens with piece prices, 16 furniture items, cards, key-card features, e-mail address |
| `src/index.template.html` | Page skeleton (placeholders are filled by the build) |
| `src/404.html` | Page shown for unknown addresses |
| `src/styles.css` | Part 1 fonts, Part 2 the original rules (unchanged), Part 3 additions |
| `src/app.js` | Category filters + details dialog |
| `src/assets/img` | Original pictures (locks 400×300, linens 800×600, furniture as supplied), logo, share image |
| `src/assets/fonts` | Manrope (variable, self-hosted, SIL OFL) |
| `src/_headers` | Caching and security headers (Netlify) |
| `tools/build.cjs` | Build script |
| `tools/functest.py` | Optional checks of the built site (Python + Playwright) |

## Editing content

* Price or text change: edit `src/data.json`, rebuild. Linen prices are per piece; the case price (×12) is calculated.
* New lock model: add it to `locks` in `src/data.json`, put its picture in `src/assets/img/locks/<model in lower case>.jpg`
  and add its size to `src/assets/img/meta.json`. Colour names must exist in `colors`.
* Replace a picture: same file name, and update its size in `src/assets/img/meta.json` if it changed. The build adds a
  fingerprint to every picture link, so visitors get the new picture straight away even though pictures are cached for a year.
* New furniture item: add it to `furniture` in `src/data.json` (category = one of `furnCats`), put its picture in
  `src/assets/img/furniture/<name>.jpg` and add its size to `src/assets/img/meta.json`. `img2` is a second picture shown in the
  details dialog (`view2` describes it for screen readers); `"pair": true` shows both pictures side by side on the card.
* "Coming Soon": `comingSoon` in `src/data.json` lists the sections that are not on sale yet, any of `"locks"`, `"linens"`,
  `"furniture"` (for example `"comingSoon": ["linens", "furniture"]`). Their product cards and details dialog show
  "Coming Soon" instead of prices and the quote button, and their prices are left out of the page code and the
  search-engine data. Remove a section from the list (or use `[]`) to put its prices and quote buttons back. Section
  headings, the category cards, the contact buttons and the key-card order button are not affected.
* Contact address: `email` in `src/data.json`.
* Adding an outside script, font or embed: allow its address in the `Content-Security-Policy` line of `src/_headers`,
  otherwise browsers will block it.

## Notes

* Icons in the "What we offer" and "Why" cards are emoji, so they follow the visitor's device.
* One deliberate difference from the original page: choosing a lock category no longer switches off the highlight of the
  linens "All" tab (each filter group keeps its own state).
