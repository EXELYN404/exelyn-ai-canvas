import { useMemo } from "react";
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";

SyntaxHighlighter.registerLanguage("tsx", tsx);

interface CodeBlockProps {
  code: string;
  /** Characters to reveal; omit to show everything. */
  visibleChars?: number;
  className?: string;
  maxHeight?: number;
}

/** Read-only code panel used by the landing-page workspace demo. */
export function CodeBlock({
  code,
  visibleChars,
  className = "",
  maxHeight = 320,
}: CodeBlockProps) {
  const shown = useMemo(() => {
    if (typeof visibleChars !== "number" || visibleChars >= code.length) {
      return code;
    }
    return code.slice(0, Math.max(0, visibleChars));
  }, [code, visibleChars]);

  return (
    <div className={`overflow-hidden bg-[#0B0B0E] ${className}`}>
      <SyntaxHighlighter
        language="tsx"
        style={vscDarkPlus}
        customStyle={{
          margin: 0,
          padding: "8px 12px",
          maxHeight,
          overflow: "auto",
          background: "transparent",
          fontSize: 11,
          lineHeight: 1.6,
        }}
        codeTagProps={{
          style: { fontFamily: "var(--font-mono, ui-monospace, monospace)" },
        }}
      >
        {shown}
      </SyntaxHighlighter>
    </div>
  );
}
