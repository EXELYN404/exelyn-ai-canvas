export const M365_TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "m365_create_excel",
      description:
        "Create an Excel workbook in the user's OneDrive EXELYN_Workspace folder.",
      parameters: {
        type: "object",
        properties: {
          fileName: { type: "string" },
          sheetName: { type: "string" },
          rows: { type: "array", items: { type: "array" } },
        },
        required: ["fileName", "rows"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "m365_update_excel_range",
      description: "Update a range of cells in an existing Excel workbook.",
      parameters: {
        type: "object",
        properties: {
          itemId: { type: "string" },
          sheetName: { type: "string" },
          range: { type: "string" },
          values: { type: "array", items: { type: "array" } },
        },
        required: ["itemId", "range", "values"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "m365_create_word_doc",
      description:
        "Create a structured Word document in the user's OneDrive EXELYN_Workspace folder.",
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
              },
            },
          },
        },
        required: ["fileName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "m365_search_files",
      description: "Search files in the user's OneDrive.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "m365_send_email",
      description: "Send an email via Outlook.",
      parameters: {
        type: "object",
        properties: {
          to: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
        },
        required: ["to", "subject"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "m365_create_event",
      description: "Create a calendar event.",
      parameters: {
        type: "object",
        properties: {
          subject: { type: "string" },
          startTime: { type: "string" },
          endTime: { type: "string" },
        },
        required: ["subject", "startTime", "endTime"],
      },
    },
  },
];
