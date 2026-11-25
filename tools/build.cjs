// Static build for supplies.nex-mgmt.com: src/ -> dist/ (plain HTML/CSS/JS, no framework).
//   node tools/build.cjs            -> dist/ (site, external assets)
//   node tools/build.cjs --inline   -> also dist-preview/nex-group-supplies-preview.html (everything embedded in one file)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const data = JSON.parse(fs.readFileSync(path.join(SRC, 'data.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mailto = (subject) => `mailto:${data.email}?subject=${encodeURIComponent(subject)}`;
const imgMeta = JSON.parse(fs.readFileSync(path.join(SRC, 'assets/img/meta.json'), 'utf8'));

const catLabel = Object.fromEntries(data.lockCats.map((c) => [c.id, c.label]));
const linCat = Object.fromEntries(data.linenCats.map((c) => [c.id, c]));
const arrow = '<svg class="arrow" viewBox="0 0 14 14" aria-hidden="true"><path d="M1.5 7h10M7.6 2.9 11.7 7l-4.1 4.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const check = '<svg class="check" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.6 8.6 6.3 12.6 13.6 3.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const lockCards = data.locks.map(([model, cat, desc, material, size, colors], i) => {
  const im = imgMeta.locks[model];
  return `
        <li class="card" data-cat="${cat}">
          <button class="card-btn" type="button" data-kind="lock" data-i="${i}" aria-haspopup="dialog" aria-label="${esc(model)} — details">
            <span class="card-img"><img src="assets/img/locks/${model.toLowerCase()}.webp" alt="${esc(model)} RFID hotel door lock" width="${im.w}" height="${im.h}" loading="lazy" decoding="async"></span>
            <span class="card-body">
              <span class="card-name">${esc(model)}</span>
              <span class="card-meta"><b>Material:</b> ${esc(material)}</span>${size ? `
              <span class="card-meta"><b>Size:</b> ${esc(size)}</span>` : ''}
              <span class="swatches">${colors.map((c) => `<i style="background:${data.swatches[c]}" title="${esc(c)}"></i>`).join('')}</span>
            </span>
            <span class="card-foot"><span class="tag">${esc(catLabel[cat])}</span>${arrow}</span>
          </button>
        </li>`;
}).join('');

const linenCards = data.linens.map(([slug, name, cat, size, material, finish, casePrice, piece], i) => {
  const im = imgMeta.linens[slug];
  return `
        <li class="card card-linen" data-cat="${cat}">
          <button class="card-btn" type="button" data-kind="linen" data-i="${i}" aria-haspopup="dialog" aria-label="${esc(name)} — details">
            <span class="card-img"><img src="assets/img/linens/${slug}.webp" alt="${esc(name)}, hotel grade, bleached white" width="${im.w}" height="${im.h}" loading="lazy" decoding="async"></span>
            <span class="card-body">
              <span class="card-name">${esc(name)}</span>
              <span class="card-meta"><b>Size:</b> ${esc(size)}</span>
              <span class="card-meta">${esc(material)}</span>
              <span class="price"><b>$${casePrice}</b> <span>/ case of 12</span></span>
              <span class="piece">$${piece} per piece</span>
            </span>
            <span class="card-foot"><span class="tag">${esc(linCat[cat].tag)}</span>${arrow}</span>
          </button>
        </li>`;
}).join('');

const offerCards = data.offers.map(([icon, title, text, live]) => `
        <div class="offer${live ? ' is-live' : ''}">
          <span class="offer-icon" aria-hidden="true">${icon}</span>
          <h3>${esc(title)}</h3>
          <p>${esc(text)}</p>
          <span class="badge${live ? '' : ' badge-soon'}">${live ? 'Available now' : 'Coming soon'}</span>
        </div>`).join('');

const whyCards = data.why.map(([icon, title, text]) => `
        <div class="why">
          <span class="why-icon" aria-hidden="true">${icon}</span>
          <h3>${esc(title)}</h3>
          <p>${esc(text)}</p>
        </div>`).join('');

const features = data.features.map((f) => `
          <li>${check}<span>${esc(f)}</span></li>`).join('');

const chips = (cats, group) => [`<button class="chip is-active" type="button" data-filter="all" aria-pressed="true">All</button>`]
  .concat(cats.map((c) => `<button class="chip" type="button" data-filter="${c.id}" aria-pressed="false">${esc(c.label)}</button>`)).join('\n          ');

// JSON-LD (basic SEO): organisation + product list
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `https://${data.site}/#org`, name: 'Nex Group Supplies', url: `https://${data.site}/`, email: data.email, logo: `https://${data.site}/assets/img/logo.png`, parentOrganization: { '@type': 'Organization', name: 'Nexgroupe' } },
    { '@type': 'WebSite', '@id': `https://${data.site}/#site`, url: `https://${data.site}/`, name: 'Nex Group Supplies', publisher: { '@id': `https://${data.site}/#org` } },
    {
      '@type': 'ItemList', name: 'Hotel linens & towels — wholesale case pricing',
      itemListElement: data.linens.map(([slug, name, cat, size, material, finish, casePrice], i) => ({
        '@type': 'ListItem', position: i + 1,
        item: { '@type': 'Product', name: `${name} (case of 12)`, description: `${material}. ${finish}. Size ${size}. Bleached white. Sold by the case of 12.`, image: `https://${data.site}/assets/img/linens/${slug}.webp`, brand: { '@type': 'Brand', name: 'Nex Group Supplies' }, offers: { '@type': 'Offer', price: casePrice, priceCurrency: 'USD', availability: 'https://schema.org/InStock', url: `https://${data.site}/#linens` } },
      })),
    },
  ],
};

let html = fs.readFileSync(path.join(SRC, 'index.template.html'), 'utf8');
const rep = {
  LOCK_CARDS: lockCards, LINEN_CARDS: linenCards, OFFER_CARDS: offerCards, WHY_CARDS: whyCards, FEATURES: features,
  LOCK_CHIPS: chips(data.lockCats), LINEN_CHIPS: chips(data.linenCats),
  MAILTO_QUOTE: mailto('Wholesale quote request'), MAILTO_CARDS: mailto('Custom key cards order'),
  EMAIL: data.email, SITE: data.site, JSONLD: JSON.stringify(ld),
  DATA: JSON.stringify({ email: data.email, swatches: data.swatches, lockCats: catLabel, locks: data.locks, linens: data.linens, linenTags: Object.fromEntries(data.linenCats.map((c) => [c.id, c.tag])) }),
  HERO_W: imgMeta.hero.w, HERO_H: imgMeta.hero.h, KC_W: imgMeta.keycards.w, KC_H: imgMeta.keycards.h, LOGO_W: imgMeta.logo.w, LOGO_H: imgMeta.logo.h,
};
const fill = (tpl) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in rep)) throw new Error('missing ' + k); return rep[k]; });

// Pictures are cached by browsers for a year (see src/_headers), so every picture link carries a short
// fingerprint of the file: replace a picture under the same name and its link changes by itself.
const ver = (url) => {
  const rel = url.replace(/^\//, '');
  return url + '?v=' + crypto.createHash('sha1').update(fs.readFileSync(path.join(SRC, rel))).digest('hex').slice(0, 8);
};
const stamp = (page) => page
  .replace(/src="(\/?assets\/img\/[^"?]+)"/g, (m, url) => `src="${ver(url)}"`)
  .replace(/srcset="([^"]+)"/g, (m, list) => 'srcset="' + list.split(',').map((s) => { const [u, d] = s.trim().split(/\s+/); return ver(u) + (d ? ' ' + d : ''); }).join(', ') + '"');

html = stamp(fill(html));
const notFound = stamp(fill(fs.readFileSync(path.join(SRC, '404.html'), 'utf8')));

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });
fs.rmSync(path.join(DIST, 'assets/img/meta.json'), { force: true });
for (const f of ['styles.css', 'app.js', 'robots.txt', 'sitemap.xml', '_headers', 'favicon.png', 'apple-touch-icon.png']) {
  if (fs.existsSync(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(DIST, f));
}
fs.writeFileSync(path.join(DIST, 'index.html'), html);
fs.writeFileSync(path.join(DIST, '404.html'), notFound);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');

if (process.argv.includes('--inline')) {
  // one self-contained file for previewing (images, fonts, css, js embedded)
  const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const dataUrl = (rel) => { const p = path.join(DIST, rel.split('?')[0]); return `data:${mime[path.extname(p)]};base64,${fs.readFileSync(p).toString('base64')}`; };
  let css = fs.readFileSync(path.join(DIST, 'styles.css'), 'utf8').replace(/url\((["']?)(assets\/[^)"']+)\1\)/g, (m, q, rel) => `url(${dataUrl(rel)})`);
  let one = html
    .replace(/<link rel="stylesheet" href="styles.css[^>]*>/, () => `<style>${css}</style>`)
    .replace(/<script src="app.js[^>]*><\/script>/, () => `<script>${fs.readFileSync(path.join(DIST, 'app.js'), 'utf8')}</script>`)
    .replace(/<link rel="preload"[^>]*>\s*/g, '')
    .replace(/<link rel="icon"[^>]*>\s*/g, '')
    .replace(/(src|href)="(assets\/[^"]+)"/g, (m, a, rel) => `${a}="${dataUrl(rel)}"`)
    .replace(/srcset="([^"]+)"/g, (m, list) => 'srcset="' + list.split(',').map((s) => { const [u, d] = s.trim().split(/\s+/); return dataUrl(u) + (d ? ' ' + d : ''); }).join(', ') + '"');
  const out = path.join(ROOT, 'dist-preview'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'nex-group-supplies-preview.html'), one);
  console.log('preview', (one.length / 1024 / 1024).toFixed(2) + ' MB');
}
