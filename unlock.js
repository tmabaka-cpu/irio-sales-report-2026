/* Unlocks the reports. Data is decrypted in the browser; the password never leaves this device.
   Routing: no hash = year chooser, #2026 = that year's report. */
(function () {
  'use strict';
  const YEARS = window.REPORT_YEARS || [], KEY = 'irio-report-pw';
  const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function load(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('load')); document.head.appendChild(s);
    });
  }
  async function decrypt(E, pw) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(E.salt), iterations: E.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(E.iv) }, key, b(E.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  async function openYear(y, pw) {
    await load(`data/${y}.enc.js`);
    return decrypt(window.SALES_ENC[y], pw);
  }
  function summary(D) {
    const m = new Array(12).fill(0); const items = new Set();
    for (const f of D.facts) { items.add(f[0]); for (let i = 3; i < f.length; i += 3) m[f[i]] += f[i + 1]; }
    return { total: m.reduce((a, c) => a + c, 0), months: m, items: items.size };
  }
  function spark(v) {
    const hi = Math.max(1, ...v), w = 212, h = 36;
    const pts = v.map((n, i) => `${(i / 11 * (w - 4) + 2).toFixed(1)},${(h - 2 - Math.max(0, n) / hi * (h - 4)).toFixed(1)}`).join(' ');
    return `<svg width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  const money = (n) => 'P' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);

  function showLanding(data) {
    $('years').innerHTML = YEARS.map((y) => {
      const D = data[y.year];
      if (!D || !D.facts.length) {
        return `<div class="year year--soon"><div class="year__y">${y.year}</div><div class="year__v">No sales yet</div>` +
          `<div class="year__s">${esc(y.note || 'This report opens once the year has sales in Zoho Books.')}</div></div>`;
      }
      const s = summary(D);
      return `<a class="year" href="#${y.year}"><div class="year__y">${y.year}</div><div class="year__v">${money(s.total)}</div>` +
        `<div class="year__s">Sales excl. VAT, ${s.items.toLocaleString()} items<br>As at ${esc(D.asAt)}</div>${spark(s.months)}` +
        `<div class="year__go">Open ${y.year} report →</div></a>`;
    }).join('');
    document.body.className = 'landing';
    document.title = 'Irio Solutions · Sales Reports';
  }
  function showReport(year, data) {
    $('yearnav').innerHTML = '<a href="#">All years</a>' + YEARS.filter((y) => data[y.year] && data[y.year].facts.length)
      .map((y) => `<a href="#${y.year}"${y.year === year ? ' aria-current="page"' : ''}>${y.year}</a>`).join('');
    document.body.className = 'report';
    window.startReport(data[year]);
  }

  async function attempt(pw, quiet) {
    const err = $('lockerr'), btn = document.querySelector('#lockform button');
    btn.disabled = true; err.textContent = quiet ? '' : 'Opening…';
    const data = {};
    try {
      for (const y of YEARS) if (y.data) data[y.year] = await openYear(y.year, pw);
    } catch (e) {
      try { sessionStorage.removeItem(KEY); } catch (e2) { /* ignore */ }
      err.textContent = e.message === 'load' ? 'The report data could not be loaded. Check your connection and try again.'
        : quiet ? '' : 'That password is not right. Please try again.';
      btn.disabled = false; return;
    }
    try { sessionStorage.setItem(KEY, pw); } catch (e) { /* private mode */ }
    const year = +location.hash.slice(1);
    if (data[year] && data[year].facts.length) showReport(year, data); else showLanding(data);
    // The report binds its controls once, so changing year reloads the page (the password is kept for this tab).
    addEventListener('hashchange', () => location.reload());
  }
  $('lockform').addEventListener('submit', (ev) => { ev.preventDefault(); attempt($('pw').value, false); });
  let saved = null;
  try { saved = sessionStorage.getItem(KEY); } catch (e) { /* ignore */ }
  if (saved) attempt(saved, true);
})();
