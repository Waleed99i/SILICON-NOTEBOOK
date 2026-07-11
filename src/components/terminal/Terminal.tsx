import { useEffect, useRef, useCallback } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { parseLine, executeCommand, type CommandContext } from './commandProcessor';
import { useProjectStore } from '../../stores/projectStore';
import { useUIStore } from '../../stores/uiStore';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  /** Unique ID for this terminal instance */
  id?: string;
  /** Called when terminal content changes (e.g. for resize) */
  onReady?: (terminal: XTerm) => void;
}

const PROMPT = '\x1b[32muser@silicon\x1b[0m:\x1b[34m~\x1b[0m$ ';
const MAX_HISTORY = 500;

export default function Terminal({ onReady }: TerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const inputLineRef = useRef<string>('');
  const cursorPosRef = useRef<number>(0);
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const escapeBufRef = useRef<string>('');

  /* ─── Project context for commands ─── */
  const activeProjectId = useUIStore((s) => s.activeProjectId);
  const projects = useProjectStore((s) => s.projects);
  const folders = useProjectStore((s) => s.folders);
  const files = useProjectStore((s) => s.files);

  const getCommandContext = useCallback((): CommandContext => {
    const activeProject = projects.find((p) => p.id === activeProjectId);
    const projectFolders = activeProjectId ? folders[activeProjectId] || [] : [];
    const projectFiles = activeProjectId ? files[activeProjectId] || [] : [];
    return {
      projectName: activeProject?.name ?? null,
      projectFolders,
      projectFiles,
    };
  }, [activeProjectId, projects, folders, files]);

  /* ─── Helpers ─── */

  const replaceLine = useCallback((term: XTerm, newLine: string) => {
    // Clear current line
    const oldLen = inputLineRef.current.length;
    if (oldLen > 0) {
      term.write('\r' + '\x1b[K'); // carriage return + clear line
    }
    term.write(PROMPT + newLine);
    inputLineRef.current = newLine;
    cursorPosRef.current = newLine.length;
  }, []);

  const commitToHistory = useCallback((line: string) => {
    if (!line.trim()) return;
    const h = historyRef.current;
    // Don't duplicate consecutive identical commands
    if (h[h.length - 1] === line) return;
    h.push(line);
    if (h.length > MAX_HISTORY) h.shift();
    historyIndexRef.current = -1;
  }, []);

  /* ─── Init & Teardown ─── */

  useEffect(() => {
    if (!containerRef.current || termRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace",
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#58a6ff',
        selectionBackground: '#264f78',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
      allowProposedApi: true,
      allowTransparency: false,
      rows: 15,
      cols: 80,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(containerRef.current);

    // Use setTimeout to let the DOM render before fitting
    setTimeout(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore fit errors on initial render
      }
    }, 50);

    /* ─── Escape sequence state machine ─── */
    // 0 = normal, 1 = ESC seen, 2 = CSI seen (\x1b[)
    let escState = 0;

    /* ─── Input handling ─── */

    const handleData = (data: string) => {
      const termInstance = termRef.current;
      if (!termInstance) return;

      for (let i = 0; i < data.length; i++) {
        const ch = data[i];
        const code = ch.charCodeAt(0);

        /* ─── Escape sequence handling ─── */

        if (escState === 1) {
          if (ch === '[') {
            escState = 2;
          } else {
            escState = 0; // unrecognised, discard
          }
          continue;
        }

        if (escState === 2) {
          escState = 0;
          if (ch === 'A') {
            // Arrow Up — previous history entry
            const h = historyRef.current;
            if (h.length > 0) {
              const newIdx = Math.min(historyIndexRef.current + 1, h.length - 1);
              historyIndexRef.current = newIdx;
              replaceLine(termInstance, h[h.length - 1 - newIdx]);
            }
          } else if (ch === 'B') {
            // Arrow Down — next history entry
            const newIdx = historyIndexRef.current - 1;
            if (newIdx >= 0) {
              historyIndexRef.current = newIdx;
              const h = historyRef.current;
              replaceLine(termInstance, h[h.length - 1 - newIdx]);
            } else {
              historyIndexRef.current = -1;
              replaceLine(termInstance, '');
            }
          } else if (ch === 'C') {
            // Arrow Right — move cursor right
            if (cursorPosRef.current < inputLineRef.current.length) {
              cursorPosRef.current++;
              termInstance.write('\x1b[C');
            }
          } else if (ch === 'D') {
            // Arrow Left — move cursor left
            if (cursorPosRef.current > 0) {
              cursorPosRef.current--;
              termInstance.write('\x1b[D');
            }
          } else if (ch === 'H') {
            // Home
            const moveBy = cursorPosRef.current;
            cursorPosRef.current = 0;
            if (moveBy > 0) termInstance.write(`\x1b[${moveBy}D`);
          } else if (ch === 'F') {
            // End
            const moveBy = inputLineRef.current.length - cursorPosRef.current;
            cursorPosRef.current = inputLineRef.current.length;
            if (moveBy > 0) termInstance.write(`\x1b[${moveBy}C`);
          }
          // else: other CSI sequences are silently consumed
          continue;
        }

        if (code === 27) {
          escState = 1;
          continue;
        }

        /* ─── Regular character handling ─── */

        if (code === 13) {
          // Enter
          const line = inputLineRef.current;
          commitToHistory(line);
          termInstance.write('\r\n');

          if (line.trim()) {
            const parsed = parseLine(line);
            if (parsed) {
              const ctx = getCommandContext();
              const result = executeCommand(parsed.name, parsed.args, ctx);

              // Handle clear specially (uses escape codes)
              if (parsed.name === 'clear' || parsed.name === 'cls') {
                termInstance.write(result.output);
              } else {
                termInstance.write(result.output);
              }
            }
          }

          inputLineRef.current = '';
          cursorPosRef.current = 0;
          termInstance.write(PROMPT);
        } else if (code === 127) {
          // Backspace
          if (cursorPosRef.current > 0) {
            inputLineRef.current =
              inputLineRef.current.slice(0, cursorPosRef.current - 1) +
              inputLineRef.current.slice(cursorPosRef.current);
            cursorPosRef.current--;
            termInstance.write('\b \b');
          }
        } else if (code < 32) {
          // Other control chars — skip
          continue;
        } else {
          // Printable character
          if (cursorPosRef.current < inputLineRef.current.length) {
            // Insert at cursor position
            inputLineRef.current =
              inputLineRef.current.slice(0, cursorPosRef.current) +
              ch +
              inputLineRef.current.slice(cursorPosRef.current);
            cursorPosRef.current++;
            // Redraw the rest of the line
            const rest = inputLineRef.current.slice(cursorPosRef.current - 1);
            termInstance.write(`\x1b[7m${ch}\x1b[0m${rest.slice(1)}\x1b[${rest.length}D`);
          } else {
            inputLineRef.current += ch;
            cursorPosRef.current++;
            termInstance.write(ch);
          }
        }
      }
    };

    // Handle raw keyboard input
    term.onData(handleData);

    // Show initial prompt
    term.writeln(`${'\x1b[1;36m'}Silicon Notebook Terminal${'\x1b[0m'}  —  Type \x1b[33mhelp\x1b[0m for available commands\n`);
    term.write(PROMPT);

    termRef.current = term;
    fitAddonRef.current = fitAddon;
    onReady?.(term);

    /* ─── Clipboard paste handling ─── */
    const container = containerRef.current;
    const textarea = container.querySelector('textarea');
    if (textarea) {
      const pasteHandler = (e: ClipboardEvent) => {
        e.preventDefault();
        const text = e.clipboardData?.getData('text/plain') ?? '';
        for (const ch of text) handleData(ch);
      };
      textarea.addEventListener('paste', pasteHandler);

      return () => {
        textarea.removeEventListener('paste', pasteHandler);
        term.dispose();
        termRef.current = null;
        fitAddonRef.current = null;
      };
    }

    return () => {
      term.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ─── Resize Handler ─── */

  const handleResize = useCallback(() => {
    try {
      fitAddonRef.current?.fit();
    } catch {
      // ignore
    }
  }, []);

  // Fit on mount and whenever the container resizes
  useEffect(() => {
    if (!containerRef.current) return;

    const ro = new ResizeObserver(() => {
      handleResize();
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [handleResize]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden"
      style={{ background: '#0d1117' }}
    />
  );
}

/**
 * Write a line of text to an existing terminal instance.
 * Call this from outside the component to inject output.
 */
export function writeToTerminal(terminal: XTerm | null, text: string): void {
  if (!terminal) return;
  terminal.writeln(text);
}