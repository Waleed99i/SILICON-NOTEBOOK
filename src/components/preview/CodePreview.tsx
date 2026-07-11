import { useRef, useEffect, useMemo } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import type { ProjectFile } from '../../types';

interface CodePreviewProps {
  file: ProjectFile;
}

export default function CodePreview({ file }: CodePreviewProps) {
  const editorContent = useProjectStore((s) => s.editorContent[file.id]);
  const setEditorContent = useProjectStore((s) => s.setEditorContent);
  const containerRef = useRef<HTMLDivElement>(null);

  // Start with file.content, fallback to stored editor content
  const initialContent = useMemo(
    () => file.content ?? editorContent ?? '',
    [], // only compute on mount
  );

  // Determine language for display purposes
  const language = file.fileType === 'sv' ? 'SystemVerilog' : 'Verilog';

  return (
    <div className="flex-1 flex flex-col bg-[var(--color-editor-bg)] overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-bg-secondary border-b border-border-default text-xs text-text-muted">
        <span className="font-medium">{file.name}</span>
        <span className="text-text-disabled">{language}</span>
      </div>

      {/* Code display area */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-4"
      >
        {initialContent ? (
          <pre className="font-mono text-sm leading-relaxed text-text-primary whitespace-pre-wrap">
            <SyntaxHighlight code={initialContent} language={file.fileType} />
          </pre>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-text-disabled">Empty file</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Lightweight Syntax Highlighting for RTL ─── */

const KEYWORDS = new Set([
  'module', 'endmodule', 'input', 'output', 'inout', 'wire', 'reg', 'logic',
  'assign', 'always', 'posedge', 'negedge', 'if', 'else', 'case', 'endcase',
  'begin', 'end', 'for', 'while', 'repeat', 'parameter', 'localparam',
  'typedef', 'enum', 'struct', 'union', 'package', 'endpackage',
  'import', 'function', 'endfunction', 'task', 'endtask',
  'generate', 'endgenerate', 'genvar', 'integer', 'real',
  'initial', 'final', 'automatic', 'signed', 'unsigned',
  'supply0', 'supply1', 'tri', 'tri0', 'tri1', 'wand', 'wor',
  'default', 'foreach', 'break', 'continue', 'return',
  'assert', 'assume', 'cover', 'property', 'endproperty',
  'sequence', 'endsequence', 'rand', 'randc', 'constraint',
  'class', 'endclass', 'extends', 'implements', 'virtual',
  'this', 'new', 'super', 'null', 'void',
  'always_comb', 'always_ff', 'always_latch',
  'logic', 'bit', 'byte', 'shortint', 'int', 'longint',
  'shortreal', 'string', 'event', 'time',
]);

const PREPROC = new Set(['include', 'define', 'ifdef', 'ifndef', 'endif', 'else', 'elsif', 'timescale']);

function SyntaxHighlight({ code, language }: { code: string; language: string }) {
  const lines = code.split('\n');

  return (
    <code>
      {lines.map((line, i) => (
        <div key={i} className="flex">
          <span className="select-none text-right pr-4 text-editor-gutter min-w-[3rem] shrink-0 tabular-nums">
            {i + 1}
          </span>
          <span className="flex-1">
            <HighlightLine line={line} />
          </span>
        </div>
      ))}
    </code>
  );
}

function HighlightLine({ line }: { line: string }) {
  const tokens: React.ReactNode[] = [];
  let remaining = line;
  let idx = 0;

  // Match comments first (single-line // and block /* ... */)
  const singleLineComment = remaining.match(/\/\/.*$/);
  const blockCommentStart = remaining.match(/\/\*/);

  if (singleLineComment) {
    const before = remaining.slice(0, singleLineComment.index);
    const comment = remaining.slice(singleLineComment.index);
    tokens.push(<Tokens key={idx++} text={before} />);
    tokens.push(
      <span key={idx++} className="text-text-success opacity-70 italic">
        {comment}
      </span>
    );
    return <>{tokens}</>;
  }

  if (blockCommentStart) {
    const before = remaining.slice(0, blockCommentStart.index);
    tokens.push(<Tokens key={idx++} text={before} />);
    // Simple: rest of line is part of block comment
    tokens.push(
      <span key={idx++} className="text-text-success opacity-70 italic">
        {remaining.slice(blockCommentStart.index)}
      </span>
    );
    return <>{tokens}</>;
  }

  tokens.push(<Tokens key={idx++} text={remaining} />);
  return <>{tokens}</>;
}

function Tokens({ text }: { text: string }) {
  // Tokenize by word boundaries
  const parts = text.split(/(\b\w+\b|[^\w\s])/g);

  return (
    <>
      {parts.map((part, i) => {
        if (KEYWORDS.has(part)) {
          return (
            <span key={i} className="text-info font-semibold">
              {part}
            </span>
          );
        }
        if (part.startsWith('`') && PREPROC.has(part.slice(1))) {
          return (
            <span key={i} className="text-warning">
              {part}
            </span>
          );
        }
        // Numbers
        if (/^\d+'[bdoh][0-9a-fA-F_xXzZ?]*$/.test(part) || /^\d+$/.test(part)) {
          return (
            <span key={i} className="text-accent-primary">
              {part}
            </span>
          );
        }
        // Strings
        if ((part.startsWith('"') && part.endsWith('"')) || part === '"') {
          return (
            <span key={i} className="text-success">
              {part}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}