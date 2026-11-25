# Nex Group Supplies — supplies.nex-mgmt.com

Static one-page site (plain HTML / CSS / JS, no framework, no runtime dependencies).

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
| `src/data.json` | All editable content: 35 lock models, 16 linens with case prices, cards, key-card features, e-mail address |
| `src/index.template.html` | Page skeleton (placeholders are filled by the build) |
| `src/404.html` | Page shown for unknown addresses |
| `src/styles.css`, `src/app.js` | Styling; category filters + details dialog |
| `src/assets/img` | Optimised pictures (WebP), logo, share image |
| `src/assets/fonts` | Manrope (variable, self-hosted, SIL OFL) |
| `src/_headers` | Caching and security headers (Netlify) |
| `tools/build.cjs` | Build script |
| `tools/functest.py` | Optional checks of the built site (Python + Playwright) |

## Editing content

* Price or text change: edit `src/data.json`, rebuild.
* Replace a product picture: put a new `.webp` with the same file name in `src/assets/img/locks` or `src/assets/img/linens`
  and update its size in `src/assets/img/meta.json`. The build adds a fingerprint to every picture link, so visitors
  get the new picture straight away even though pictures are cached for a year.
* Contact address: `email` in `src/data.json`.
* Adding an outside script, font or embed: allow its address in the `Content-Security-Policy` line of `src/_headers`,
  otherwise browsers will block it.

## Notes

* Product pictures are web-sized captures of the original page; swap in the source files whenever they are available.
* Icons in the "What we offer" and "Why" cards are emoji, so they follow the visitor's device.
