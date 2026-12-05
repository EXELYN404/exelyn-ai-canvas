import {
  createCalendarEvent,
  createExcelFile,
  createWordDoc,
  searchDriveFiles,
  sendOutlookEmail,
  updateExcelRange,
} from "lib/m365/graph-client";

interface ExecuteBody {
  userId: string;
  action: string;
  params?: Record<string, unknown>;
}

export async function POST(request: Request): Promise<Response> {
  let body: ExecuteBody;
  try {
    body = (await request.json()) as ExecuteBody;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const { userId, action, params = {} } = body ?? {};
  if (!userId || !action) {
    return new Response(JSON.stringify({ error: "userId and action required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    let result: unknown;
    switch (action) {
      case "m365_create_excel":
        result = await createExcelFile(
          userId,
          String(params.fileName ?? "workbook.xlsx"),
          String(params.sheetName ?? "Sheet1"),
          (params.rows as unknown[][]) ?? [],
        );
        break;
      case "m365_update_excel_range":
        await updateExcelRange(
          userId,
          String(params.itemId),
          String(params.sheetName ?? "Sheet1"),
          String(params.range),
          (params.values as unknown[][]) ?? [],
        );
        result = { ok: true };
        break;
      case "m365_create_word_doc":
        result = await createWordDoc(
          userId,
          String(params.fileName ?? "document.docx"),
          String(params.title ?? ""),
          (params.sections as { heading?: string; text?: string }[]) ?? [],
        );
        break;
      case "m365_search_files":
        result = await searchDriveFiles(userId, String(params.query ?? ""));
        break;
      case "m365_send_email":
        await sendOutlookEmail(
          userId,
          String(params.to),
          String(params.subject ?? ""),
          String(params.body ?? ""),
        );
        result = { ok: true };
        break;
      case "m365_create_event":
        await createCalendarEvent(
          userId,
          String(params.subject ?? ""),
          String(params.startTime),
          String(params.endTime),
        );
        result = { ok: true };
        break;
      default:
        return new Response(JSON.stringify({ error: `Unknown action ${action}` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
    }
    return new Response(JSON.stringify(result ?? { ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error)?.message ?? String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
}
