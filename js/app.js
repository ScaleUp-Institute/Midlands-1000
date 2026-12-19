/* Midlands scaling companies. Four views: two cohorts, each by HQ and by trading location. */
const SCALEUP = 'Scaleup (>=20%)';
const SCALING = 'Scaling (10-20%)';
const CLASS_ORDER = ['Scaleup (>=20%)', 'Scaling (10-20%)', 'No qualifying growth',
  'Insufficient data', 'Not measured'];
const CA_ORDER = ['Based there', 'Has a site', 'No'];
const SAME_ORDER = ['TRUE', 'FALSE'];
const YESNO = ['Yes', 'No'];
/* What the most recent three years of accounts say, as opposed to whether the
   company ever cleared the test. A business that scaled into 2021 and has
   grown 12% a year since is a scaleup by the first measure and a scaling
   company by the second. */
const NOW_ORDER = ['Scaleup (>=20%)', 'Scaling (10-20%)', 'Below 10%', 'Not measurable'];
const NUMERIC = new Set(['employees', 'turnover_m', 'scaling_year', 'latest_fy', 'mid_sites',
  'est_employees', 'est_turnover_m', 'sites', 'n_las', 'growth_now_pct']);

const nf = d3.format(',');
/* True when the element sits in a tab that is not currently shown. */
function hiddenTab(el) {
  const sec = el.closest ? el.closest('.tabsec') : null;
  return !!(sec && sec.hidden);
}
const n0 = (v) => (v === '' || v == null ? '-' : nf(+v));

/* ---- shared helpers ----------------------------------------------------- */
function ready(el, id) {
  const d = dash.data(id);
  if (d.status === 'loading') return null;
  el.classList.remove('dash-skeleton');
  if (d.status === 'error') {
    el.replaceChildren(Object.assign(document.createElement('p'),
      { className: 'failed', textContent: 'This could not be loaded.' }));
    return null;
  }
  return d;
}
function num(name, id) {
  dash.draw(name, (node) => {
    const d = dash.data(id);
    node.classList.remove('dash-skeleton');
    node.textContent = (d.status === 'ok' && d.data != null) ? nf(d.data) : '-';
  });
}
function statNum(name, id, field) {
  dash.draw(name, (node) => {
    const d = dash.data(id);
    node.classList.remove('dash-skeleton');
    node.textContent = (d.status === 'ok' && d.data && d.data[0]) ? nf(d.data[0][field]) : '-';
  });
}

function tooltip(box) {
  const t = document.createElement('div');
  t.className = 'tip';
  box.appendChild(t);
  return {
    show(parts, x, y) {
      t.replaceChildren(...parts);
      t.style.opacity = '1';
      const w = t.offsetWidth, bw = box.clientWidth;
      t.style.left = Math.max(0, Math.min(x - w / 2, bw - w)) + 'px';
      t.style.top = Math.max(0, y) + 'px';
    },
    hide() { t.style.opacity = '0'; }
  };
}
function tipParts(label, n, extra) {
  const a = document.createElement('div');
  a.textContent = label;
  const b = document.createElement('div');
  const strong = document.createElement('b');
  strong.textContent = nf(n) + (extra || '');
  b.appendChild(strong);
  return [a, b];
}

/* Label widths are needed to decide where the bars start. Measuring them in
   the SVG means a forced re-layout per label, and on a page carrying a few
   thousand table rows that cost most of a second per chart. A canvas measures
   the same text without touching layout at all. */
const textWidth = (function () {
  let ctx = null;
  return function (s, font) {
    if (!ctx) ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font || '13px system-ui, -apple-system, "Segoe UI", sans-serif';
    return ctx.measureText(String(s)).width;
  };
})();

function hbars(el, id, opts) {
  const o = opts || {};
  /* A chart in a tab that is not on screen has nothing to measure against, and
     drawing it on every filter change is pure waste. It is drawn when its tab
     is opened instead. */
  if (hiddenTab(el)) return;
  const d = ready(el, id);
  if (!d) return;
  const rows = d.data || [];
  el.replaceChildren();
  if (!rows.length) {
    el.appendChild(Object.assign(document.createElement('p'),
      { className: 'caveat', textContent: 'Nothing to show.' }));
    return;
  }
  el.style.position = 'relative';
  const tip = tooltip(el);
  const W = Math.max(el.clientWidth, 240);
  const padT = 6, padB = 22, H = rows.length * 34 + padT + padB;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (name, attrs) => {
    const node = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach((k) => node.setAttribute(k, attrs[k]));
    return node;
  };
  const svg = mk('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`,
    role: 'img', 'aria-label': o.aria || 'Bar chart' });
  el.appendChild(svg);

  /* Measure the longest label so the bars start clear of it, on a canvas
     rather than in the SVG: measuring in the document forces a re-layout per
     label, which costs most of a second once a few thousand table rows are on
     the page. */
  const font = getComputedStyle(el).fontSize + ' ' + getComputedStyle(el).fontFamily;
  let labW = 0;
  rows.forEach((r) => { labW = Math.max(labW, textWidth(r.label, font)); });

  const left = Math.min(labW + 12, Math.max(90, W * 0.42));
  const x1 = Math.max(left + 10, W - 54);
  const top = rows.reduce((m, r) => Math.max(m, r.n), 0) || 1;
  const xs = (n) => left + (x1 - left) * (n / top);
  const step = (H - padT - padB) / rows.length;
  const band = step * 0.72;
  const yOf = (i) => padT + i * step + (step - band) / 2;

  rows.forEach((r, i) => {
    svg.appendChild(mk('rect', { class: 'bar', x: left, y: yOf(i), height: band,
      width: Math.max(1, xs(r.n) - left), rx: 2,
      fill: o.color ? o.color(r, i) : dash.colors[0] }));
    const lab = mk('text', { class: 'k vlab', x: left - 8, y: yOf(i) + band / 2,
      dy: '0.34em', 'text-anchor': 'end', fill: 'var(--fg-muted)' });
    lab.textContent = r.label;
    svg.appendChild(lab);
    const val = mk('text', { class: 'v vlab', x: xs(r.n) + 7, y: yOf(i) + band / 2,
      dy: '0.34em' });
    val.textContent = nf(r.n);
    svg.appendChild(val);
    const hit = mk('rect', { class: 'hit', x: 0, y: padT + i * step, width: W,
      height: step, fill: 'transparent' });
    const show = (ev) => tip.show(tipParts(r.label, r.n, ''), ev.offsetX, yOf(i) - 4);
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerleave', tip.hide);
    svg.appendChild(hit);
  });
}

function selectDraw(name, calcId, param, allLabel) {
  dash.draw(name, (sel) => {
    const d = dash.data(calcId);
    const rows = d.status === 'ok' ? (d.data || []) : [];
    sel.replaceChildren(new Option(allLabel, ''),
      ...rows.map((r) => new Option(`${r.label} (${nf(r.n)})`, r.label)));
    sel.value = dash.params()[param] ?? '';
    sel.onchange = () => dash.setParams({ [param]: sel.value || null });
  });
}
function searchDraw(name, param) {
  dash.draw(name, {
    mount(el) {
      let t;
      el.oninput = () => {
        clearTimeout(t);
        t = setTimeout(() => dash.setParams({ [param]: el.value.trim() || null }), 220);
      };
      return true;
    },
    update(el) { if (document.activeElement !== el) el.value = dash.params()[param] ?? ''; }
  });
}
function optCalc(id, src, field, order) {
  dash.calc(id, { inputs: [src], title: 'Filter choices', static: true,
    fn: (rows) => {
      const m = d3.rollup(rows, (v) => v.length, (r) => r[field] || '');
      const keys = [...m.keys()].filter((k) => k !== '');
      keys.sort(order ? (a, b) => order.indexOf(a) - order.indexOf(b) : d3.ascending);
      return keys.map((k) => ({ label: k, n: m.get(k) }));
    } });
}
/* A table body drawn from a calc, with one cell spec per column.

   The trading tables run to twenty thousand rows, and building that many
   cells one element at a time takes about twelve seconds. One HTML string
   assigned once does the same work in well under a second, so the rows are
   serialised here rather than created node by node. Everything interpolated
   is escaped. A table inside a tab that is not on screen is skipped entirely
   and drawn when that tab is opened. */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);

function rowsDraw(name, calcId, sortRef, keyOf, cellsOf, limit) {
  dash.draw(name, (tb) => {
    const d = dash.data(calcId);
    if (d.status === 'loading' || hiddenTab(tb)) return;
    const rows = (d.status === 'ok' ? (d.data || []) : []).slice();
    rows.sort((a, b) => {
      const xv = a[sortRef.key] ?? '', yv = b[sortRef.key] ?? '';
      if (NUMERIC.has(sortRef.key)) {
        const nx = xv === '' ? -Infinity : +xv, ny = yv === '' ? -Infinity : +yv;
        return (nx < ny ? -1 : nx > ny ? 1 : 0) * sortRef.dir;
      }
      return d3.ascending(String(xv), String(yv)) * sortRef.dir;
    });
    const out = [];
    (limit ? rows.slice(0, limit) : rows).forEach((r) => {
      out.push('<tr data-key="', esc(keyOf(r)), '">');
      cellsOf(r).forEach(([v, cls, tip]) => {
        out.push('<td');
        if (cls) out.push(' class="', esc(cls), '"');
        if (tip) out.push(' title="', esc(tip), '"');
        out.push('>', esc(v), '</td>');
      });
      out.push('</tr>');
    });
    tb.innerHTML = out.join('');
  });
}
function wireSort(sectionId, attr, sortRef, drawName) {
  document.querySelectorAll(`#${sectionId} th[data-${attr}]`).forEach((th) => {
    th.onclick = () => {
      const k = th.dataset[attr];
      if (sortRef.key === k) sortRef.dir = -sortRef.dir;
      else { sortRef.key = k; sortRef.dir = NUMERIC.has(k) ? -1 : 1; }
      dash.draw(drawName);
    };
  });
}
function groupCalcs(K, SRC) {
  dash.calc(`${K}GroupRows`, { inputs: [SRC], static: true,
    title: 'Corporate groups with more than one company in the list',
    fn: (rows) => {
      const g = d3.group(rows.filter((r) => r.group_id), (r) => r.group_id);
      const out = [];
      g.forEach((v) => {
        if (v.length < 2) return;
        out.push({ group_name: v[0].group_name || v[0].group_id, group_size: v.length,
          scaleups: v.filter((r) => r.classification === SCALEUP).length });
      });
      out.sort((a, b) => b.group_size - a.group_size || b.scaleups - a.scaleups
        || d3.ascending(a.group_name, b.group_name));
      return out.slice(0, 15);
    } });
  dash.calc(`${K}GroupStats`, { inputs: [SRC], static: true, title: 'Group totals',
    fn: (rows) => {
      const g = d3.group(rows.filter((r) => r.group_id), (r) => r.group_id);
      let n = 0, groups = 0, dbl = 0;
      g.forEach((v) => {
        if (v.length < 2) return;
        groups += 1; n += v.length;
        if (v.filter((r) => r.classification === SCALEUP).length > 1) dbl += 1;
      });
      return [{ companies: n, groups: groups, doubled: dbl }];
    } });
  dash.draw(`${K}GroupRows`, (tb) => {
    const d = dash.data(`${K}GroupRows`);
    if (d.status === 'loading') return;
    const rows = d.status === 'ok' ? (d.data || []) : [];
    tb.replaceChildren();
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.group_name;
      [[r.group_name, 'grp'], [nf(r.group_size), 'num'], [nf(r.scaleups), 'num']]
        .forEach(([v, cls]) => {
          const td = document.createElement('td');
          td.className = cls;
          td.textContent = v;
          tr.appendChild(td);
        });
      tb.appendChild(tr);
    });
  });
  dash.draw(`${K}GroupNote`, (el) => {
    const d = dash.data(`${K}GroupStats`);
    el.textContent = (d.status === 'ok' && d.data && d.data[0])
      ? `${nf(d.data[0].companies)} companies sit in ${nf(d.data[0].groups)} groups alongside another `
        + `listed company. ${nf(d.data[0].doubled)} of those groups contribute more than one scaleup, `
        + 'each measured on its own filed accounts.'
      : '-';
  });
}

/* ---- a cohort seen by head office --------------------------------------- */
function hqCohort(K, SRC) {
  dash.calc(`${K}Total`, { inputs: [SRC], static: true, title: 'Companies in the list',
    fn: (rows) => rows.length });
  dash.calc(`${K}Scaleups`, { inputs: [SRC], static: true, title: 'Scaleups at 20% a year',
    fn: (rows) => rows.filter((r) => r.classification === SCALEUP).length });
  dash.calc(`${K}Scaling`, { inputs: [SRC], static: true, title: 'Scaling at 10 to 20% a year',
    fn: (rows) => rows.filter((r) => r.classification === SCALING).length });
  dash.calc(`${K}ByClass`, { inputs: [SRC], static: true, title: 'Companies by classification',
    fn: (rows) => {
      const m = d3.rollup(rows, (v) => v.length, (r) => r.classification);
      return CLASS_ORDER.filter((k) => m.has(k)).map((k) => ({ label: k, n: m.get(k) }));
    } });
  groupCalcs(K, SRC);

  dash.calc(`${K}Filtered`, { inputs: [SRC], title: 'The list, as filtered on the page',
    fn: (rows) => {
      const p = dash.params();
      const q = (p[`${K}q`] || '').trim().toLowerCase();
      return rows.filter((r) =>
        (!p[`${K}cls`] || r.classification === p[`${K}cls`])
        && (!p[`${K}reg`] || r.region === p[`${K}reg`])
        && (!p[`${K}cty`] || r.county === p[`${K}cty`])
        && (!p[`${K}la`] || r.local_authority === p[`${K}la`])
        && (!p[`${K}wm`] || r.wmca === p[`${K}wm`])
        && (!p[`${K}em`] || r.emcca === p[`${K}em`])
        && (!p[`${K}sm`] || r.same_region === p[`${K}sm`])
        && (!p[`${K}site`] || (r.operating_las || '').split(', ').includes(p[`${K}site`]))
        && (!p[`${K}now`] || r.status_now === p[`${K}now`])
        && (!p[`${K}up`] || r.up_country === p[`${K}up`])
        && (!q || r.company.toLowerCase().includes(q)
          || (r.group_name || '').toLowerCase().includes(q)));
    } });

  optCalc(`${K}ClassOpts`, SRC, 'classification', CLASS_ORDER);
  optCalc(`${K}RegionOpts`, SRC, 'region');
  optCalc(`${K}CountyOpts`, SRC, 'county');
  optCalc(`${K}LaOpts`, SRC, 'local_authority');
  optCalc(`${K}WmcaOpts`, SRC, 'wmca', CA_ORDER);
  optCalc(`${K}EmccaOpts`, SRC, 'emcca', CA_ORDER);
  optCalc(`${K}SameOpts`, SRC, 'same_region', SAME_ORDER);
  optCalc(`${K}NowOpts`, SRC, 'status_now', NOW_ORDER);
  optCalc(`${K}UpOpts`, SRC, 'up_country');
  dash.calc(`${K}SiteOpts`, { inputs: [SRC], static: true,
    title: 'Local authorities where these companies have an operating site',
    fn: (rows) => {
      const m = new Map();
      rows.forEach((r) => (r.operating_las || '').split(', ').filter(Boolean)
        .forEach((la) => m.set(la, (m.get(la) || 0) + 1)));
      return [...m.keys()].sort(d3.ascending).map((k) => ({ label: k, n: m.get(k) }));
    } });

  [`${K}Total1`, `${K}Total2`, `${K}Total3`].forEach((n) => num(n, `${K}Total`));
  num(`${K}Scaling`, `${K}Scaling`);
  [`${K}Scaleups`, `${K}Scaleups2`].forEach((n) => num(n, `${K}Scaleups`));
  dash.draw(`${K}ByClass`, (el) => hbars(el, `${K}ByClass`, {
    aria: 'Companies by classification',
    color: (r) => (r.label === SCALEUP ? dash.colors[0] : 'var(--chart-muted)')
  }));

  selectDraw(`${K}fRegion`, `${K}RegionOpts`, `${K}reg`, 'All regions');
  selectDraw(`${K}fCounty`, `${K}CountyOpts`, `${K}cty`, 'All counties');
  selectDraw(`${K}fLa`, `${K}LaOpts`, `${K}la`, 'All local authorities');
  selectDraw(`${K}fSite`, `${K}SiteOpts`, `${K}site`, 'Anywhere');
  selectDraw(`${K}fSame`, `${K}SameOpts`, `${K}sm`, 'HQ region vs operations');
  selectDraw(`${K}fWmca`, `${K}WmcaOpts`, `${K}wm`, 'Any West Midlands CA status');
  selectDraw(`${K}fEmcca`, `${K}EmccaOpts`, `${K}em`, 'Any East Midlands CA status');
  selectDraw(`${K}fClass`, `${K}ClassOpts`, `${K}cls`, 'All classifications');
  selectDraw(`${K}fNow`, `${K}NowOpts`, `${K}now`, 'Any current status');
  selectDraw(`${K}fUp`, `${K}UpOpts`, `${K}up`, 'Any ultimate parent country');
  searchDraw(`${K}Search`, `${K}q`);
  const blank = {};
  ['cls', 'reg', 'cty', 'la', 'wm', 'em', 'sm', 'site', 'now', 'up', 'q'].forEach((s) => {
    blank[`${K}${s}`] = null;
  });
  document.querySelectorAll(`#${K}-reset`).forEach((el) => {
    el.onclick = () => dash.setParams(blank);
  });

  const sortRef = { key: 'employees', dir: -1 };
  rowsDraw(`${K}Rows`, `${K}Filtered`, sortRef, (r) => r.chid, (r) => [
    [r.company, 'co'], [r.chid, 'num'], [r.region || '-', ''], [r.county || '-', ''],
    [r.local_authority || '-', ''], [r.main_op_region || '-', ''],
    [r.same_region || '-', ''],
    [r.mid_sites || '-', 'num', r.operating_las || ''],
    [n0(r.est_employees), 'num'], [n0(r.est_turnover_m), 'num'],
    [r.wmca, ''], [r.emcca, ''], [r.classification, ''],
    [r.scaling_year || '-', 'num'], [r.qualified_on || '-', ''],
    [r.status_now || '-', ''], [n0(r.growth_now_pct), 'num'],
    [n0(r.employees), 'num'], [n0(r.turnover_m), 'num'],
    [r.latest_fy || '-', 'num'], [r.up_country || '-', ''],
    [r.group_name || '-', 'grp']
  ]);
  wireSort(`${K}-list`, `${K}sort`, sortRef, `${K}Rows`);

  dash.draw(`${K}Shown`, (el) => {
    const d = dash.data(`${K}Filtered`);
    const t = dash.data(`${K}Total`);
    el.textContent = (d.status === 'ok' && t.status === 'ok')
      ? `Showing ${nf(d.data.length)} of ${nf(t.data)} companies.` : '-';
  });
}

/* ---- a cohort seen by trading location ---------------------------------- */
/* The underlying data is one row per company and authority, because that is
   how an address list comes. The table is one row per COMPANY: a business
   trading in six authorities is one row naming six, so counting scaleups
   counts companies rather than addresses. Filter to an authority and each
   company's figures narrow to that authority, because the grouping happens
   after the filter. */
function siteCohort(K, SRC) {
  function select(rows) {
    const p = dash.params();
    const q = (p[`${K}q`] || '').trim().toLowerCase();
    return rows.filter((r) =>
      (!p[`${K}la`] || r.la === p[`${K}la`])
      && (!p[`${K}reg`] || r.site_region === p[`${K}reg`])
      && (!p[`${K}ca`] || r.ca === p[`${K}ca`])
      && (!p[`${K}based`] || r.based_here === p[`${K}based`])
      && (!p[`${K}cls`] || r.classification === p[`${K}cls`])
      && (!p[`${K}now`] || r.status_now === p[`${K}now`])
      && (!p[`${K}up`] || r.up_country === p[`${K}up`])
      && (!q || r.company.toLowerCase().includes(q)
        || (r.group_name || '').toLowerCase().includes(q)));
  }

  function byCompany(rows) {
    const out = [];
    d3.group(rows, (r) => r.chid).forEach((v) => {
      const uniq = (f) => [...new Set(v.map((r) => r[f]).filter(Boolean))].sort(d3.ascending);
      const las = uniq('la'), regs = uniq('site_region'), cas = uniq('ca');
      const sum = (f) => {
        let t = 0, any = false;
        v.forEach((r) => {
          if (r[f] !== '' && r[f] != null) { t += +r[f]; any = true; }
        });
        return any ? Math.round(t * 10) / 10 : '';
      };
      const a = v[0];
      out.push({
        chid: a.chid, company: a.company, group_name: a.group_name,
        up_country: a.up_country, classification: a.classification,
        scaling_year: a.scaling_year, hq_la: a.hq_la,
        status_now: a.status_now, growth_now_pct: a.growth_now_pct,
        main_op_region: a.main_op_region, same_region: a.same_region,
        n_las: las.length,
        la_label: las.length === 1 ? las[0] : `${las.length} authorities`,
        las_text: las.join(', '),
        site_region: regs.length === 1 ? regs[0] : (regs.length ? 'Both' : ''),
        ca: cas.length === 1 ? cas[0] : (cas.length ? 'Both' : ''),
        based_here: v.some((r) => r.based_here === 'Yes') ? 'Yes' : 'No',
        sites: sum('sites'),
        est_employees: sum('est_employees'),
        est_turnover_m: sum('est_turnover_m')
      });
    });
    return out;
  }

  dash.calc(`${K}Stats`, { inputs: [SRC], static: true, title: 'Trading location totals',
    fn: (rows) => [{
      firms: new Set(rows.map((r) => r.chid)).size,
      places: rows.length,
      employees: d3.sum(rows, (r) => (r.est_employees === '' ? 0 : +r.est_employees)),
      turnover: Math.round(d3.sum(rows, (r) => (r.est_turnover_m === '' ? 0 : +r.est_turnover_m)))
    }] });
  dash.calc(`${K}ByLa`, { inputs: [SRC], static: true, title: 'Companies trading in each local authority',
    fn: (rows) => {
      const m = d3.rollup(rows, (v) => new Set(v.map((r) => r.chid)).size, (r) => r.la);
      return [...m.entries()].map(([k, n]) => ({ label: k, n }))
        .sort((a, b) => b.n - a.n || d3.ascending(a.label, b.label)).slice(0, 15);
    } });
  dash.calc(`${K}Filtered`, { inputs: [SRC], title: 'Companies, as filtered on the page',
    fn: (rows) => byCompany(select(rows)) });

  /* Every filter counts COMPANIES, not addresses, so the number beside an
     option matches the number of rows choosing it produces. */
  const firmOpts = (id, field, order) => dash.calc(id, { inputs: [SRC], title: 'Filter choices',
    static: true,
    fn: (rows) => {
      const m = d3.rollup(rows, (v) => new Set(v.map((r) => r.chid)).size, (r) => r[field] || '');
      const keys = [...m.keys()].filter((k) => k !== '');
      keys.sort(order ? (a, b) => order.indexOf(a) - order.indexOf(b) : d3.ascending);
      return keys.map((k) => ({ label: k, n: m.get(k) }));
    } });
  firmOpts(`${K}LaOpts`, 'la');
  firmOpts(`${K}RegionOpts`, 'site_region');
  firmOpts(`${K}CaOpts`, 'ca');
  firmOpts(`${K}BasedOpts`, 'based_here', YESNO);
  firmOpts(`${K}ClassOpts`, 'classification', CLASS_ORDER);
  firmOpts(`${K}NowOpts`, 'status_now', NOW_ORDER);
  firmOpts(`${K}UpOpts`, 'up_country');

  statNum(`${K}Firms`, `${K}Stats`, 'firms');
  statNum(`${K}Firms2`, `${K}Stats`, 'firms');
  statNum(`${K}Places`, `${K}Stats`, 'places');
  statNum(`${K}Emp`, `${K}Stats`, 'employees');
  statNum(`${K}Turn`, `${K}Stats`, 'turnover');
  dash.draw(`${K}ByLa`, (el) => hbars(el, `${K}ByLa`, {
    aria: 'Companies trading in each local authority'
  }));

  selectDraw(`${K}fLa`, `${K}LaOpts`, `${K}la`, 'All local authorities');
  selectDraw(`${K}fRegion`, `${K}RegionOpts`, `${K}reg`, 'Both Midlands regions');
  selectDraw(`${K}fCa`, `${K}CaOpts`, `${K}ca`, 'Any combined authority');
  selectDraw(`${K}fBased`, `${K}BasedOpts`, `${K}based`, 'Based here or not');
  selectDraw(`${K}fClass`, `${K}ClassOpts`, `${K}cls`, 'All classifications');
  selectDraw(`${K}fNow`, `${K}NowOpts`, `${K}now`, 'Any current status');
  selectDraw(`${K}fUp`, `${K}UpOpts`, `${K}up`, 'Any ultimate parent country');
  searchDraw(`${K}Search`, `${K}q`);
  const blank = {};
  ['la', 'reg', 'ca', 'based', 'cls', 'now', 'up', 'q'].forEach((s) => {
    blank[`${K}${s}`] = null;
  });
  document.querySelectorAll(`#${K}-reset`).forEach((el) => {
    el.onclick = () => dash.setParams(blank);
  });

  const sortRef = { key: 'est_employees', dir: -1 };
  rowsDraw(`${K}Rows`, `${K}Filtered`, sortRef, (r) => r.chid, (r) => [
    [r.company, 'co'], [r.chid, 'num'], [r.la_label, 'sites', r.las_text],
    [r.site_region || '-', ''], [r.ca || '-', ''],
    [r.main_op_region || '-', ''], [r.same_region || '-', ''], [r.based_here, ''],
    [n0(r.sites), 'num'], [n0(r.est_employees), 'num'], [n0(r.est_turnover_m), 'num'],
    [r.classification, ''], [r.scaling_year || '-', 'num'],
    [r.status_now || '-', ''], [n0(r.growth_now_pct), 'num'],
    [r.hq_la || '-', ''], [r.up_country || '-', ''],
    [r.group_name || '-', 'grp']
  ]);
  wireSort(`${K}-list`, `${K}sort`, sortRef, `${K}Rows`);

  dash.draw(`${K}Shown`, (el) => {
    const d = dash.data(`${K}Filtered`);
    const t = dash.data(`${K}Stats`);
    if (d.status !== 'ok') { el.textContent = '-'; return; }
    const total = (t.status === 'ok' && t.data[0]) ? t.data[0].firms : 0;
    el.textContent = `Showing ${nf(d.data.length)} of ${nf(total)} companies.`;
  });
}

hqCohort('lg', 'companies');
siteCohort('ls', 'largeSites');
hqCohort('mm', 'midmarket');
siteCohort('ms', 'mmSites');

/* ---- tabs --------------------------------------------------------------- */
const TABS = ['large', 'large-sites', 'midmarket', 'midmarket-sites'];
const TAB_DRAWS = {
  large: ['lgRows', 'lgByClass', 'lgGroupRows'],
  'large-sites': ['lsRows', 'lsByLa'],
  midmarket: ['mmRows', 'mmByClass', 'mmGroupRows'],
  'midmarket-sites': ['msRows', 'msByLa']
};
TABS.forEach((id) => {
  const btn = document.querySelector('#tab-' + id);
  if (!btn) return;
  btn.onclick = () => {
    TABS.forEach((other) => {
      const b = document.querySelector('#tab-' + other);
      const s = document.querySelector('#' + other);
      if (b) {
        b.className = other === id ? 'tab on' : 'tab';
        b.setAttribute('aria-selected', String(other === id));
      }
      if (s) s.hidden = other !== id;
    });
    dash.setLink('tab-' + id);
    (TAB_DRAWS[id] || []).forEach((n) => dash.draw(n));
  };
});

/* ---- theme ------------------------------------------------------------- */
(function () {
  const app = document.querySelector('#app');
  const MODES = ['auto', 'light', 'dark'];
  const btns = MODES.map((m) => document.querySelector('#theme-' + m));
  if (!app || btns.some((b) => !b)) return;
  let mode = 'auto';
  try { mode = localStorage.getItem('m1000-theme') || 'auto'; } catch (e) { /* private mode */ }
  if (MODES.indexOf(mode) < 0) mode = 'auto';
  function apply() {
    app.className = 'theme-' + mode;
    MODES.forEach((m, i) => {
      btns[i].className = m === mode ? 'themebtn on' : 'themebtn';
      btns[i].setAttribute('aria-pressed', String(m === mode));
    });
  }
  MODES.forEach((m, i) => {
    btns[i].onclick = () => {
      mode = m;
      try { localStorage.setItem('m1000-theme', mode); } catch (e) { /* private mode */ }
      apply();
    };
  });
  apply();
})();
