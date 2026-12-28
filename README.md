# Irio Solutions sales reports

Interactive year-by-year sales reports: sales by item, parent category, sub category, location and
sales person, by month and by quarter, with line graphs. A landing page lets the reader choose a year.

- `index.html`, `style.css`, `app.js`, `unlock.js`: the page. No libraries, no build step.
- `years.js`: the years shown on the landing page. Set `data: true` once a year has a data file.
- `data/<year>.enc.js`: that year's sales data, encrypted with AES-256-GCM. The page asks for the
  password and decrypts in the browser. All years share one password. Never commit unencrypted data.
- `tools/encrypt.mjs`: makes `data/<year>.enc.js` from a `data.json` export (the year is read from the file).
  `REPORT_PASSWORD='...' node tools/encrypt.mjs path/to/data.json`

Source: Zoho Books "Sales by Item" report. Amounts are in Pula, excluding VAT, net of credit notes.
Items with no category in Zoho are left out.
