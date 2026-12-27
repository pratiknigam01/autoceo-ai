# AutoCEO AI browser edition

[Open Tender Desk](https://autoceo-ai.sunnylotus256.chatgpt.site/tenders)

Run the following in this directory with Node 24.5 or later.

```sh
npm install --ignore-scripts
npm test
npm run dev
```

Open http://127.0.0.1:3000/tenders for procurement or http://127.0.0.1:3000 for sales planning. The development server binds to loopback. The build generates a Worker module in dist/server/index.js and copies Mozilla PDF.js and its Apache license from npm.

## Tender workflow

- Discovery reads the public NTPC search page, recent CPPP ePublishing notices and the SAMARTH links page. Search locally with exact text or TF-IDF relevance ranking. The visible page refreshes every 30 minutes. Check the timestamps. Saved fallback listings and undated notices can be outdated. Coverage is partial. Search GeM and nProcure separately.
- NTPC notices with supported download links can be read directly. Otherwise select a text PDF or paste the full terms. Include amendments. PDF limit is 12 MB and 160 pages. No OCR is performed.
- Screening uses explicit English clause patterns. It can miss qualifications and exceptions, confuse units and misread tables. A threshold comparison never proves eligibility. Check the original and current corrigenda.
- Paperwork creates a working checklist, cover letter and bidder worksheet. Review prescribed formats and supply actual evidence separately. Do not submit generated notes as certificates.
- The form assistant suggests profile values for editable PDF text fields and supports manual copying. Check the saved copy visually. Never submit an altered form where prohibited. No credentials, payments, signatures or submission are handled.
- Local input is held in the page until reload. Downloads may contain confidential details. The server requests public listings and selected NTPC document IDs only.
