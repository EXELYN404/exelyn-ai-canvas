import React from "react";

export interface OfficeFileCardProps {
  fileName: string;
  type: "excel" | "word";
  downloadUrl: string;
  size?: number;
  rowCount?: number;
  preview?: unknown;
  onOpenPreview?: () => void;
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
  onOpenPreview,
}: OfficeFileCardProps) {
  const isExcel = type === "excel";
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
        <a
          href={downloadUrl}
          download={fileName}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white"
        >
          Download {isExcel ? ".xlsx" : ".docx"}
        </a>
        {onOpenPreview && (
          <button
            type="button"
            onClick={onOpenPreview}
            className="rounded-md border border-border px-3 py-1.5 text-sm"
          >
            Buka Preview di Sandpack
          </button>
        )}
      </div>
    </div>
  );
}

export default OfficeFileCard;
