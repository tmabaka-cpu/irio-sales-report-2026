# Irio Solutions 2026 sales report

Interactive sales report for the 2026 calendar year: sales by item, parent category, sub category,
location and sales person, by month and by quarter, with line graphs.

- `index.html`, `style.css`, `app.js`, `unlock.js`: the page. No libraries, no build step.
- `data.enc.js`: the sales data, encrypted with AES-256-GCM. The page asks for the password and
  decrypts it in the browser. The unencrypted data must never be committed.
- `tools/encrypt.mjs`: makes `data.enc.js` from a `data.json` export.
  `REPORT_PASSWORD='...' node tools/encrypt.mjs path/to/data.json`

Source: Zoho Books "Sales by Item" report. Amounts are in Pula, excluding VAT, net of credit notes.
