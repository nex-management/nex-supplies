/* Nex Group Supplies — filters + product details dialog (no dependencies) */
(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('catalog').textContent);

  /* ---- category filters ---- */
  document.querySelectorAll('.chips').forEach(function (bar) {
    var grid = document.getElementById(bar.getAttribute('data-target'));
    bar.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      var f = chip.getAttribute('data-filter');
      bar.querySelectorAll('.chip').forEach(function (c) {
        var on = c === chip;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      grid.querySelectorAll('.card').forEach(function (card) {
        card.hidden = !(f === 'all' || card.getAttribute('data-cat') === f);
      });
    });
  });

  /* ---- details dialog ---- */
  var modal = document.getElementById('modal');
  var box = modal.querySelector('.modal-box');
  var els = {
    img: document.getElementById('modal-img'),
    title: document.getElementById('modal-title'),
    desc: document.getElementById('modal-desc'),
    rows: document.getElementById('modal-rows'),
    sw: document.getElementById('modal-sw'),
    cta: document.getElementById('modal-cta')
  };
  var lastFocus = null;

  function row(label, value, cls) {
    var d = document.createElement('div');
    var dt = document.createElement('dt'); dt.textContent = label;
    var dd = document.createElement('dd'); dd.textContent = value; if (cls) dd.className = cls;
    d.appendChild(dt); d.appendChild(dd);
    return d;
  }

  function open(kind, i, trigger) {
    var subject;
    els.rows.textContent = '';
    els.sw.textContent = '';
    var cardImg = trigger.querySelector('img');
    els.img.src = cardImg.currentSrc || cardImg.src;
    if (kind === 'lock') {
      var l = data.locks[i]; // [model, cat, desc, material, size, colors]
      els.img.alt = l[0] + ' RFID hotel door lock';
      els.title.textContent = l[0];
      els.desc.textContent = l[2];
      els.desc.hidden = false;
      els.rows.appendChild(row('Material', l[3]));
      if (l[4]) els.rows.appendChild(row('Size', l[4]));
      els.rows.appendChild(row('Colors', l[5].join(' / ')));
      l[5].forEach(function (c) {
        var s = document.createElement('span');
        var dot = document.createElement('i'); dot.style.background = data.swatches[c];
        s.appendChild(dot); s.appendChild(document.createTextNode(c));
        els.sw.appendChild(s);
      });
      els.sw.hidden = false;
      subject = 'Wholesale quote request: ' + l[0] + ' RFID door lock';
    } else {
      var n = data.linens[i]; // [slug, name, cat, size, material, finish, case, piece]
      els.img.alt = n[1];
      els.title.textContent = n[1];
      els.desc.hidden = true;
      els.rows.appendChild(row('Size', n[3]));
      els.rows.appendChild(row('Material', n[4]));
      els.rows.appendChild(row('Finish', n[5]));
      els.rows.appendChild(row('Color', 'Bleached white'));
      els.rows.appendChild(row('Case price (12 pcs)', '$' + n[6], 'gold'));
      els.rows.appendChild(row('Per piece', '$' + n[7]));
      els.sw.hidden = true;
      subject = 'Wholesale quote request: ' + n[1];
    }
    modal.classList.toggle('is-linen', kind !== 'lock');
    els.cta.href = 'mailto:' + data.email + '?subject=' + encodeURIComponent(subject);
    lastFocus = trigger;
    modal.hidden = false;
    box.scrollTop = 0;
    modal.querySelector('.modal-x').focus();
  }

  function close() {
    if (modal.hidden) return;
    modal.hidden = true;
    if (lastFocus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.card-btn');
    if (btn) { open(btn.getAttribute('data-kind'), +btn.getAttribute('data-i'), btn); return; }
    if (e.target === modal || e.target.closest('.modal-x')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (modal.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') { // keep focus inside the dialog
      var f = box.querySelectorAll('button, a[href]');
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
