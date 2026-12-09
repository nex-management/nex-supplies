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
const imgMeta = JSON.parse(fs.readFileSync(path.join(SRC, 'assets/img/meta.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// line breaks in a mail body travel as CRLF (RFC 6068)
const mailto = (subject, body) => `mailto:${data.email}?subject=${encodeURIComponent(subject)}${body ? '&amp;body=' + encodeURIComponent(body.replace(/\n/g, '\r\n')) : ''}`;

const lockLabel = Object.fromEntries(data.lockCats);
const linenTag = Object.fromEntries(data.linenCats.map(([id, , tag]) => [id, tag]));
const colors = (s) => s.split('/').map((c) => { const name = c.trim(); return { name, hex: data.colors[name] || data.colorFallback }; });
const money = (n) => n.toFixed(2);
// "Coming Soon" (data.json comingSoon: the sections not on sale yet, any of "locks", "linens", "furniture"): their
// products show "Coming Soon" instead of the price, their details dialog has no prices and no quote button, and their
// prices are left out of the build. [] (or no comingSoon) = everything on sale.
const SECTIONS = ['locks', 'linens', 'furniture'];
const soonList = data.comingSoon === undefined ? [] : data.comingSoon;
if (!Array.isArray(soonList) || soonList.some((s) => !SECTIONS.includes(s))) {
  throw new Error(`src/data.json: comingSoon must be a list of sections (${SECTIONS.join(', ')}), got ${JSON.stringify(data.comingSoon)}`);
}
const soon = Object.fromEntries(SECTIONS.map((s) => [s, soonList.includes(s)]));
const soonTag = '<div class="soon-row"><span class="cat-status status-soon soon-tag">Coming Soon</span></div>';
const arrow = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 7h8M8 4l3 3-3 3" stroke="var(--gold)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const lockCards = data.locks.map((p, i) => {
  const [w, h] = imgMeta.locks[p.id];
  return `
      <div class="product-card" data-kind="lock" data-i="${i}" data-cat="${p.cat}">
        <div class="product-img"><img src="assets/img/locks/${p.id.toLowerCase()}.jpg" alt="${esc(p.id)} RFID hotel door lock" width="${w}" height="${h}" loading="lazy" decoding="async"></div>
        <div class="product-body">
          <h3 class="product-name"><button class="card-open" type="button" aria-haspopup="dialog">${esc(p.id)}</button></h3>
          <div class="product-spec"><strong>Material:</strong> ${esc(p.material)}<br>${p.size ? `<strong>Size:</strong> ${esc(p.size)}` : ''}</div>
          <div class="color-row">${colors(p.color).map((c) => `<div class="cdot" style="background:${c.hex}" title="${esc(c.name)}"></div>`).join('')}</div>${soon.locks ? soonTag : ''}
        </div>
        <div class="prod-footer">
          <span class="cat-pill">${esc(lockLabel[p.cat])}</span>
          ${arrow}
        </div>
      </div>`;
}).join('');

const linenCards = data.linens.map((p, i) => {
  const [w, h] = imgMeta.linens[p.img];
  return `
      <div class="product-card" data-kind="linen" data-i="${i}" data-cat="${p.grp}">
        <div class="product-img lin-img"><img src="assets/img/linens/${p.img}.jpg" alt="${esc(p.name)}" width="${w}" height="${h}" loading="lazy" decoding="async"></div>
        <div class="product-body">
          <h3 class="product-name"><button class="card-open" type="button" aria-haspopup="dialog">${esc(p.name)}</button></h3>
          <div class="product-spec"><strong>Size:</strong> ${esc(p.size)}<br>${esc(p.material)}</div>
          ${soon.linens ? soonTag : `<div class="lin-price">$${money(p.price * 12)} <small>/ case of 12</small></div><div class="lin-piece">$${money(p.price)} per piece</div>`}
        </div>
        <div class="prod-footer"><span class="cat-pill">${esc(linenTag[p.grp])}</span>
          ${arrow}</div>
      </div>`;
}).join('');

// furniture cards; the second picture of the bed and the desk is shown only in the details dialog
const furnLabel = Object.fromEntries(data.furnCats);
const furnPics = (p) => {
  const pic = (name, alt) => { const [w, h] = imgMeta.furniture[name]; return { src: `assets/img/furniture/${name}.jpg`, w, h, alt }; };
  const first = pic(p.img, p.pair ? `${p.name}, closed` : p.name);
  const second = p.img2 ? pic(p.img2, p.pair ? `${p.name}, open` : `${p.name}, ${p.view2 || 'second view'}`) : null;
  return [first, second];
};
const furnCards = data.furniture.map((p, i) => {
  const [a, b] = furnPics(p);
  const img = (x) => `<img src="${x.src}" alt="${esc(x.alt)}" width="${x.w}" height="${x.h}" loading="lazy" decoding="async">`;
  return `
      <div class="product-card" data-kind="furn" data-i="${i}" data-cat="${p.cat}">
        <div class="product-img furn-img${p.pair ? ' pair' : ''}">${img(a)}${p.pair ? img(b) : ''}</div>
        <div class="product-body">
          <h3 class="product-name"><button class="card-open" type="button" aria-haspopup="dialog">${esc(p.name)}</button></h3>
          ${soon.furniture ? soonTag : '<div class="product-spec">Price on request</div>'}
        </div>
        <div class="prod-footer"><span class="cat-pill">${esc(furnLabel[p.cat])}</span>
          ${arrow}</div>
      </div>`;
}).join('');

const offerCards = data.offers.map((o) => {
  const inner = `
        <div class="cat-icon" aria-hidden="true">${o.icon}</div>
        <h3 class="cat-name">${esc(o.name)}</h3>
        <div class="cat-desc">${esc(o.desc)}</div>
        <span class="cat-status ${o.live ? 'status-live' : 'status-soon'}">${o.live ? 'Available Now' : 'Coming Soon'}</span>
      `;
  return o.live ? `
      <a class="cat-card active" href="${o.href}">${inner}</a>` : `
      <div class="cat-card">${inner}</div>`;
}).join('');

const whyCards = data.why.map((w) => `
      <div class="why-card">
        <div class="why-icon" aria-hidden="true">${w.icon}</div>
        <h3 class="why-title">${esc(w.title)}</h3>
        <div class="why-desc">${esc(w.desc)}</div>
      </div>`).join('');

const features = data.features.map((f) => `
        <li class="kc-feat">
          <span class="kc-check" aria-hidden="true">✓</span>
          <span class="kc-feat-t">${esc(f)}</span>
        </li>`).join('');

const tabs = (cats) => ['<button class="ftab active" type="button" data-filter="all" aria-pressed="true">All</button>']
  .concat(cats.map(([id, label]) => `<button class="ftab" type="button" data-filter="${id}" aria-pressed="false">${esc(label)}</button>`)).join('\n      ');

// JSON-LD (basic SEO): organisation + the priced linens list (only while linens are on sale)
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `https://${data.site}/#org`, name: 'Nex Group Supplies', url: `https://${data.site}/`, email: data.email, logo: `https://${data.site}/assets/img/logo.png`, parentOrganization: { '@type': 'Organization', name: 'Nexgroupe' } },
    { '@type': 'WebSite', '@id': `https://${data.site}/#site`, url: `https://${data.site}/`, name: 'Nex Group Supplies', publisher: { '@id': `https://${data.site}/#org` } },
    ...(soon.linens ? [] : [{
      '@type': 'ItemList', name: 'Hotel linens & towels — wholesale case pricing',
      itemListElement: data.linens.map((p, i) => ({
        '@type': 'ListItem', position: i + 1,
        item: { '@type': 'Product', name: `${p.name} (case of 12)`, description: `${p.material}. ${p.craft}. Size ${p.size}. Bleached white. Sold by the case of 12.`, image: `https://${data.site}/assets/img/linens/${p.img}.jpg`, brand: { '@type': 'Brand', name: 'Nex Group Supplies' }, offers: { '@type': 'Offer', price: money(p.price * 12), priceCurrency: 'USD', availability: 'https://schema.org/InStock', url: `https://${data.site}/#linens` } },
      })),
    }]),
  ],
};

// Pictures are cached by browsers for a year (see src/_headers), so every picture link carries a short
// fingerprint of the file: replace a picture under the same name and its link changes by itself.
const ver = (url) => {
  const rel = url.replace(/^\//, '');
  return url + '?v=' + crypto.createHash('sha1').update(fs.readFileSync(path.join(SRC, rel))).digest('hex').slice(0, 8);
};
const stamp = (page) => page.replace(/src="(\/?assets\/img\/[^"?]+)"/g, (m, url) => `src="${ver(url)}"`);

const QUOTE = 'Nex Group Supplies — Quote Request';
const rep = {
  LOCK_CARDS: lockCards, LINEN_CARDS: linenCards, FURN_CARDS: furnCards, OFFER_CARDS: offerCards, WHY_CARDS: whyCards, FEATURES: features,
  LOCK_TABS: tabs(data.lockCats), LINEN_TABS: tabs(data.linenCats), FURN_TABS: tabs(data.furnCats),
  MAILTO_HERO: mailto(QUOTE),
  MAILTO_QUOTE: mailto(QUOTE, "Hello,\n\nI'm interested in getting a wholesale quote for:\n\n- Property name:\n- Number of rooms:\n- Products needed:\n\nThank you"),
  MAILTO_CARDS: mailto('Key Card Order', "Hello,\n\nI'd like to order custom key cards.\n\n- Hotel/Property name:\n- Quantity:\n- Logo file: (attach)\n\nThank you"),
  EMAIL: data.email, SITE: data.site,
  JSONLD: JSON.stringify(ld).replace(/</g, '\\u003c'),
  DATA: JSON.stringify({
    email: data.email, colors: data.colors, colorFallback: data.colorFallback,
    soon: { lock: soon.locks, linen: soon.linens, furn: soon.furniture }, // keyed by the cards' data-kind
    locks: data.locks,
    linens: soon.linens ? data.linens.map(({ price, ...rest }) => rest) : data.linens,
    furniture: data.furniture.map((p) => ({ name: p.name, label: furnLabel[p.cat], pics: furnPics(p).filter(Boolean).map((x) => ({ ...x, src: ver(x.src) })) })),
  }).replace(/</g, '\\u003c'),
  HERO_W: imgMeta.hero[0], HERO_H: imgMeta.hero[1], KC_W: imgMeta.keycards[0], KC_H: imgMeta.keycards[1], LOGO_W: imgMeta.logo[0], LOGO_H: imgMeta.logo[1],
};
const fill = (tpl) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in rep)) throw new Error('missing ' + k); return rep[k]; });

const html = stamp(fill(fs.readFileSync(path.join(SRC, 'index.template.html'), 'utf8')));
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
  const css = fs.readFileSync(path.join(DIST, 'styles.css'), 'utf8').replace(/url\((["']?)(assets\/[^)"']+)\1\)/g, (m, q, rel) => `url(${dataUrl(rel)})`);
  const one = html
    .replace(/<link rel="stylesheet" href="styles.css[^>]*>/, () => `<style>${css}</style>`)
    .replace(/<script src="app.js[^>]*><\/script>/, () => `<script>${fs.readFileSync(path.join(DIST, 'app.js'), 'utf8')}</script>`)
    .replace(/<link rel="preload"[^>]*>\s*/g, '')
    .replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>\s*/g, '')
    .replace(/src="(assets\/[^"]+)"/g, (m, rel) => `src="${dataUrl(rel)}"`)
    .replace(/"(assets\/img\/furniture\/[^"]+)"/g, (m, rel) => `"${dataUrl(rel)}"`);
  const out = path.join(ROOT, 'dist-preview'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'nex-group-supplies-preview.html'), one);
  console.log('preview', (one.length / 1024 / 1024).toFixed(2) + ' MB');
}
