import { useRef, useCallback, useEffect } from 'react';
import Editor, { type BeforeMount, type OnMount, type OnChange } from '@monaco-editor/react';
import type monaco from 'monaco-editor';
import { useProjectStore } from '../../stores/projectStore';
import { setEditorInstance, clearEditorInstance } from '../../lib/editorBridge';
import { Loader2, Save, AlertCircle } from 'lucide-react';

/* ─── Editor Language / Theme IDs ─── */

const LANG_ID = 'systemverilog';
const THEME_ID = 'silicon-dark';

/* ─── SystemVerilog Language Definition ─── */

const SV_MONACO_LANGUAGE: monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.sv',

  keywords: [
    'module', 'endmodule', 'input', 'output', 'inout', 'wire', 'reg', 'logic',
    'assign', 'always', 'always_comb', 'always_ff', 'always_latch',
    'posedge', 'negedge', 'edge', 'if', 'else', 'case', 'endcase',
    'casex', 'casez', 'begin', 'end', 'for', 'while', 'repeat', 'forever',
    'generate', 'endgenerate', 'genvar', 'parameter', 'localparam',
    'typedef', 'struct', 'enum', 'packed', 'union', 'interface', 'endinterface',
    'modport', 'clocking', 'endclocking', 'function', 'endfunction',
    'task', 'endtask', 'initial', 'final', 'integer', 'real', 'time',
    'bit', 'byte', 'int', 'shortint', 'longint', 'string', 'event',
    'automatic', 'static', 'signed', 'unsigned', 'default', 'break',
    'continue', 'return', 'fork', 'join', 'join_any', 'join_none',
    'disable', 'wait', 'assert', 'assume', 'cover', 'property',
    'endproperty', 'sequence', 'endsequence', 'rand', 'randc',
    'constraint', 'randomize', 'new', 'this', 'super', 'virtual',
    'class', 'endclass', 'extends', 'implements', 'import', 'export',
    'package', 'endpackage', 'primitive', 'endprimitive',
    'specify', 'endspecify', 'supply0', 'supply1', 'tri', 'tri0',
    'tri1', 'wand', 'wor', 'trireg', 'triand', 'trior',
    'shortreal', 'void', 'null', 'ref', 'const', 'pure',
    'protected', 'local', 'inside', 'dist', 'unique', 'priority',
    'with', 'match', 'matches', 'solves', 'before', 'foreach',
  ],

  typeKeywords: [
    'logic', 'bit', 'byte', 'int', 'shortint', 'longint',
    'integer', 'real', 'shortreal', 'time', 'string', 'void',
  ],

  preprocessor: [
    '`define', '`include', '`ifdef', '`ifndef', '`else', '`elsif',
    '`endif', '`timescale', '`default_nettype', '`undef', '`line',
    '`pragma', '`begin_keywords', '`end_keywords', '`celldefine',
    '`endcelldefine', '`unconnected_drive', '`nounconnected_drive',
    '`resetall', '`accelerate', '`noaccelerate', '`protect', '`endprotect',
    '`uselib',
  ],

  brackets: [
    { open: '{', close: '}', token: 'delimiter.curly' },
    { open: '[', close: ']', token: 'delimiter.square' },
    { open: '(', close: ')', token: 'delimiter.parenthesis' },
  ],

  // Define grouping for auto-closing pairs
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string'] },
    { open: "'", close: "'", notIn: ['string', 'comment'] },
    { open: '/*', close: '*/', notIn: ['string'] },
  ],

  // Surrounding pairs for selection wrapping
  surroundingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"' },
    { open: "'", close: "'" },
  ],

  // Comments
  comments: {
    lineComment: '//',
    blockComment: ['/*', '*/'],
  },

  // Tokenizer rules
  tokenizer: {
    root: [
      // Preprocessor directives
      [/`\w+/, { token: 'preprocessor' }],

      // Block comments
      [/\/\*/, { token: 'comment.block', next: '@comment' }],

      // Line comments
      [ /\/\/.*$/, 'comment.line' ],

      // Strings
      [/"/, { token: 'string', next: '@string' }],

      // Numbers: sized literals like 8'b0110_1001, 32'hdead_beef
      [/\d+'[sS]?[bBdDoOhH]\s*[0-9a-fA-F_xXzZ?]+/, 'number.hex'],
      // Regular decimal
      [/\d+/, 'number'],

      // Identifiers and keywords
      [/[a-zA-Z_$][\w$]*/, {
        cases: {
          '@typeKeywords': 'type',
          '@keywords': 'keyword',
          '@default': 'identifier',
        },
      }],
    ],

    comment: [
      [/[^/*]+/, 'comment.block'],
      [/\/\*/, { token: 'comment.block', next: '@push' }],   // nested
      [/\*\//, { token: 'comment.block', next: '@pop' }],
      [/[/*]/, 'comment.block'],
    ],

    string: [
      [/[^\\"]+/, 'string'],
      [/\\./, 'string.escape'],
      [/"/,  { token: 'string', next: '@pop' }],
    ],
  },
};

/* ─── Completions Provider ─── */

const SV_COMPLETIONS: monaco.languages.CompletionItem[] = [
  // Module template
  {
    label: 'module … endmodule',
    kind: 15 satisfies number as any, // Snippet
    insertText: 'module ${1:name} (\n  input  logic ${2:clk},\n  input  logic ${3:rst_n},\n  output logic ${4:out}\n);\n\n  always_ff @(posedge $2 or negedge $3) begin\n    if (!$3)\n      $4 <= ${5:1\'b0};\n    else\n      $4 <= ${6:in};\n  end\n\nendmodule',
    insertTextRules: 4 satisfies number as any, // InsertAsSnippet
    documentation: 'Standard module template with clock & reset',
    range: undefined as any,
  },
  {
    label: 'always_ff',
    kind: 14 satisfies number as any, // Keyword
    insertText: 'always_ff @(posedge ${1:clk} or negedge ${2:rst_n}) begin\n  $0\nend',
    insertTextRules: 4 satisfies number as any,
    documentation: 'Flip-flop always block',
    range: undefined as any,
  },
  {
    label: 'always_comb',
    kind: 14 satisfies number as any,
    insertText: 'always_comb begin\n  $0\nend',
    insertTextRules: 4 satisfies number as any,
    documentation: 'Combinational always block',
    range: undefined as any,
  },
  {
    label: 'assign',
    kind: 14 satisfies number as any,
    insertText: 'assign ${1:wire_name} = ${2:value};',
    insertTextRules: 4 satisfies number as any,
    documentation: 'Continuous assignment',
    range: undefined as any,
  },
  {
    label: 'if … else',
    kind: 15 satisfies number as any,
    insertText: 'if (${1:condition}) begin\n  $0\nend\nelse begin\n  \nend',
    insertTextRules: 4 satisfies number as any,
    documentation: 'If-else block',
    range: undefined as any,
  },
  {
    label: 'case … endcase',
    kind: 15 satisfies number as any,
    insertText: 'case (${1:case_expr})\n  ${2:value}: begin\n    $0\n  end\n  default: begin\n  end\nendcase',
    insertTextRules: 4 satisfies number as any,
    documentation: 'Case statement',
    range: undefined as any,
  },
  {
    label: 'for loop',
    kind: 15 satisfies number as any,
    insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:N}; ${1:i}++) begin\n  $0\nend',
    insertTextRules: 4 satisfies number as any,
    documentation: 'For loop',
    range: undefined as any,
  },
  {
    label: '`include',
    kind: 14 satisfies number as any,
    insertText: '`include "${1:file.sv}"',
    insertTextRules: 4 satisfies number as any,
    documentation: 'Include directive',
    range: undefined as any,
  },
];

/* ─── Dark Theme ─── */

function defineSiliconTheme(monaco: typeof import('monaco-editor')) {
  monaco.editor.defineTheme(THEME_ID, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword',         foreground: 'c678dd', fontStyle: 'bold' },
      { token: 'type',            foreground: 'e5c07b' },
      { token: 'preprocessor',    foreground: 'd19a66' },
      { token: 'comment.line',    foreground: '5c6370', fontStyle: 'italic' },
      { token: 'comment.block',   foreground: '5c6370', fontStyle: 'italic' },
      { token: 'string',          foreground: '98c379' },
      { token: 'string.escape',   foreground: '56b6c2' },
      { token: 'number',          foreground: 'd19a66' },
      { token: 'number.hex',      foreground: '61afef' },
      { token: 'identifier',      foreground: 'abb2bf' },
      { token: 'delimiter',       foreground: 'abb2bf' },
    ],
    colors: {
      'editor.background':               '#1e1e1e',
      'editor.foreground':               '#abb2bf',
      'editor.lineHighlightBackground':  '#2c313a',
      'editor.selectionBackground':      '#3a3f4b',
      'editor.inactiveSelectionBackground': '#2e3340',
      'editorCursor.foreground':         '#528bff',
      'editorLineNumber.foreground':     '#636d83',
      'editorLineNumber.activeForeground': '#abb2bf',
      'editorBracketMatch.background':   '#3a3f4b',
      'editorBracketMatch.border':       '#528bff',
      'editorWidget.background':         '#21252b',
      'editorWidget.border':             '#30363d',
      'input.background':                '#1e1e1e',
      'input.border':                    '#30363d',
      'input.foreground':                '#abb2bf',
      'list.activeSelectionBackground':  '#3a3f4b',
      'list.hoverBackground':            '#2c313a',
    },
  });
}

/* ─── Component ─── */

interface MonacoEditorProps {
  fileId: string;
}

export default function MonacoEditor({ fileId }: MonacoEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monaco | null>(null);

  const openTabs = useProjectStore((s) => s.openTabs);
  const editorContent = useProjectStore((s) => s.editorContent[fileId] ?? '');
  const setEditorContent = useProjectStore((s) => s.setEditorContent);
  const updateFileContent = useProjectStore((s) => s.updateFileContent);

  // Find the tab info for dirty indicator / file name
  const tab = openTabs.find((t) => t.fileId === fileId);
  const isDirty = tab?.isDirty ?? false;

  // --- Register SystemVerilog language before Monaco mounts ---
  const handleBeforeMount: BeforeMount = useCallback((monaco) => {
    monacoRef.current = monaco;

    // Register language if not already registered
    if (!monaco.languages.getLanguages().some((l) => l.id === LANG_ID)) {
      monaco.languages.register({ id: LANG_ID, extensions: ['.sv', '.svh', '.v'], aliases: ['SystemVerilog', 'Verilog'] });
      monaco.languages.setMonarchTokensProvider(LANG_ID, SV_MONACO_LANGUAGE);

      // Register completions
      monaco.languages.registerCompletionItemProvider(LANG_ID, {
        provideCompletionItems: (_model, position) => {
          const wordUntil = _model.getWordUntilPosition(position);
          return {
            suggestions: SV_COMPLETIONS.map((item) => ({
              ...item,
              range: {
                startLineNumber: position.lineNumber,
                endLineNumber: position.lineNumber,
                startColumn: wordUntil.startColumn,
                endColumn: wordUntil.endColumn,
              },
            })),
          };
        },
      });

      // Register hover provider (show keyword tooltip)
      monaco.languages.registerHoverProvider(LANG_ID, {
        provideHover: (_model, position) => {
          const word = _model.getWordAtPosition(position);
          if (!word) return null;

          const kwHints: Record<string, string> = {
            'module':       'Declares a hardware module (like a class in OOP)',
            'endmodule':    'Ends a module declaration',
            'always_ff':    'Procedural block triggered on clock edge (flip-flop)',
            'always_comb':  'Procedural block for combinational logic',
            'assign':       'Continuous assignment (combinational wires)',
            'posedge':      'Positive edge trigger (rising clock edge)',
            'negedge':      'Negative edge trigger (falling clock edge)',
            'logic':        '4-state data type (0,1,X,Z) — preferred over reg/wire',
            'bit':          '2-state data type (0,1)',
            'typedef':      'Creates a user-defined type',
            'enum':         'Defines an enumerated type',
            'struct':       'Groups variables into a structure (packed/unpacked)',
            'interface':    'Bundles signals into a reusable port group',
            'modport':      'Defines a port direction view inside an interface',
            'generate':     'Generative block for parameterised hardware',
            'parameter':    'Compile-time constant for customising modules',
            'localparam':   'Module-internal compile-time constant',
            '`include':     'Preprocessor: includes a source file',
            '`define':      'Preprocessor: defines a text macro',
            '`timescale':   'Sets time unit and precision for simulation',
          };

          const hint = kwHints[word.word];
          if (hint) {
            return {
              contents: [{ value: `**\`${word.word}\`** — ${hint}` }],
            };
          }
          return null;
        },
      });

      // Register folding markers for region comments
      monaco.languages.registerFoldingRangeProvider(LANG_ID, {
        provideFoldingRanges: (model) => {
          const ranges: monaco.languages.FoldingRange[] = [];
          const lines = model.getLinesContent() || [];
          const startMarkers: number[] = [];

          for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (/\/\/\s*#region\b/i.test(line) || /\/\/\s*<begin>/i.test(line)) {
              startMarkers.push(i);
            } else if (/\/\/\s*#endregion\b/i.test(line) || /\/\/\s*<end>/i.test(line)) {
              const start = startMarkers.pop();
              if (start !== undefined) {
                ranges.push({
                  start: start + 1,
                  end: i + 1,
                  kind: 1 satisfies number as any, // Comment
                });
              }
            }
          }

          // Auto-fold: module..endmodule, begin..end, etc.
          const pairKeywords: Record<string, string> = {
            'module': 'endmodule',
            'begin': 'end',
            'case': 'endcase',
            'function': 'endfunction',
            'task': 'endtask',
            'generate': 'endgenerate',
            'interface': 'endinterface',
            'class': 'endclass',
            'property': 'endproperty',
            'sequence': 'endsequence',
            'package': 'endpackage',
            'specify': 'endspecify',
            'fork': 'join',
          };

          // Reverse map for end keywords
          const endToStart = Object.fromEntries(
            Object.entries(pairKeywords).map(([s, e]) => [e, s])
          );

          const stacked: number[] = [];

          for (let i = 0; i < lines.length; i++) {
            const trimmed = lines[i].trim().toLowerCase();
            // Remove comments from line before checking
            const codeOnly = trimmed.replace(/\/\/.*$/, '').trim();

            for (const [startKw, endKw] of Object.entries(pairKeywords)) {
              if (codeOnly.startsWith(startKw + ' ') || codeOnly === startKw) {
                stacked.push(i);
                break;
              }
            }

            for (const [endKw, startKw] of Object.entries(endToStart)) {
              if (codeOnly.startsWith(endKw + ' ') || codeOnly === endKw) {
                const start = stacked.pop();
                if (start !== undefined && i - start > 1) {
                  ranges.push({
                    start: start + 1,
                    end: i + 1,
                  });
                }
                break;
              }
            }
          }

          return ranges;
        },
      });
    }
  }, []);

  // --- After Monaco mounts ---
  const handleMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Register in editor bridge for RightPanel access
    setEditorInstance(editor, monaco);

    defineSiliconTheme(monaco);
    monaco.editor.setTheme(THEME_ID);

    // Save on Ctrl+S / Cmd+S
    editor.addAction({
      id: 'save-file',
      label: 'Save File',
      keybindings: [
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,
      ],
      run: () => {
        const value = editor.getValue();
        updateFileContent(fileId, value);
      },
    });

    // Focus the editor
    editor.focus();
  }, [fileId, updateFileContent]);

  // --- Handle content change ---
  const handleChange: OnChange = useCallback((value) => {
    setEditorContent(fileId, value ?? '');
  }, [fileId, setEditorContent]);

  // --- Handle Ctrl+S on the outer container as well ---
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        const value = editorRef.current?.getValue();
        if (value !== undefined) {
          updateFileContent(fileId, value);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fileId, updateFileContent]);

  // --- Clean up editor bridge on unmount ---
  useEffect(() => {
    return () => {
      clearEditorInstance();
    };
  }, []);

  // --- Update file extension for language ---
  const tabFileName = tab?.fileName ?? 'file.sv';
  const extension = tabFileName.split('.').pop()?.toLowerCase() ?? 'sv';
  const path = `file.${extension}`;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Editor header */}
      <div className="flex items-center justify-between px-4 py-1 bg-bg-secondary border-b border-border-default shrink-0">
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <span className="font-medium text-text-secondary">{tabFileName}</span>
          {isDirty && (
            <span className="flex items-center gap-1 text-xs text-text-warning">
              <span className="w-2 h-2 rounded-full bg-warning inline-block" />
              Unsaved
            </span>
          )}
        </div>
      </div>

      {/* Monaco editor */}
      <div className="flex-1 overflow-hidden">
        <Editor
          key={fileId}
          language={LANG_ID}
          path={path}
          value={editorContent}
          onChange={handleChange}
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          loading={
            <div className="flex items-center justify-center h-full bg-editor-bg">
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <Loader2 size={16} className="animate-spin" />
                Loading editor...
              </div>
            </div>
          }
          options={{
            fontSize: 13,
            fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', 'Consolas', monospace",
            fontLigatures: true,
            minimap: { enabled: true, scale: 1 },
            scrollBeyondLastLine: false,
            wordWrap: 'off',
            tabSize: 2,
            insertSpaces: true,
            automaticLayout: true,
            bracketPairColorization: { enabled: true },
            renderWhitespace: 'selection',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            padding: { top: 12 },
            lineNumbersMinChars: 3,
            folding: true,
            foldingHighlight: true,
            foldingStrategy: 'indentation',
            autoClosingBrackets: 'always',
            autoClosingQuotes: 'always',
            formatOnPaste: true,
            suggestOnTriggerCharacters: true,
            quickSuggestions: true,
            wordBasedSuggestions: 'currentDocument',
            inlayHints: { enabled: 'off' },
            contextmenu: true,
            multiCursorModifier: 'alt',
            copyWithSyntaxHighlighting: true,
            renderLineHighlight: 'line',
            overviewRulerBorder: false,
            hideCursorInOverviewRuler: true,
            overviewRulerLanes: 0,
          }}
        />
      </div>

      {/* Status bar */}
      <div className="flex items-center justify-between px-4 py-1 bg-bg-secondary border-t border-border-default text-xs text-text-muted shrink-0">
        <div className="flex items-center gap-3">
          <span>SystemVerilog</span>
          {isDirty && (
            <span className="flex items-center gap-1 text-text-warning">
              <Save size={11} />
              Unsaved changes
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {!isDirty && editorContent && (
            <span className="text-text-success flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              Saved
            </span>
          )}
          <span>Spaces: 2</span>
          <span>UTF-8</span>
        </div>
      </div>
    </div>
  );
}