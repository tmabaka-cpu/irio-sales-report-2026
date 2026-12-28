/* Irio Solutions 2026 sales report. Data: window.SALES_DATA (see README). */
window.startReport = function (D) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const MONTHS = D.months, QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
  const SLOTS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'];
  const PAGE = 50, MAXSEL = 8;

  // Expand the compact fact rows: [item, loc, person, month, amount, qty, month, amount, qty, ...]
  const FACTS = D.facts.map((f) => {
    const a = new Float64Array(12), q = new Float64Array(12);
    for (let i = 3; i < f.length; i += 3) { a[f[i]] = f[i + 1]; q[f[i]] = f[i + 2]; }
    const sub = D.items[f[0]][1];
    return { item: f[0], loc: f[1], person: f[2], sub, parent: D.subs[sub].p, a, q };
  });

  const DIMS = {
    item: { label: 'Item', plural: 'items', name: (k) => D.items[k][0], note: (k) => D.subs[D.items[k][1]].n },
    parent: { label: 'Parent category', plural: 'parent categories', name: (k) => D.parents[k] },
    sub: { label: 'Sub category', plural: 'sub categories', name: (k) => D.subs[k].n, note: (k) => D.parents[D.subs[k].p] },
    loc: { label: 'Location', plural: 'locations', name: (k) => D.locations[k] },
    person: { label: 'Sales person', plural: 'sales people', name: (k) => D.people[k] },
  };

  const S = {
    loc: -1, person: -1, parent: -1, sub: -1, period: 'month', measure: 'a',
    tab: 'item', by2: '', q: '', sort: 'total', dir: -1, page: 0,
    sel: {}, expanded: new Set(),
  };

  /* ---------- formatting ---------- */
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nfq = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const isAmt = () => S.measure === 'a';
  const cell = (v) => (v === 0 ? '–' : isAmt() ? nf0.format(v) : nfq.format(v));
  const full = (v) => (isAmt() ? 'P' + nf2.format(v) : nfq.format(v) + ' units');
  function compact(v, money) {
    const n = Math.abs(v), p = money ? 'P' : '';
    let s;
    if (n >= 1e6) s = (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    else if (n >= 1e4) s = (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    else s = nf0.format(n);
    return (v < 0 ? '-' : '') + p + s;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  /* ---------- data ---------- */
  function filtered() {
    return FACTS.filter((f) => (S.loc < 0 || f.loc === S.loc) && (S.person < 0 || f.person === S.person) &&
      (S.parent < 0 || f.parent === S.parent) && (S.sub < 0 || f.sub === S.sub));
  }
  function periods(arr) {
    if (S.period === 'month') return Array.from(arr);
    const o = [0, 0, 0, 0];
    for (let m = 0; m < 12; m++) o[(m / 3) | 0] += arr[m];
    return o;
  }
  const labels = () => (S.period === 'month' ? MONTHS : QUARTERS);
  function group(facts, dim) {
    const map = new Map();
    for (const f of facts) {
      let g = map.get(f[dim]);
      if (!g) { g = new Float64Array(12); map.set(f[dim], g); }
      const src = f[S.measure];
      for (let m = 0; m < 12; m++) g[m] += src[m];
    }
    const rows = [];
    for (const [key, arr] of map) {
      const v = periods(arr), total = v.reduce((x, y) => x + y, 0);
      rows.push({ key, name: DIMS[dim].name(key), v, total });
    }
    return rows;
  }
  function sortRows(rows) {
    const c = S.sort, d = S.dir;
    rows.sort((x, y) => {
      if (c === 'name') return d * x.name.localeCompare(y.name);
      const a = c === 'total' ? x.total : x.v[c], b = c === 'total' ? y.total : y.v[c];
      return d * (a - b) || x.name.localeCompare(y.name);
    });
    return rows;
  }

  /* ---------- line chart ---------- */
  function niceTicks(lo, hi, n) {
    if (lo === hi) { hi = lo + 1; }
    const span = hi - lo, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const t = [];
    for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) t.push(+v.toFixed(6));
    return t;
  }
  function lineChart(el, labs, series, h) {
    if (!series.length) { el.innerHTML = '<div class="empty">No sales match these filters.</div>'; return; }
    const W = Math.max(el.clientWidth - 24, 320), H = h, m = { l: 58, r: 18, t: 14, b: 30 };
    let lo = 0, hi = 0;
    series.forEach((s) => s.values.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; }));
    if (lo > -0.05 * hi) lo = 0;
    const ticks = niceTicks(lo, hi, 5); lo = ticks[0]; hi = ticks[ticks.length - 1];
    const x = (i) => m.l + (labs.length === 1 ? 0.5 : i / (labs.length - 1)) * (W - m.l - m.r);
    const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
    const money = isAmt();
    let g = '';
    ticks.forEach((t) => {
      g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line2)" ${t === 0 ? 'stroke="var(--line)"' : ''}/>` +
        `<text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${compact(t, money)}</text>`;
    });
    labs.forEach((l, i) => { g += `<text x="${x(i)}" y="${H - 9}" text-anchor="middle">${l}</text>`; });
    series.forEach((s) => {
      const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      g += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      s.values.forEach((v, i) => { g += `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`; });
    });
    g += `<line class="cross" y1="${m.t}" y2="${H - m.b}" stroke="var(--text2)" stroke-dasharray="3 3" visibility="hidden"/>`;
    g += `<rect class="hit" x="${m.l - 10}" y="${m.t}" width="${W - m.l - m.r + 20}" height="${H - m.t - m.b}" fill="transparent"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Line chart of ${money ? 'sales value' : 'quantity'} by ${S.period}">${g}</svg>`;
    const svg = el.firstChild, cross = svg.querySelector('.cross'), tip = $('#tip');
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width);
      let i = Math.round(((px - m.l) / (W - m.l - m.r)) * (labs.length - 1));
      i = Math.max(0, Math.min(labs.length - 1, i));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      const rows = series.map((s) => ({ s, v: s.values[i] })).sort((a, b) => b.v - a.v);
      tip.innerHTML = `<b>${labs[i]} ${D.year}</b>` + rows.map((o) =>
        `<div><span><i class="sw" style="background:${o.s.color}"></i>${esc(o.s.name)}</span><span>${full(o.v)}</span></div>`).join('');
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + 14; if (left + tw > innerWidth - 8) left = ev.clientX - tw - 14;
      tip.style.left = Math.max(8, left) + 'px';
      tip.style.top = Math.max(8, Math.min(innerHeight - th - 8, ev.clientY - th / 2)) + 'px';
    };
    const hit = svg.querySelector('.hit');
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  }
  function spark(v) {
    const lo = Math.min(0, ...v), hi = Math.max(0, ...v), w = 64, h = 18;
    if (hi === lo) return '';
    const pts = v.map((n, i) => `${(i / (v.length - 1) * (w - 2) + 1).toFixed(1)},${(h - 1 - (n - lo) / (hi - lo) * (h - 2)).toFixed(1)}`).join(' ');
    return `<svg width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--spark)" stroke-width="1.5"/></svg>`;
  }

  /* ---------- sections ---------- */
  function renderKpis(facts) {
    const tot = new Float64Array(12); let amt = 0, qty = 0;
    for (const f of facts) for (let m = 0; m < 12; m++) { tot[m] += f.a[m]; amt += f.a[m]; qty += f.q[m]; }
    const best = tot.indexOf(Math.max(...tot));
    const save = S.measure; S.measure = 'a';
    const top = (dim) => group(facts, dim).sort((x, y) => y.total - x.total)[0];
    const tp = top('parent'), tl = top('loc');
    const ts = group(facts, 'person').filter((r) => r.name !== 'No sales person').sort((x, y) => y.total - x.total)[0];
    const nItems = new Set(facts.map((f) => f.item)).size;
    S.measure = save;
    const share = (r) => (r && amt ? Math.round((r.total / amt) * 100) + '% of sales' : '');
    const tile = (l, v, s, sm) => `<div class="kpi"><div class="kpi__l">${l}</div><div class="kpi__v${sm ? ' sm' : ''}" title="${esc(v)}">${esc(v)}</div><div class="kpi__s">${esc(s || '')}</div></div>`;
    $('#kpis').innerHTML =
      tile('Total sales (excl. VAT)', compact(amt, true), 'P' + nf2.format(amt)) +
      tile('Units sold', compact(qty, false), nItems + ' different items') +
      tile('Best month', facts.length ? MONTHS[best] : '–', facts.length ? compact(tot[best], true) : '') +
      tile('Top parent category', tp ? tp.name : '–', share(tp), true) +
      tile('Top location', tl ? tl.name : '–', share(tl), true) +
      tile('Top sales person', ts ? ts.name : '–', share(ts), true);
  }
  function renderTrend(facts) {
    const tot = new Float64Array(12);
    for (const f of facts) for (let m = 0; m < 12; m++) tot[m] += f[S.measure][m];
    const what = isAmt() ? 'Sales' : 'Quantity sold';
    $('#trend-title').textContent = `${what} by ${S.period}`;
    $('#trend-hint').textContent = filterText() + (isAmt() ? ' Pula, excluding VAT.' : ' Units.');
    lineChart($('#trend'), labels(), facts.length ? [{ name: 'Total', color: cssVar('--s1'), values: periods(tot) }] : [], 260);
  }
  function filterText() {
    const p = [];
    if (S.loc >= 0) p.push(D.locations[S.loc]);
    if (S.person >= 0) p.push(D.people[S.person]);
    if (S.sub >= 0) p.push(D.subs[S.sub].n); else if (S.parent >= 0) p.push(D.parents[S.parent]);
    return p.length ? 'Filtered to ' + p.join(', ') + '.' : 'All locations, sales people and categories.';
  }

  let lastRows = [];
  function renderBreakdown(facts) {
    const dim = S.tab, info = DIMS[dim], labs = labels();
    let rows = group(facts, dim);
    const grand = rows.reduce((s, r) => s + r.total, 0);
    const colTot = labs.map((_, i) => rows.reduce((s, r) => s + r.v[i], 0));
    const allCount = rows.length;
    if (S.q) { const q = S.q.toLowerCase(); rows = rows.filter((r) => r.name.toLowerCase().includes(q)); }
    sortRows(rows); lastRows = rows;

    // which rows are plotted: the user's ticks, else the five largest
    const sel = S.sel[dim] || (S.sel[dim] = new Map());
    const byKey = new Map(rows.map((r) => [r.key, r]));
    let plotted = [...sel.keys()].filter((k) => byKey.has(k));
    const auto = sel.size === 0;
    if (auto) plotted = [...rows].sort((a, b) => b.total - a.total).slice(0, 5).map((r) => r.key);
    const slot = (k, i) => (auto ? i : sel.get(k));
    const series = plotted.map((k, i) => ({ name: byKey.get(k).name, color: cssVar(SLOTS[slot(k, i)]), values: byKey.get(k).v, key: k }));
    const colorOf = new Map(series.map((s) => [s.key, s.color]));

    $('#bd-title').textContent = `${isAmt() ? 'Sales' : 'Quantity'} by ${info.label.toLowerCase()}, per ${S.period}`;
    $('#bd-hint').textContent = `${allCount.toLocaleString()} ${info.plural} with sales. ` +
      (auto ? 'The graph shows the five largest. Tick rows to choose your own (up to 8).' : 'The graph shows the rows you ticked.');
    $('#legend').innerHTML = series.map((s) => `<span title="${esc(s.name)}"><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
    lineChart($('#compare'), labs, series, 300);

    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    if (S.page >= pages) S.page = 0;
    const view = rows.slice(S.page * PAGE, S.page * PAGE + PAGE);
    const arrow = (c) => (S.sort === c ? (S.dir < 0 ? ' ▼' : ' ▲') : '');
    const th = (c, t, cls) => `<th data-sort="${c}" class="${cls || ''}${S.sort === c ? ' sorted' : ''}">${t}${arrow(c)}</th>`;
    let h = `<thead><tr><th title="Show on the graph"></th>${th('name', info.label, 'name')}<th>Trend</th>` +
      labs.map((l, i) => th(i, l)).join('') + th('total', 'Total') + '<th>Share</th></tr></thead><tbody>';
    const tds = (r) => r.v.map((v) => `<td class="${v < 0 ? 'neg' : ''}">${cell(v)}</td>`).join('') +
      `<td class="tot${r.total < 0 ? ' neg' : ''}">${cell(r.total)}</td><td>${grand ? (r.total / grand * 100).toFixed(1) + '%' : '–'}</td>`;
    for (const r of view) {
      const on = colorOf.has(r.key), open = S.by2 && S.expanded.has(r.key);
      const note = info.note ? `<small>${esc(info.note(r.key))}</small>` : '';
      h += `<tr data-key="${r.key}"><td><input type="checkbox" aria-label="Show ${esc(r.name)} on the graph" ${on ? 'checked' : ''}></td>` +
        `<td class="name" title="${esc(r.name)}">${S.by2 ? `<button class="exp" aria-expanded="${!!open}" aria-label="Expand">${open ? '▼' : '▶'}</button>` : ''}` +
        `${on ? `<i class="sw" style="background:${colorOf.get(r.key)}"></i>` : ''}${esc(r.name)}${note}</td><td>${spark(r.v)}</td>${tds(r)}</tr>`;
      if (open) {
        const kids = sortRows(group(facts.filter((f) => f[dim] === r.key), S.by2));
        const cap = 100;
        for (const k of kids.slice(0, cap)) {
          h += `<tr class="child"><td></td><td class="name" title="${esc(k.name)}">${esc(k.name)}</td><td>${spark(k.v)}</td>` +
            k.v.map((v) => `<td class="${v < 0 ? 'neg' : ''}">${cell(v)}</td>`).join('') +
            `<td class="tot">${cell(k.total)}</td><td>${r.total ? (k.total / r.total * 100).toFixed(1) + '%' : '–'}</td></tr>`;
        }
        if (kids.length > cap) h += `<tr class="child"><td></td><td class="name" colspan="${labs.length + 4}">Showing the first ${cap} of ${kids.length}. Filter the report to ${esc(r.name)} to see them all.</td></tr>`;
      }
    }
    if (!view.length) h += `<tr><td colspan="${labs.length + 5}" class="empty">Nothing matches.</td></tr>`;
    h += `</tbody><tfoot><tr class="total"><td></td><td class="name">Total, all ${info.plural}</td><td>${spark(colTot)}</td>` +
      colTot.map((v) => `<td>${cell(v)}</td>`).join('') + `<td>${cell(grand)}</td><td>100%</td></tr></tfoot>`;
    $('#tbl').innerHTML = h;
    $('#pager').innerHTML = `<span>${rows.length ? `Rows ${S.page * PAGE + 1} to ${Math.min(rows.length, (S.page + 1) * PAGE)} of ${rows.length.toLocaleString()}` : ''}` +
      `${isAmt() ? '. Amounts in Pula, excluding VAT.' : '. Quantities in each item’s own unit.'}</span>` +
      (pages > 1 ? `<span>Page ${S.page + 1} of ${pages}<button class="btn" data-pg="-1" ${S.page ? '' : 'disabled'}>Previous</button><button class="btn" data-pg="1" ${S.page < pages - 1 ? '' : 'disabled'}>Next</button></span>` : '') +
      (!auto ? '<button class="link" id="clearsel">Clear ticks</button>' : '');
  }

  function render() {
    const facts = filtered();
    renderKpis(facts); renderTrend(facts); renderBreakdown(facts);
  }
  function renderBd() { renderBreakdown(filtered()); }

  /* ---------- controls ---------- */
  function fill(sel, names, all, keep) {
    sel.innerHTML = `<option value="-1">${all}</option>` + names.map(([i, n]) => `<option value="${i}">${esc(n)}</option>`).join('');
    sel.value = String(keep);
  }
  function fillSubs() {
    const list = D.subs.map((s, i) => [i, s.n, s.p]).filter((s) => S.parent < 0 || s[2] === S.parent)
      .map((s) => [s[0], S.parent < 0 ? `${s[1]} (${D.parents[s[2]]})` : s[1]]);
    if (S.sub >= 0 && S.parent >= 0 && D.subs[S.sub].p !== S.parent) S.sub = -1;
    fill($('#f-sub'), list, 'All sub categories', S.sub);
  }
  function fillBy2() {
    const opts = Object.keys(DIMS).filter((d) => d !== S.tab);
    if (S.by2 === S.tab) S.by2 = '';
    $('#by2').innerHTML = '<option value="">Nothing</option>' + opts.map((d) => `<option value="${d}">${DIMS[d].label}</option>`).join('');
    $('#by2').value = S.by2;
  }
  function setTab(t) {
    S.tab = t; S.page = 0; S.q = ''; $('#q').value = ''; S.expanded.clear();
    if (typeof S.sort === 'number' && S.sort >= labels().length) S.sort = 'total';
    document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
    fillBy2(); renderBd();
  }

  function init() {
    const idx = (a) => a.map((n, i) => [i, n]);
    fill($('#f-loc'), idx(D.locations), 'All locations', -1);
    fill($('#f-person'), idx(D.people), 'All sales people', -1);
    fill($('#f-parent'), idx(D.parents), 'All parent categories', -1);
    fillSubs();
    document.title = `Irio Solutions · ${D.year} Sales Report`;
    $('#report-title').textContent = `${D.year} Sales Report`;
    $('#subline').textContent = 'Sales by item, category, location and sales person, by month and by quarter. Use the filters to combine them any way you like.';
    $('#meta').innerHTML = `1 January to 31 December ${D.year}<br>Figures from Zoho Books as at ${D.asAt}`;
    $('#foot').innerHTML = `Source: Zoho Books “Sales by Item” report for Irio Solutions (Pty) Ltd, taken on ${D.asAt}. ` +
      'Sales are invoiced amounts less credit notes, in Pula, excluding VAT. If the year is still running, the latest month is a part month. ' +
      'Location is the branch on the invoice. Items with no category in Zoho (mostly contract and service codes) are left out, so the total is lower than Zoho’s. Invoices with no sales person are shown as “No sales person”.';

    const on = (id, key) => $(id).addEventListener('change', (e) => {
      S[key] = +e.target.value; S.page = 0; S.expanded.clear();
      if (key === 'parent') fillSubs();
      render();
    });
    on('#f-loc', 'loc'); on('#f-person', 'person'); on('#f-parent', 'parent'); on('#f-sub', 'sub');
    $('#reset').addEventListener('click', () => {
      S.loc = S.person = S.parent = S.sub = -1;
      ['#f-loc', '#f-person', '#f-parent'].forEach((s) => { $(s).value = '-1'; }); fillSubs(); render();
    });
    document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.period) { S.period = b.dataset.period; if (typeof S.sort === 'number') S.sort = 'total'; }
      if (b.dataset.measure) S.measure = b.dataset.measure;
      b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      render();
    }));
    $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });
    $('#by2').addEventListener('change', (e) => { S.by2 = e.target.value; S.expanded.clear(); renderBd(); });
    $('#q').addEventListener('input', (e) => { S.q = e.target.value.trim(); S.page = 0; renderBd(); });
    $('#tbl').addEventListener('click', (e) => {
      const th = e.target.closest('th[data-sort]');
      if (th) {
        const c = th.dataset.sort === 'name' || th.dataset.sort === 'total' ? th.dataset.sort : +th.dataset.sort;
        if (S.sort === c) S.dir = -S.dir; else { S.sort = c; S.dir = c === 'name' ? 1 : -1; }
        S.page = 0; return renderBd();
      }
      const tr = e.target.closest('tr[data-key]'); if (!tr) return;
      const key = +tr.dataset.key;
      if (e.target.closest('.exp')) { S.expanded.has(key) ? S.expanded.delete(key) : S.expanded.add(key); return renderBd(); }
      if (e.target.matches('input[type=checkbox]')) {
        const sel = S.sel[S.tab];
        if (sel.size === 0 && !e.target.checked) {
          // unticking one of the automatic five: keep the other four as the user's choice
          [...document.querySelectorAll('#tbl tr[data-key] input:checked')].forEach((c, i) => sel.set(+c.closest('tr').dataset.key, i));
          lastTop5().forEach((k) => { if (k !== key && !sel.has(k)) sel.set(k, freeSlot(sel)); });
          sel.delete(key);
        } else if (e.target.checked) {
          if (sel.size >= MAXSEL) { e.target.checked = false; return; }
          sel.set(key, freeSlot(sel));
        } else sel.delete(key);
        renderBd();
      }
    });
    $('#pager').addEventListener('click', (e) => {
      if (e.target.id === 'clearsel') { S.sel[S.tab].clear(); return renderBd(); }
      const b = e.target.closest('[data-pg]'); if (b) { S.page += +b.dataset.pg; renderBd(); }
    });
    $('#csv').addEventListener('click', downloadCsv);
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(render, 150); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
    setTab('item'); render();
  }
  const freeSlot = (sel) => { const used = new Set(sel.values()); for (let i = 0; i < MAXSEL; i++) if (!used.has(i)) return i; return 0; };
  const lastTop5 = () => [...lastRows].sort((a, b) => b.total - a.total).slice(0, 5).map((r) => r.key);

  function downloadCsv() {
    const labs = labels(), info = DIMS[S.tab], facts = filtered();
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const head = [info.label].concat(S.by2 ? [DIMS[S.by2].label] : [], labs, ['Total']);
    const out = [head.map(q).join(',')];
    for (const r of lastRows) {
      if (!S.by2) { out.push([q(r.name)].concat(r.v.map((v) => v.toFixed(2)), [r.total.toFixed(2)]).join(',')); continue; }
      for (const k of sortRows(group(facts.filter((f) => f[S.tab] === r.key), S.by2)))
        out.push([q(r.name), q(k.name)].concat(k.v.map((v) => v.toFixed(2)), [k.total.toFixed(2)]).join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + out.join('\r\n')], { type: 'text/csv' }));
    a.download = `irio-${D.year}-${isAmt() ? 'sales' : 'quantity'}-by-${S.tab}${S.by2 ? '-and-' + S.by2 : ''}-${S.period}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  init();
};
