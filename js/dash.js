/* Standalone runtime for the Midlands 1000 dashboard.
   =====================================================================
   On claude.ai this page runs inside a dashboard artifact, which supplies
   a `dash` object and d3. Neither exists on a static host, so this file
   provides the same small surface app.js already uses:

     dash.calc(id, {inputs, title, fn})   a derived value, memoised
     dash.data(id)                        {status, data} for a dataset or calc
     dash.draw(name, fn | {mount,update}) render into [data-draw="name"]
     dash.draw(name)                      force that one to redraw
     dash.params() / dash.setParams(o)    filter state, mirrored to the URL
     dash.setLink(s) / dash.colors

   and the handful of d3 helpers the calcs call. The bar chart is drawn
   with plain DOM in app.js, so no charting library is needed.

   Data arrives through window.__SECURE_TEXT__ when js/gate.js is present
   (the encrypted build) and through plain fetch otherwise.               */
(function () {
  'use strict';

  /* ---------------------------------------------------------- d3 helpers */
  var groupBy = function (rows, key) {
    var m = new Map();
    rows.forEach(function (r) {
      var k = key(r);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    });
    return m;
  };
  window.d3 = {
    format: function () {
      return function (n) {
        if (n == null || isNaN(n)) return String(n);
        var s = String(Math.round(n * 100) / 100).split('.');
        s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return s.join('.');
      };
    },
    ascending: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; },
    sum: function (rows, f) {
      var t = 0;
      rows.forEach(function (r) { t += (f ? f(r) : r) || 0; });
      return t;
    },
    max: function (rows, f) {
      var m = -Infinity;
      rows.forEach(function (r) { var v = f ? f(r) : r; if (v > m) m = v; });
      return m === -Infinity ? undefined : m;
    },
    group: groupBy,
    rollup: function (rows, reduce, key) {
      var out = new Map();
      groupBy(rows, key).forEach(function (v, k) { out.set(k, reduce(v)); });
      return out;
    }
  };

  /* ------------------------------------------------------------ csv parse */
  function parseCsv(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    var head = rows.shift();
    return rows.filter(function (r) { return r.length === head.length; })
      .map(function (r) {
        var o = {};
        for (var j = 0; j < head.length; j++) o[head[j]] = r[j];
        return o;
      });
  }

  /* ----------------------------------------------------------- the state */
  var DATASETS = {
    companies: 'data/companies.csv',
    midmarket: 'data/midmarket.csv',
    largeSites: 'data/largeSites.csv',
    mmSites: 'data/mmSites.csv'
  };
  var rowsOf = {}, calcs = {}, draws = {}, mounted = {};
  var cache = {}, fixed = {}, ready = false, failed = null, params = {};

  function readParams() {
    var out = {};
    (location.hash.replace(/^#/, '') || '').split('&').forEach(function (p) {
      if (!p) return;
      var i = p.indexOf('=');
      if (i > 0) out[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1));
    });
    return out;
  }
  function writeParams() {
    var parts = Object.keys(params).filter(function (k) { return params[k]; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); });
    var h = parts.join('&');
    if (h !== location.hash.replace(/^#/, '')) {
      history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
    }
  }

  function data(id) {
    if (failed) return { status: 'error', error: failed };
    if (!ready) return { status: 'loading' };
    if (Object.prototype.hasOwnProperty.call(rowsOf, id)) {
      return { status: 'ok', data: rowsOf[id] };
    }
    var c = calcs[id];
    if (!c) return { status: 'error', error: 'no calc named ' + id };
    /* A calc marked static reads no filter, so it is worked out once and kept
       across filter changes. Without this, every keystroke re-rolled the whole
       twenty-thousand-row trading table through six option lists. */
    var store = c.static ? fixed : cache;
    if (Object.prototype.hasOwnProperty.call(store, id)) {
      return { status: 'ok', data: store[id] };
    }
    try {
      store[id] = c.fn.apply(null, (c.inputs || []).map(function (n) { return rowsOf[n]; }));
    } catch (e) {
      return { status: 'error', error: String(e) };
    }
    return { status: 'ok', data: store[id] };
  }

  function runDraw(name) {
    var spec = draws[name];
    if (!spec) return;
    var els = document.querySelectorAll('[data-draw="' + name + '"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      try {
        if (typeof spec === 'function') { spec(el); continue; }
        if (!mounted[name]) { if (spec.mount) spec.mount(el); mounted[name] = true; }
        if (spec.update) spec.update(el);
      } catch (e) {
        if (window.console) console.error('draw ' + name, e);
      }
    }
  }
  function renderAll() { Object.keys(draws).forEach(runDraw); }

  window.dash = {
    colors: ['#2F6DB5', '#6FA8DC', '#9CC3E5', '#C9DCF0'],
    calc: function (id, cfg) { calcs[id] = cfg; },
    data: data,
    draw: function (name, spec) {
      if (spec === undefined) { runDraw(name); return; }
      draws[name] = spec;
      if (ready) runDraw(name);
    },
    params: function () { return params; },
    setParams: function (o) {
      Object.keys(o).forEach(function (k) {
        if (o[k] === null || o[k] === undefined || o[k] === '') delete params[k];
        else params[k] = o[k];
      });
      cache = {};
      writeParams();
      renderAll();
    },
    setLink: function () { renderAll(); }
  };

  /* ------------------------------------------------------------- loading */
  function getText(url) {
    if (typeof window.__SECURE_TEXT__ === 'function') return window.__SECURE_TEXT__(url);
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
      return r.text();
    });
  }

  function start() {
    params = readParams();
    var names = Object.keys(DATASETS);
    Promise.all(names.map(function (n) {
      return getText(DATASETS[n]).then(function (t) { rowsOf[n] = parseCsv(t); });
    })).then(function () {
      ready = true;
      renderAll();
    }).catch(function (e) {
      failed = String(e && e.message || e);
      ready = true;
      renderAll();
      if (window.console) console.error(e);
    });
    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(renderAll, 180);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
