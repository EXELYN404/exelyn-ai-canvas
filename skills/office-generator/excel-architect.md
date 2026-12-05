# Excel Architect Standards

- Use `exceljs` to build `.xlsx`.
- Formulas must use English Excel functions: `=SUM()`, `=AVERAGE()`, `=IF()`, `=COUNTA()`.
- Numeric cells must be type `number`, not strings.
- Header row: bold, white text, soft background color, centered.
- Auto-width columns based on content (max 40).
- Support multiple sheets when needed.
- Provide a preview JSON of the first ~20 rows.
