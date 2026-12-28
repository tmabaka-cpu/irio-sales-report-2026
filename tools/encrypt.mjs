// Usage: REPORT_PASSWORD='...' node tools/encrypt.mjs path/to/data.json
// Writes data.enc.js (AES-256-GCM, key from PBKDF2-SHA256). Never commit data.json itself.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as c } from 'node:crypto';
const pw = process.env.REPORT_PASSWORD, src = process.argv[2];
if (!pw || !src) { console.error('Set REPORT_PASSWORD and pass the data.json path.'); process.exit(1); }
const iter = 600000, salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const base = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, readFileSync(src)));
const b64 = (u) => Buffer.from(u).toString('base64');
writeFileSync(new URL('../data.enc.js', import.meta.url), `window.SALES_ENC=${JSON.stringify({ iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) })};\n`);
console.log('Wrote data.enc.js');
