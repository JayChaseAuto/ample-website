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
  if (menu) menu.addEventListener('click', function () {
    menu.setAttribute('aria-expanded', $('.head').classList.toggle('open'));
  });

  // ---- vehicle lookup
  function fill(sel, first, list) {
    var keep = sel.value;
    sel.textContent = '';
    sel.appendChild(new Option(first, ''));
    list.forEach(function (v) { sel.appendChild(new Option(v, v)); });
    if (list.indexOf(keep) > -1) sel.value = keep;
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
      fill(md, mk.value ? 'Choose a model' : 'Choose a make first', models().map(function (r) { return r[0]; }));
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
        if (only) { form.dispatchEvent(new CustomEvent('vehicle', { detail: { year: +y.value, make: mk.value, model: md.value } })); return; }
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
        if (veh) return r[0] === veh.make && r[1] === veh.model && (!veh.year || inYears(r[2], veh.year));
        if (!words.length) return true;
        if (n.length > 3 && (norm(r[5]).indexOf(n) > -1 || norm(r[6]).indexOf(n) > -1)) return true;
        var s = (r[0] + ' ' + r[1] + ' ' + r[5] + ' ' + r[6] + ' ' + r[3]).toLowerCase();
        return words.every(function (w) { return s.indexOf(w) > -1 || (/^(19|20)\d\d$/.test(w) && inYears(r[2], +w)); });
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

  // ---- number search
  var res = $('#results');
  if (res) {
    var term = param('q').trim(), head = $('#rh');
    $$('input[name=q]').forEach(function (i) { i.value = term; });
    if (term) data('numbers').then(function (N) {
      var n = norm(term);
      var keys = function (r) { return [r[0]].concat(r[2], r[5] || []).map(norm); };
      var same = function () { return N.filter(function (r) { return keys(r).some(function (k) { return k === n || k === 'D' + n; }); }); };
      var exact = same(), full = /^\s*(D?\d{2,4}[A-Z]?)\s*-\s*7\d{3}\s*$/i.exec(term);
      if (!exact.length && full) { n = norm(full[1]); exact = same(); } // full FMSI, D1003-7904
      if (exact.length === 1) { location.replace(url('parts/' + exact[0][1] + '/' + slug(exact[0][0]) + '/')); return; }
      var hit = exact.length ? exact : n.length < 3 ? [] : N.filter(function (r) { return keys(r).some(function (k) { return k.indexOf(n) > -1; }); });
      head.textContent = hit.length ? hit.length + (hit.length === 1 ? ' part matches ' : ' parts match ') + '\u201c' + term + '\u201d' : 'No match for \u201c' + term + '\u201d';
      $('#nomatch').hidden = hit.length > 0;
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

  // ---- contact and wholesale forms, sent to the existing Cloudflare worker
  $$('form[data-send]').forEach(function (f) {
    var st = $('.st', f), b = $('button', f), g = function (n) { return f.elements[n] ? f.elements[n].value.trim() : ''; };
    ['part', 'vehicle'].forEach(function (k) { if (f.elements[k] && param(k)) f.elements[k].value = param(k).slice(0, 80); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (b.disabled || !f.reportValidity()) return;
      var trade = f.dataset.send === 'wholesale', extra = [['Business', 'business'], ['Phone', 'phone'], ['Part number', 'part'], ['Vehicle or VIN', 'vehicle']]
        .filter(function (x) { return g(x[1]); }).map(function (x) { return x[0] + ': ' + g(x[1]); });
      var say = function (t, bad) { st.hidden = false; st.textContent = t; st.classList.toggle('bad', !!bad); };
      b.disabled = true; say('Sending...');
      fetch('https://ample-contact.ampleproducts.workers.dev', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: g('name'), email: g('email'),
          subject: (trade ? 'Wholesale request: ' + g('business') : 'Part question' + (g('part') ? ': ' + g('part') : '')).slice(0, 200),
          message: extra.concat('', g('message')).join('\n'), _ample_referral_url: g('_ample_referral_url')
        })
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return r.ok && d.ok ? d : Promise.reject(new Error(d.error || '')); }); })
        .then(function () { f.reset(); say('Thanks. We have your message and will reply within two business days.'); })
        .catch(function (err) { say((err.message && !/fetch|network|load/i.test(err.message) ? err.message + ' ' : 'Your message did not send. ') + 'You can email us at ' + f.dataset.mail + '.', true); })
        .then(function () { b.disabled = false; });
    });
  });
})();
