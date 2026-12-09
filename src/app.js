/* Nex Group Supplies — category filters + product details dialog (no dependencies) */
(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('catalog').textContent);

  /* ---- category filters (each group works on its own grid) ---- */
  document.querySelectorAll('.filter-tabs').forEach(function (bar) {
    var grid = document.getElementById(bar.getAttribute('data-target'));
    bar.addEventListener('click', function (e) {
      var tab = e.target.closest('.ftab');
      if (!tab) return;
      var f = tab.getAttribute('data-filter');
      bar.querySelectorAll('.ftab').forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      grid.querySelectorAll('.product-card').forEach(function (card) {
        card.hidden = !(f === 'all' || card.getAttribute('data-cat') === f);
      });
    });
  });

  /* ---- details dialog ---- */
  var overlay = document.getElementById('modal');
  var box = overlay.querySelector('.modal');
  var content = document.getElementById('mContent');
  var lastFocus = null;
  var quietReturn = false; // opened with mouse/touch: give focus back to the card's button without drawing the focus ring

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function row(label, value, valueCls) {
    var r = el('div', 'modal-row');
    r.appendChild(el('span', null, label));
    r.appendChild(el('span', valueCls || null, value));
    return r;
  }
  function money(n) { return '$' + n.toFixed(2); }
  function mailto(subject, lines) {
    return 'mailto:' + data.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\r\n'));
  }
  function quote(href, label, soon) {
    if (soon) return el('div', 'soon-btn', 'Coming Soon'); // section not on sale yet: no prices, no quote button
    var a = el('a', 'quote-btn', label || 'Request Wholesale Quote');
    a.href = href;
    return a;
  }
  function picture(card, alt) {
    var from = card.querySelector('img');
    var img = el('img');
    img.src = from.currentSrc || from.src;
    img.alt = alt;
    img.width = from.getAttribute('width');
    img.height = from.getAttribute('height');
    return img;
  }

  function open(card, viaKeyboard) {
    var i = +card.getAttribute('data-i');
    var kind = card.getAttribute('data-kind');
    var soon = !!(data.soon && data.soon[kind]); // this section shows "Coming Soon" (src/data.json comingSoon)
    content.textContent = '';
    if (kind === 'furn') {
      var f = data.furniture[i];
      var pics = el('div', 'm-furn');
      f.pics.forEach(function (x) {
        var im = el('img');
        im.src = x.src; im.alt = x.alt; im.width = x.w; im.height = x.h;
        pics.appendChild(im);
      });
      content.appendChild(pics);
      var ft = el('h3', null, f.name); ft.id = 'mTitle';
      content.appendChild(ft);
      content.appendChild(row('Category', f.label));
      if (!soon) content.appendChild(row('Price', 'Quoted per project'));
      content.appendChild(quote(mailto('Quote Request: ' + f.name, ['Hello,', '', "I'd like a quote for " + f.name + '.', '', '- Quantity:', '- Number of rooms:', '- Property name:', '', 'Thank you']), 'Request Quote', soon));
    } else if (kind === 'lock') {
      var p = data.locks[i];
      var img = picture(card, p.id);
      img.className = 'm-img';
      content.appendChild(img);
      var h = el('h3', null, p.id); h.id = 'mTitle';
      content.appendChild(h);
      content.appendChild(el('p', 'm-desc', p.desc));
      content.appendChild(row('Material', p.material));
      if (p.size) content.appendChild(row('Size', p.size));
      content.appendChild(row('Colors', p.color));
      var dots = el('div', 'modal-colors');
      p.color.split('/').forEach(function (c) {
        var name = c.trim();
        var d = el('div', 'modal-cdot');
        var dot = el('span'); dot.style.background = data.colors[name] || data.colorFallback;
        d.appendChild(dot); d.appendChild(document.createTextNode(name));
        dots.appendChild(d);
      });
      content.appendChild(dots);
      content.appendChild(quote(mailto('Quote Request: ' + p.id, ['Hello,', '', "I'd like a wholesale quote for model " + p.id + '.', '', '- Number of rooms / units:', '- Preferred color:', '- Property name:', '', 'Thank you']), null, soon));
    } else {
      var n = data.linens[i];
      var wrap = el('div', 'm-pic');
      wrap.appendChild(picture(card, n.name));
      content.appendChild(wrap);
      var t = el('h3', null, n.name); t.id = 'mTitle';
      content.appendChild(t);
      content.appendChild(row('Size', n.size));
      content.appendChild(row('Material', n.material, 'm-right'));
      content.appendChild(row('Finish', n.craft));
      content.appendChild(row('Color', 'Bleached white'));
      if (!soon) {
        content.appendChild(row('Case price (12 pcs)', money(n.price * 12), 'm-gold'));
        content.appendChild(row('Per piece', money(n.price)));
      }
      content.appendChild(quote(mailto('Quote Request: ' + n.name, ['Hello,', '', "I'd like a wholesale quote for " + n.name + ' (' + n.size + ').', '', '- Quantity:', '- Number of rooms:', '- Property name:', '', 'Thank you']), null, soon));
    }
    lastFocus = card.querySelector('.card-open');
    quietReturn = !viaKeyboard;
    box.classList.toggle('quiet', !viaKeyboard); // mouse/touch: focus moves to the close button without a ring
    overlay.classList.add('open');
    box.scrollTop = 0;
    overlay.querySelector('.modal-close').focus();
  }

  function close() {
    if (!overlay.classList.contains('open')) return;
    overlay.classList.remove('open');
    if (!lastFocus) return;
    var btn = lastFocus, card = btn.closest('.product-card');
    if (quietReturn) {
      card.classList.add('no-ring');
      btn.addEventListener('blur', function () { card.classList.remove('no-ring'); }, { once: true });
    }
    btn.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    var card = e.target.closest('.product-card');
    if (card) { open(card, e.detail === 0); return; } // detail 0: activated from the keyboard (Enter/Space on the product name)
    if (e.target === overlay || e.target.closest('.modal-close')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (!overlay.classList.contains('open')) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') { // keep focus inside the dialog
      box.classList.remove('quiet');
      var f = box.querySelectorAll('button, a[href]');
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
