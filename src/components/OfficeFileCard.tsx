import React, { useState } from "react";

export interface OfficeFileCardProps {
  fileName: string;
  type: "excel" | "word";
  downloadUrl: string;
  size?: number;
  rowCount?: number;
  preview?: unknown;
}

function formatSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function OfficeFileCard({
  fileName,
  type,
  downloadUrl,
  size,
  rowCount,
  preview,
}: OfficeFileCardProps) {
  const [showPreview, setShowPreview] = useState(false);
  const isExcel = type === "excel";

  const excelSheets =
    isExcel && Array.isArray(preview)
      ? (preview as { sheetName?: string; rows?: unknown[][] }[])
      : [];

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <div className="flex items-center gap-2">
        <span className="text-lg">{isExcel ? "📊" : "📝"}</span>
        <div className="flex-1 min-w-0">
          <p className="truncate font-medium">{fileName}</p>
          <p className="text-xs text-tertiary-light">
            {isExcel ? "Excel (.xlsx)" : "Word (.docx)"}
            {rowCount ? ` · ${rowCount} baris/bagian` : ""}
            {size ? ` · ${formatSize(size)}` : ""}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            try {
              const a = document.createElement("a");
              a.href = downloadUrl;
              a.download = fileName;
              a.rel = "noopener";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            } catch {
              window.open(downloadUrl, "_blank");
            }
          }}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white"
        >
          Download {isExcel ? ".xlsx" : ".docx"}
        </button>
        {isExcel && excelSheets.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="rounded-md border border-border px-3 py-1.5 text-sm"
          >
            {showPreview ? "Sembunyikan Preview" : "Lihat Preview"}
          </button>
        )}
      </div>
      {showPreview && isExcel && (
        <div className="overflow-auto rounded border border-border">
          {excelSheets.map((sheet, i) => (
            <div key={i} className="p-2">
              <p className="mb-1 text-xs font-medium">{sheet.sheetName || "Sheet1"}</p>
              <table className="w-full text-xs">
                <tbody>
                  {(sheet.rows || []).slice(0, 20).map((row, ri) => (
                    <tr key={ri}>
                      {(row || []).map((cell, ci) => (
                        <td key={ci} className="border border-border px-1 py-0.5">
                          {String(cell ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default OfficeFileCard;
