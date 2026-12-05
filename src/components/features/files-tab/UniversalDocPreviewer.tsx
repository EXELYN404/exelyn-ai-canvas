import React, { useEffect, useMemo, useState } from "react";

import { cn } from "#/utils/utils";

export type UniversalDocPreviewerProps = {
  path: string;
  staticUrl?: string;
  data?: ArrayBuffer | Uint8Array | string;
  onDownload?: (fileName: string) => void;
};

function getExtension(path: string): string {
  const idx = path.lastIndexOf(".");
  return idx === -1 ? "" : path.slice(idx + 1).toLowerCase();
}

function getFileName(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? path : path.slice(idx + 1);
}

function getDocType(ext: string): string {
  switch (ext) {
    case "xlsx":
    case "xls":
      return "Excel";
    case "csv":
      return "CSV";
    case "docx":
    case "doc":
      return "Word";
    case "pptx":
    case "ppt":
      return "PowerPoint";
    case "pdf":
      return "PDF";
    default:
      return ext.toUpperCase() || "File";
  }
}

function getAccent(ext: string): string {
  switch (ext) {
    case "xlsx":
    case "xls":
    case "csv":
      return "text-green-400";
    case "docx":
    case "doc":
      return "text-blue-400";
    case "pptx":
    case "ppt":
      return "text-orange-400";
    case "pdf":
      return "text-red-400";
    default:
      return "text-foreground";
  }
}

async function fetchBuffer(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: "include", cache: "no-cache" });
  if (!response.ok) throw new Error(`Failed to read file: ${response.status}`);
  return response.arrayBuffer();
}

function toBuffer(data: UniversalDocPreviewerProps["data"]): ArrayBuffer | null {
  if (!data) return null;
  if (data instanceof ArrayBuffer) return data;
  if (data instanceof Uint8Array) return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  if (typeof data === "string") {
    const bytes = new TextEncoder().encode(data);
    return bytes.buffer as ArrayBuffer;
  }
  return null;
}

export function UniversalDocPreviewer({
  path,
  staticUrl,
  data,
}: UniversalDocPreviewerProps) {
  const fileName = getFileName(path);
  const ext = getExtension(path);
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(toBuffer(data));
  const [loading, setLoading] = useState<boolean>(!toBuffer(data));
  const [error, setError] = useState<string | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    const initial = toBuffer(data);
    if (initial) {
      setBuffer(initial);
      setLoading(false);
      return;
    }
    if (!staticUrl) {
      setLoading(false);
      setError("No file source");
      return;
    }
    setLoading(true);
    fetchBuffer(staticUrl)
      .then((buf) => {
        if (cancelled) return;
        setBuffer(buf);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.message ?? "Failed to load file");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [staticUrl, data]);

  const handleDownload = React.useCallback(() => {
    if (!buffer) return;
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [buffer, fileName]);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted">
        Loading preview…
      </div>
    );
  }
  if (error) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-sm text-muted"
        data-testid="universal-doc-preview-error"
      >
        {error}
      </div>
    );
  }
  if (!buffer) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted">
        No data
      </div>
    );
  }

  // PDF
  if (ext === "pdf") {
    const blob = new Blob([buffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    return (
      <div className="flex h-full w-full flex-col" data-testid="universal-doc-preview">
        <Toolbar
          fileName={fileName}
          docType="PDF"
          accent="text-red-400"
          onDownload={handleDownload}
        />
        <iframe
          title={path}
          src={url}
          data-testid="universal-doc-preview-pdf"
          className="h-full w-full bg-white"
        />
      </div>
    );
  }

  // Excel / CSV
  if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    return (
      <ExcelPreview
        buffer={buffer}
        fileName={fileName}
        ext={ext}
        selectedSheet={selectedSheet}
        setSelectedSheet={setSelectedSheet}
        onDownload={handleDownload}
      />
    );
  }

  // Word
  if (ext === "docx" || ext === "doc") {
    return (
      <WordPreview buffer={buffer} fileName={fileName} onDownload={handleDownload} />
    );
  }

  // PowerPoint
  if (ext === "pptx" || ext === "ppt") {
    return (
      <PptxPreview buffer={buffer} fileName={fileName} onDownload={handleDownload} />
    );
  }

      return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted">
        No preview available for this file type.
      </div>
    );
}

function Toolbar({
  fileName,
  docType,
  accent,
  onDownload,
}: {
  fileName: string;
  docType: string;
  accent: string;
  onDownload: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn("text-sm font-semibold", accent)}>{docType}</span>
        <span className="truncate text-sm font-medium">{fileName}</span>
        <span className="rounded bg-muted/30 px-1.5 py-0.5 text-xs text-muted">
          {docType}
        </span>
      </div>
      <button
        type="button"
        onClick={onDownload}
        data-testid="universal-doc-download"
        className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white"
      >
        Download File
      </button>
    </div>
  );
}

// ---------- Excel ----------
function ExcelPreview({
  buffer,
  fileName,
  ext,
  selectedSheet,
  setSelectedSheet,
  onDownload,
}: {
  buffer: ArrayBuffer;
  fileName: string;
  ext: string;
  selectedSheet: string;
  setSelectedSheet: (v: string) => void;
  onDownload: () => void;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const XLSX = (window as any).__xlsx ?? null;
  const [sheets, setSheets] = useState<string[]>([]);
  const [rows, setRows] = useState<unknown[][]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // @ts-ignore
        const mod: any = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
        const wb = mod.read(buffer, { type: "array" });
        if (cancelled) return;
        const names = wb.SheetNames || [];
        setSheets(names);
        const active = selectedSheet && names.includes(selectedSheet) ? selectedSheet : names[0];
        if (!selectedSheet || !names.includes(selectedSheet)) setSelectedSheet(active || "");
        const ws = active ? wb.Sheets[active] : null;
        const data = ws ? mod.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }) : [];
        setRows(Array.isArray(data) ? (data as unknown[][]) : []);
      } catch (e) {
        if (cancelled) return;
        setParseError((e as Error)?.message ?? "Failed to parse spreadsheet");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffer]);

  useEffect(() => {
    (async () => {
      try {
        // @ts-ignore
        const mod: any = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
        // re-read not needed; but we need sheet data for selectedSheet. Re-parse from buffer.
        const wb = mod.read(buffer, { type: "array" });
        const ws = selectedSheet ? wb.Sheets[selectedSheet] : null;
        const data = ws ? mod.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }) : [];
        setRows(Array.isArray(data) ? (data as unknown[][]) : []);
      } catch {
        /* ignore */
      }
    })();
  }, [selectedSheet, buffer]);

  const accent = "text-green-400";

  return (
    <div className="flex h-full w-full flex-col">
      <Toolbar
        fileName={fileName}
        docType={ext === "csv" ? "CSV" : "Excel"}
        accent={accent}
        onDownload={onDownload}
      />
      {sheets.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b border-border px-2 py-1">
          {sheets.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedSheet(s)}
              className={cn(
                "rounded px-2 py-1 text-xs",
                s === selectedSheet
                  ? "bg-primary text-white"
                  : "text-muted hover:bg-muted/20",
              )}
              data-testid="excel-sheet-tab"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {parseError ? (
        <div className="p-4 text-sm text-muted">{parseError}</div>
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="min-w-full border-collapse text-xs">
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>
                  <td className="border border-border bg-muted/20 px-2 py-1 text-muted">
                    {ri + 1}
                  </td>
                  {(row || []).map((cell, ci) => (
                    <td
                      key={ci}
                      className="border border-border px-2 py-1 whitespace-nowrap"
                    >
                      {String(cell ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Word ----------
function WordPreview({
  buffer,
  fileName,
  onDownload,
}: {
  buffer: ArrayBuffer;
  fileName: string;
  onDownload: () => void;
}) {
  const [html, setHtml] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // @ts-ignore
        const mammoth: any = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/mammoth@1.13.0/+esm");
        const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
        if (cancelled) return;
        setHtml(result.value || "");
      } catch (e) {
        if (cancelled) return;
        setError((e as Error)?.message ?? "Failed to parse document");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [buffer]);

  return (
    <div className="flex h-full w-full flex-col">
      <Toolbar fileName={fileName} docType="Word" accent="text-blue-400" onDownload={onDownload} />
      <div className="flex-1 overflow-auto bg-white p-6 text-black">
        {error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : (
          <div
            className="prose max-w-none"
            dangerouslySetInnerHTML={{ __html: html }}
            data-testid="universal-doc-preview-word"
          />
        )}
      </div>
    </div>
  );
}

// ---------- PowerPoint ----------
function PptxPreview({
  buffer,
  fileName,
  onDownload,
}: {
  buffer: ArrayBuffer;
  fileName: string;
  onDownload: () => void;
}) {
  const [slides, setSlides] = useState<{ title: string; lines: string[] }[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // @ts-ignore
        const JSZip = (await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm")).default;
        const zip = await JSZip.loadAsync(buffer);
        const slideFiles = Object.keys(zip.files)
          .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
          .sort((a, b) => {
            const na = parseInt(a.match(/slide(\d+)/)?.[1] || "0", 10);
            const nb = parseInt(b.match(/slide(\d+)/)?.[1] || "0", 10);
            return na - nb;
          });
        const parsed: { title: string; lines: string[] }[] = [];
        for (const sf of slideFiles) {
          const xml = await zip.files[sf].async("string");
          const doc = new DOMParser().parseFromString(xml, "application/xml");
          const texts = Array.from(doc.getElementsByTagName("a:t")).map((n) => n.textContent || "");
          // Group into paragraphs by a:p
          const paras = Array.from(doc.getElementsByTagName("a:p"));
          const lines: string[] = paras
            .map((p) =>
              Array.from(p.getElementsByTagName("a:t"))
                .map((t) => t.textContent || "")
                .join(""),
            )
            .filter((l) => l.trim().length > 0);
          const title = lines[0] || `Slide ${parsed.length + 1}`;
          parsed.push({ title, lines: lines.length ? lines : texts });
        }
        if (cancelled) return;
        setSlides(parsed);
      } catch (e) {
        if (cancelled) return;
        setError((e as Error)?.message ?? "Failed to parse presentation");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [buffer]);

  return (
    <div className="flex h-full w-full flex-col">
      <Toolbar fileName={fileName} docType="PowerPoint" accent="text-orange-400" onDownload={onDownload} />
      <div className="flex-1 overflow-auto p-4 space-y-3">
        {error ? (
          <p className="text-sm text-muted">{error}</p>
        ) : slides.length === 0 ? (
          <p className="text-sm text-muted">No slides found.</p>
        ) : (
          slides.map((slide, i) => (
            <div
              key={i}
              className="rounded-md border border-border p-3"
              data-testid="pptx-slide-card"
            >
              <p className="mb-1 text-sm font-semibold">
                Slide {i + 1}: {slide.title}
              </p>
              <ul className="list-disc pl-5 text-xs">
                {slide.lines.slice(1).map((l, j) => (
                  <li key={j}>{l}</li>
                ))}
              </ul>
              {slide.lines.length <= 1 && slide.lines[0] && (
                <p className="text-xs text-muted">{slide.lines[0]}</p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default UniversalDocPreviewer;
