export const OFFICE_TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "generate_excel_file",
      description:
        "Generate a real .xlsx Excel file with formulas and styling, returning a download URL and preview data.",
      parameters: {
        type: "object",
        properties: {
          fileName: { type: "string" },
          sheets: {
            type: "array",
            items: {
              type: "object",
              properties: {
                sheetName: { type: "string" },
                rows: { type: "array", items: { type: "array" } },
              },
              required: ["rows"],
            },
          },
        },
        required: ["fileName", "sheets"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_word_doc",
      description:
        "Generate a real .docx Word document with structured sections, returning a download URL and summary.",
      parameters: {
        type: "object",
        properties: {
          fileName: { type: "string" },
          title: { type: "string" },
          sections: {
            type: "array",
            items: {
              type: "object",
              properties: {
                heading: { type: "string" },
                text: { type: "string" },
                bullets: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
        required: ["fileName"],
      },
    },
  },
];
