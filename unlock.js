/* Decrypts the sales data in the browser. The password never leaves this device. */
(function () {
  'use strict';
  const E = window.SALES_ENC, b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function open(pw) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(E.salt), iterations: E.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(E.iv) }, key, b(E.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  async function attempt(pw, quiet) {
    const err = document.getElementById('lockerr'), btn = document.querySelector('#lockform button');
    btn.disabled = true; err.textContent = quiet ? '' : 'Opening…';
    try {
      const data = await open(pw);
      try { sessionStorage.setItem('irio-report-pw', pw); } catch (e) { /* private mode */ }
      document.body.classList.remove('locked');
      window.startReport(data);
    } catch (e) {
      try { sessionStorage.removeItem('irio-report-pw'); } catch (e2) { /* ignore */ }
      err.textContent = quiet ? '' : 'That password is not right. Please try again.';
      btn.disabled = false;
    }
  }
  document.getElementById('lockform').addEventListener('submit', (ev) => {
    ev.preventDefault(); attempt(document.getElementById('pw').value, false);
  });
  let saved = null;
  try { saved = sessionStorage.getItem('irio-report-pw'); } catch (e) { /* ignore */ }
  if (saved) attempt(saved, true);
})();
