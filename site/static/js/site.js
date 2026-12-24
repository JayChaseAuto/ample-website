// Site behaviour: menu, vehicle lookup, number search, fitment tables, forms.
// Pages work without it: every fitment row is also in the vehicle and part pages.
(function () {
  'use strict';
  var html = document.documentElement;
  var ROOT = html.dataset.root || '';
  var IDX = html.dataset.index || ''; // "index.html" in the offline preview build
  var PAGE = 25;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return [].slice.call((el || document).querySelectorAll(s)); };
  var url = function (p) { return ROOT + p + IDX; };
  // must match slug() in site/lib/data.mjs
  var slug = function (s) { return s.toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
  var norm = function (s) { return s.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var param = function (k) { return new URLSearchParams(location.search).get(k) || ''; };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var link = function (href, text, cls) { var a = el('a', cls, text); a.href = href; return a; };
  var inYears = function (years, y) {
    return years.split(', ').some(function (r) { var p = r.split('-'); return y >= +p[0] && y <= +(p[1] || p[0]); });
  };

  var loads = {};
  function data(name) { // plain script files, so the offline preview works too
    return loads[name] || (loads[name] = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = ROOT + 'data/' + name + '.js?v=' + html.dataset.v;
      s.onload = function () { ok(window.AMPLE[name]); };
      s.onerror = function () { delete loads[name]; no(new Error('Could not load ' + name)); };
      document.head.appendChild(s);
    }));
  }

  // ---- links from the old single-page site (#/product/..., #/catalog)
  var OLD = { 'caliper-npc': 'brake-caliper', 'pad-sensor': 'pad-wear-sensor', 'radiator-urk': 'radiator', 'radiator-fans': 'radiator-fan', 'water-pump-awn': 'water-pump', compressor: 'ac-compressor', condenser: 'ac-condenser', lighting: 'led-bulbs', tensioner: 'belt-tensioner', gasket: 'gaskets', 'rack-pinion': 'rack-and-pinion', 'air-filter': 'engine-air-filter', 'cabin-filter': 'cabin-air-filter' };
  var KEPT = ['brake-pads', 'abs-sensor', 'heater-core', 'alternator', 'starter', 'ignition-coil', 'wiper-motor', 'power-steering-pump'];
  if (/^#\//.test(location.hash)) {
    var h = location.hash.slice(2).split('/');
    var to = { catalog: 'parts/', gold: 'story/', story: 'story/', contact: 'contact/' }[h[0]];
    if (h[0] === 'product') to = 'parts/' + (OLD[h[1]] ? OLD[h[1]] + '/' : KEPT.indexOf(h[1]) > -1 ? h[1] + '/' : '');
    if (to) { location.replace(url(to)); return; }
  }

  // ---- menu
  var menu = $('.menu');
  if (menu) {
    var toggle = function (open) {
      $('.head').classList.toggle('open', open);
      menu.setAttribute('aria-expanded', open);
      $('span', menu).textContent = open ? 'Close' : 'Menu';
    };
    menu.addEventListener('click', function () { toggle(menu.getAttribute('aria-expanded') !== 'true'); });
    $('#nav').addEventListener('click', function (e) { if (e.target.closest('a')) toggle(false); }); // a link can lead to this same page
    $('.head').addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { toggle(false); menu.focus(); } });
  }

  // ---- home page film: loads after the page, stops when out of view, and waits for a click on slow lines or with reduced motion
  var film = $('.film video');
  if (film) {
    var pp = $('.film .pp'), upright = matchMedia('(max-aspect-ratio: 4/5)'), line = navigator.connection || {};
    var wanted = !(matchMedia('(prefers-reduced-motion: reduce)').matches || line.saveData || /2g|3g/.test(line.effectiveType || '')), inView = true;
    var mark = function () {
      pp.hidden = false;
      pp.setAttribute('aria-label', wanted ? 'Pause video' : 'Play video');
      $('path', pp).setAttribute('d', wanted ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2.5l12 7.5-12 7.5z');
    };
    var roll = function () {
      mark();
      if (!wanted || !inView) { film.pause(); return; }
      var src = film.dataset[upright.matches ? 'upright' : 'wide'];
      if (film.getAttribute('src') !== src) { film.classList.remove('on'); film.src = src; }
      film.muted = true;
      var p = film.play();
      if (p) p.catch(function (e) { if (e.name === 'NotAllowedError') { wanted = false; mark(); } }); // the browser blocks autoplay
    };
    film.addEventListener('playing', function () { film.classList.add('on'); });
    pp.addEventListener('click', function () { wanted = !wanted; roll(); });
    var begin = function () {
      roll();
      upright.addEventListener('change', roll);
      if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { inView = e[e.length - 1].isIntersecting; roll(); }).observe(film.parentNode);
    };
    document.readyState === 'complete' ? begin() : window.addEventListener('load', begin);
  }

  // ---- vehicle lookup
  // r: a model in data/vehicles.js. r[3] holds the other names it covers: "F-250 (incl. Super Duty, HD)"
  function modelText(r) {
    if (!r[3]) return r[0];
    return r[0] + (r[3].length > 3 ? ' (all versions)' : ' (incl. ' + r[3].map(function (n) { return n.indexOf(r[0] + ' ') ? n : n.slice(r[0].length + 1); }).join(', ') + ')');
  }
  function fill(sel, first, list) {
    var keep = sel.value;
    sel.textContent = '';
    sel.appendChild(new Option(first, ''));
    list.forEach(function (v) { sel.appendChild(typeof v === 'string' ? new Option(v, v) : new Option(modelText(v), v[0])); });
    if ($$('option', sel).some(function (o) { return o.value === keep; })) sel.value = keep;
  }
  $$('form.look').forEach(function (form) {
    var y = form.elements.year, mk = form.elements.make, md = form.elements.model, msg = $('.msg', form);
    var only = form.dataset.code; // on a product page, list only vehicles that part line covers
    var V = null;
    function models() {
      var yr = +y.value, m = V[mk.value];
      return m ? m.filter(function (r) { return (!yr || inYears(r[1], yr)) && (!only || r[2].indexOf(only) > -1); }) : [];
    }
    function makes() {
      var yr = +y.value;
      return Object.keys(V).filter(function (k) {
        return V[k].some(function (r) { return (!yr || inYears(r[1], yr)) && (!only || r[2].indexOf(only) > -1); });
      });
    }
    function sync() {
      fill(mk, 'Any make', makes());
      fill(md, mk.value ? 'Choose a model' : 'Choose a make first', models());
      md.disabled = !mk.value;
    }
    function init() {
      return V ? Promise.resolve() : data('vehicles').then(function (d) {
        if (V) return;
        V = d;
        var years = [];
        for (var i = d._max; i >= d._min; i--) years.push(String(i));
        fill(y, 'Any year', years);
        sync();
      });
    }
    var fail = function () { msg.hidden = false; msg.textContent = 'The vehicle list did not load. Reload the page, or email us your VIN.'; };
    ('IntersectionObserver' in window)
      ? new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); init().catch(fail); } }).observe(form)
      : init().catch(fail);
    form.addEventListener('change', function () { if (V) sync(); msg.hidden = true; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      init().then(function () {
        if (!mk.value || !md.value) {
          msg.hidden = false; msg.textContent = mk.value ? 'Choose a model to see what fits.' : 'Choose a make and model to see what fits.';
          (mk.value ? md : mk).focus(); return;
        }
        if (only) { form.dispatchEvent(new CustomEvent('vehicle', { detail: { year: +y.value, make: mk.value, model: md.value, also: V[mk.value].filter(function (r) { return r[0] === md.value; })[0][3] || [] } })); return; }
        location.href = url('vehicles/' + slug(mk.value) + '/' + slug(md.value) + '/') + (y.value ? '?year=' + y.value : '');
      }).catch(fail);
    });
  });

  // ---- fitment table on a product page
  var box = $('#fitment[data-fit]');
  if (box) {
    var type = box.dataset.fit, col = box.dataset.col, body = $('tbody', box), q = $('input', box), more = $('.more', box), count = $('.count', box), clear = $('.clear', box);
    var rows = null, shown = PAGE, veh = null;
    var LABEL = { h: 'Confirmed fit', m: 'Listed fit', c: 'Confirm before ordering' };
    var tr = function (r) {
      var t = el('tr'), th = el('th'), c;
      th.scope = 'row'; th.appendChild(link(url('vehicles/' + slug(r[0]) + '/' + slug(r[1]) + '/'), r[0] + ' ' + r[1])); t.appendChild(th);
      t.appendChild(el('td', '', r[2]));
      c = el('td', 'no'); c.appendChild(link(url('parts/' + type + '/' + slug(r[5]) + '/'), r[5])); t.appendChild(c);
      if (col) { c = el('td', 'k', r[3]); c.dataset.l = col; t.appendChild(c); }
      if (box.dataset.ref) { c = el('td', 'k', r[6]); c.dataset.l = box.dataset.ref; t.appendChild(c); }
      c = el('td', 'w'); c.appendChild(el('span', 'fit ' + r[4], LABEL[r[4]])); t.appendChild(c);
      if ('notes' in box.dataset) t.appendChild(el('td', 'nt', r[7]));
      return t;
    };
    var draw = function () {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = norm(q.value);
      var hit = rows.filter(function (r) {
        if (veh) return r[0] === veh.make && (r[1] === veh.model || veh.also.indexOf(r[1]) > -1) && (!veh.year || inYears(r[2], veh.year));
        if (!words.length) return true;
        if (n.length > 3 && (norm(r[5]).indexOf(n) > -1 || norm(r[6]).indexOf(n) > -1 || norm(r[8] || '').indexOf(n) > -1)) return true;
        var s = (r[0] + ' ' + r[1] + ' ' + r[5] + ' ' + r[6] + ' ' + r[3]).toLowerCase();
        return words.every(function (w) { return s.indexOf(w) > -1 || (norm(w) && norm(r[1]).indexOf(norm(w)) > -1) || (/^(19|20)\d\d$/.test(w) && inYears(r[2], +w)); });
      });
      body.textContent = '';
      hit.slice(0, shown).forEach(function (r) { body.appendChild(tr(r)); });
      var name = veh ? (veh.year ? veh.year + ' ' : '') + veh.make + ' ' + veh.model : '';
      count.textContent = hit.length
        ? hit.length.toLocaleString('en-CA') + (hit.length === 1 ? ' match' : ' matches') + (name ? ' for ' + name : '')
        : 'Nothing listed' + (name ? ' for ' + name : ' for that search') + '. Send us your VIN and we will check.';
      more.hidden = hit.length <= shown; clear.hidden = !veh;
    };
    var ready = function () {
      return rows ? Promise.resolve() : data('fit-' + type).then(function (d) { rows = d; });
    };
    var fail2 = function () { count.textContent = 'The full list did not load. Reload the page, or email us your VIN.'; };
    var go = function () { ready().then(draw).catch(fail2); };
    q.addEventListener('focus', function () { ready().catch(fail2); });
    q.addEventListener('input', function () { veh = null; shown = PAGE; go(); });
    more.addEventListener('click', function () { shown += 50; go(); });
    clear.addEventListener('click', function () { veh = null; q.value = ''; shown = PAGE; go(); });
    var lf = $('form.look[data-only]');
    if (lf) lf.addEventListener('vehicle', function (e) {
      veh = e.detail; q.value = ''; shown = 200;
      ready().then(function () { draw(); box.scrollIntoView(); count.focus({ preventScroll: true }); }).catch(fail2);
    });
  }

  // ---- year filter on a vehicle page
  var ys = $('#vyear');
  if (ys) {
    var apply = function () {
      var yr = +ys.value;
      $$('.vsys').forEach(function (s) {
        var n = 0;
        $$('.vrow', s).forEach(function (r) { r.hidden = !!yr && !inYears(r.dataset.y, yr); if (!r.hidden) n++; });
        $('.n', s).textContent = n + (n === 1 ? ' match' : ' matches');
        $('.none', s).hidden = n > 0;
      });
      $('#vy').textContent = yr ? yr + ' ' : '';
      $$('a[data-ask]').forEach(function (a) { a.href = url('contact/') + '?vehicle=' + encodeURIComponent((yr ? yr + ' ' : '') + ys.dataset.v); });
    };
    var want = param('year');
    if (want && $$('option', ys).some(function (o) { return o.value === want; })) ys.value = want;
    ys.addEventListener('change', apply); apply();
  }

  // ---- most pad brands build their part number around the FMSI number: ACT1280, ZD1280, 17D1280C, 105.12800
  function padNumber(term) {
    var t = term.toUpperCase().replace(/\s+/g, ''), m = /^(?:1[47]D|AMD|ACT|EUR|ASP|ZD|ZX|QC|OEX|PD|MX|SX|EC|BC|BE|BP|EHT|SGD|PGD|MGD|SP|PC|CFC|SBC|MKD|TPC|PCD|SCD|OE|AD|CX|GX|MXD|CMX|DG|TCD|D)-?(\d{3,4})[A-Z]{0,3}$/.exec(t)
      || /^(?:1[67]|Z\d\d)-(\d{3,4})[A-Z]?$/.exec(t) || /^\d{3}\.0?(\d{3,4})[0-9]$/.exec(t) || /^1551-?0?(\d{3,4})-?\d\d$/.exec(t);
    return m ? 'D' + m[1] : '';
  }

  // ---- find the parts for a number someone typed
  function findParts(N, term) {
    var n = norm(term);
    var keys = function (r) { return [r[0]].concat(r[2], r[5] || []).map(norm); };
    var is = function (k) { return k === n || k === 'D' + n; };
    // our own, FMSI and OE numbers first; other brands' numbers only when none of those match
    var same = function () {
      var own = N.filter(function (r) { return [r[0]].concat(r[2]).map(norm).some(is); });
      return own.length ? own : N.filter(function (r) { return (r[5] || []).map(norm).some(is); });
    };
    var exact = same(), full = /^\s*(D?\d{2,4}[A-Z]?)\s*-\s*[789]\d{3}\s*$/i.exec(term);
    if (!exact.length && /^AMD\d/.test(n)) { n = n.slice(2); exact = same(); } // AMD1003 for a pad sold as AMD1003M
    if (!exact.length && full) { n = norm(full[1]); exact = same(); } // full FMSI, D1003-7904
    var fmsi = exact.length ? '' : padNumber(term);
    if (fmsi) {
      var pad = N.filter(function (r) { return r[1] === 'brake-pads' && r[2].concat(r[5] || []).some(function (k) { return k.replace(/[A-Z]+$/, '') === fmsi; }); });
      // an A pad is its own part, so D465 is not D465A. Other brands use letters their own way, so theirs do not count here.
      var letter = /^(?:AMD|BC|D)?\d{3,4}([A-Z]?)/.exec(norm(term)), wantA = letter && letter[1] === 'A';
      var right = letter ? pad.filter(function (r) { return /\dA/.test(r[0]) === wantA; }) : pad;
      if (right.length) return { exact: [], all: right }; // read from another brand's number, so show it and let the shopper confirm
      if (pad.length) return { exact: [], all: pad, other: true };
    }
    return { exact: exact, all: exact.length ? exact : n.length < 3 ? [] : N.filter(function (r) { return keys(r).some(function (k) { return k.indexOf(n) > -1; }); }) };
  }

  // ---- a vehicle typed into the number search: "f250", "2015 Ford F-250 brake pads"
  function findVehicles(V, term) {
    var year = (/\b(?:19|20)\d\d\b/.exec(term) || [''])[0], words = term.replace(year, ' ').split(/\s+/).filter(Boolean), out = [];
    for (; words.length && !out.length; words.pop()) {
      var n = norm(words.join(''));
      if (n.length < 3) break;
      Object.keys(V).forEach(function (make) {
        V[make].forEach(function (r) {
          if ([r[0]].concat(r[3] || []).some(function (m) { return norm(m).indexOf(n) === 0 || (n.length > norm(make).length && norm(make + m).indexOf(n) === 0); })) out.push({ make: make, r: r });
        });
      });
    }
    return out.slice(0, 12).map(function (x) { return { text: x.make + ' ' + modelText(x.r), href: url('vehicles/' + slug(x.make) + '/' + slug(x.r[0]) + '/') + (year && inYears(x.r[1], +year) ? '?year=' + year : '') }; });
  }

  // ---- number search
  var res = $('#results');
  if (res) {
    var term = param('q').trim(), head = $('#rh');
    $$('input[name=q]').forEach(function (i) { i.value = term; });
    if (term) Promise.all([data('numbers'), data('vehicles')]).then(function (d) {
      var N = d[0];
      var found = findParts(N, term), exact = found.exact, hit = found.all;
      if (exact.length === 1) { location.replace(url('parts/' + exact[0][1] + '/' + slug(exact[0][0]) + '/')); return; }
      var cars = exact.length ? [] : findVehicles(d[1], term);
      cars.forEach(function (c) { $('#vmatch .chips').appendChild(link(c.href, c.text, 'chip')); });
      $('#vmatch').hidden = !cars.length;
      head.textContent = found.other ? 'No exact match for \u201c' + term + '\u201d. A pad with an A in its number is a different part, so check the number before you order.' : cars.length && !hit.length ? 'Vehicles for \u201c' + term + '\u201d' : hit.length ? hit.length + (hit.length === 1 ? ' part matches ' : ' parts match ') + '\u201c' + term + '\u201d' : 'No match for \u201c' + term + '\u201d';
      $('#nomatch').hidden = hit.length > 0 || cars.length > 0;
      var ask = $('#nomatch a'); ask.href = url('contact/') + '?part=' + encodeURIComponent(term);
      $('#rt').hidden = !hit.length;
      hit.slice(0, 100).forEach(function (r) {
        var t = el('tr'), th = el('th', 'no'); th.scope = 'row';
        th.appendChild(link(url('parts/' + r[1] + '/' + slug(r[0]) + '/'), r[0])); t.appendChild(th);
        t.appendChild(el('td', '', r[4])); var c = el('td', 'k', r[2].join(', ')); c.dataset.l = 'Replaces'; t.appendChild(c);
        t.appendChild(el('td', 'nt', r[3])); res.appendChild(t);
      });
    }).catch(function () { head.textContent = 'The number list did not load. Reload the page to try again.'; });
  }

  // ---- parts page filter
  var chips = $$('.chip[data-system]');
  if (chips.length) {
    var pick = function (s) {
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.system === s); });
      $$('#tiles .tile').forEach(function (t) { t.hidden = !!s && t.dataset.system !== s; });
    };
    var fromHash = function () { var s = location.hash.slice(1); pick(chips.some(function (c) { return c.dataset.system === s; }) ? s : ''); };
    chips.forEach(function (c) { c.addEventListener('click', function () { pick(c.dataset.system); history.replaceState(null, '', c.dataset.system ? '#' + c.dataset.system : location.pathname + location.search); }); });
    addEventListener('hashchange', fromHash); fromHash();
  }

  // ---- contact, wholesale and review forms, sent to the existing Cloudflare worker
  function sayIn(st) { return function (t, bad) { st.hidden = false; st.textContent = t; st.classList.toggle('bad', !!bad); }; }
  function failed(err, what, f) { return (err.message && !/fetch|network|load/i.test(err.message) ? err.message + ' ' : what + ' did not send. ') + 'You can email us at ' + f.dataset.mail + '.'; }
  function send(body) {
    return fetch('https://ample-contact.ampleproducts.workers.dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return r.ok && d.ok ? d : Promise.reject(new Error(d.error || '')); }); });
  }
  $$('form[data-send]').forEach(function (f) {
    var st = $('.st', f), b = $('button', f), g = function (n) { return f.elements[n] ? f.elements[n].value.trim() : ''; };
    ['part', 'vehicle'].forEach(function (k) { if (f.elements[k] && param(k)) f.elements[k].value = param(k).slice(0, 80); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (b.disabled || !f.reportValidity()) return;
      var trade = f.dataset.send === 'wholesale', extra = [['Business', 'business'], ['Phone', 'phone'], ['Part number', 'part'], ['Vehicle or VIN', 'vehicle']]
        .filter(function (x) { return g(x[1]); }).map(function (x) { return x[0] + ': ' + g(x[1]); });
      var say = sayIn(st);
      b.disabled = true; say('Sending...');
      send({
        name: g('name'), email: g('email'),
        subject: (trade ? 'Wholesale request: ' + g('business') : 'Part question' + (g('part') ? ': ' + g('part') : '')).slice(0, 200),
        message: extra.concat('', g('message')).join('\n'), _ample_referral_url: g('_ample_referral_url')
      }).then(function () { f.reset(); say('Thanks. We have your message and will reply within two business days.'); })
        .catch(function (err) { say(failed(err, 'Your message', f), true); })
        .then(function () { b.disabled = false; });
    });
  });

  // ---- reviews on a part page: show one star rating at a time
  $$('.rvw .dist').forEach(function (d) {
    var sec = d.closest('.rvw'), count = $('.count', sec), on = '';
    d.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      on = on === b.dataset.stars ? '' : b.dataset.stars;
      $$('button', d).forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.stars === on); });
      var n = 0;
      $$('.revs li', sec).forEach(function (li) { li.hidden = !!on && li.dataset.r !== on; if (!li.hidden) n++; });
      count.hidden = !on;
      count.textContent = on ? 'Showing ' + n + (n === 1 ? ' review' : ' reviews') + ' with ' + on + (on === '1' ? ' star.' : ' stars.') + ' Choose it again to see all.' : '';
    });
  });

  // ---- the review form
  var rf = $('form[data-review]');
  if (rf) (function () {
    var x = rf.elements, which = $('.which', rf), out = $('.pickstar output', rf), st = $('.st', rf), btn = $('button', rf), say = sayIn(st);
    var hit = null, asked = '', v = function (k) { return x[k].value.trim(); }, picked = function (k) { var c = $('input[name=' + k + ']:checked', rf); return c ? c.value : ''; };
    var hint = which.textContent; // the line keeps its height, so the stars below do not move under a tap
    var tell = function (t, bad) { which.textContent = t || hint; which.classList.toggle('bad', !!bad); };
    // a link from a part page carries line/slug, so numbers used in two lines stay apart
    function find(term, line) {
      asked = term; hit = null; x.part.setCustomValidity('');
      if (!term) { tell(''); return Promise.resolve(); }
      return data('numbers').then(function (N) {
        if (asked !== term) return;
        var all = findParts(N, term).exact.filter(function (r) { return !line || r[1] === line; });
        hit = all.length === 1 ? all[0] : null;
        if (!hit) {
          x.part.setCustomValidity(all.length ? 'More than one part has this number. Open the part page and choose Write a review there.' : 'We do not list this number. Check the box and try again.');
          tell(x.part.validationMessage, true); return;
        }
        x.part.value = hit[0]; tell(hit[4] + '. ' + hit[3] + '.');
        return data('fit-' + hit[1]).then(function (F) {
          var dl = $('#models'), seen = {}; dl.textContent = '';
          F.forEach(function (r) { var m = r[0] + ' ' + r[1]; if (r[5] === hit[0] && !seen[m]) { seen[m] = 1; var o = el('option'); o.value = m; dl.appendChild(o); } });
        });
      }).catch(function () { tell(''); }); // the list did not load: take the number as typed
    }
    var from = param('part').split('/');
    if (from[0]) { x.part.value = from[from.length - 1].toUpperCase(); find(x.part.value, from.length > 1 ? from[0] : ''); }
    x.part.addEventListener('input', function () { x.part.setCustomValidity(''); });
    x.part.addEventListener('change', function () { find(v('part')); });
    rf.addEventListener('change', function (e) { if (e.target.name === 'rating') out.textContent = e.target.parentNode.textContent.trim(); });
    function card(r) { // the review as it would look on the part page; text only, never markup
      var c = $('.mine', rf) || rf.insertBefore(el('div', 'mine full'), st.nextSibling), top = el('p', 'veh'), who = el('p', 'nm', r.name);
      c.textContent = '';
      c.appendChild(el('span', 'st r' + r.rating * 10)); top.appendChild(el('strong', '', r.vehicle));
      top.appendChild(el('span', 'fit ' + (r.fit === 'yes' ? 'h' : 'c'), { yes: 'It fit', changes: 'Fit after changes', no: 'Did not fit' }[r.fit]));
      c.appendChild(top); c.appendChild(el('p', '', r.text)); c.appendChild(who);
    }
    rf.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      (asked === v('part') ? Promise.resolve() : find(v('part'))).then(function () {
        if (!rf.reportValidity()) return;
        var part = hit ? hit[1] + '/' + slug(hit[0]) : v('part'), r = { rating: +picked('rating'), fit: picked('fit'), vehicle: v('year') + ' ' + v('vehicle'), text: v('text'), name: v('name') };
        var done = function (t) { card(r); rf.reset(); out.textContent = ''; tell(''); asked = ''; hit = null; say(t); };
        if ('demo' in rf.dataset) { done('Preview only, so nothing was sent. This is how the review would look once it is approved.'); return; }
        btn.disabled = true; say('Sending...');
        // add-review.mjs reads these lines back, so keep the labels in step
        send({
          name: r.name, email: v('email'), subject: 'Review of ' + (hit ? hit[0] : part) + ': ' + r.rating + ' of 5',
          message: ['Part: ' + part, 'Rating: ' + r.rating, 'Fit: ' + r.fit, 'Vehicle: ' + r.vehicle, 'Reviewer: ' + v('by'), 'Bought at: ' + v('shop'), '', r.text].join('\n'),
          _ample_referral_url: v('_ample_referral_url')
        }).then(function () { done('Thanks. We will check your review for spam, then it goes on the part page. It will look like this.'); })
          .catch(function (err) { say(failed(err, 'Your review', rf), true); })
          .then(function () { btn.disabled = false; });
      });
    });
  })();
})();
