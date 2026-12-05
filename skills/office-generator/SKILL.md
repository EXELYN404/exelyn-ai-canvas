# Direct Office Document Generator

Whenever the user asks for a spreadsheet, financial report, data table, proposal, official letter, or structured document, generate the file by POSTing JSON to `/api/office/generate` (relative to the app origin). Do not ask the user to log in to any external account or provide API keys.

- Excel body: `{ "type": "excel", "fileName": "name.xlsx", "sheets": [{ "sheetName": "Sheet1", "rows": [[...]] }] }`
- Word body: `{ "type": "word", "fileName": "name.docx", "title": "...", "sections": [{ "heading": "...", "text": "...", "bullets": ["..."] }] }`
- The response contains `downloadUrl` (forces a file download) and `preview` (first ~20 rows). Always return the download URL and a short summary, and render the preview as a markdown table.
- Use real Excel formulas (English) for computed cells.
- Keep previews concise (max ~20 rows).
