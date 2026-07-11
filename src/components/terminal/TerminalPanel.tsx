import { useCallback, useState } from 'react';
import { ChevronDown, GripHorizontal } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import Terminal from './Terminal';

export default function TerminalPanel() {
  const terminalOpen = useUIStore((s) => s.terminalOpen);
  const terminalHeight = useUIStore((s) => s.terminalHeight);
  const setTerminalHeight = useUIStore((s) => s.setTerminalHeight);
  const toggleTerminal = useUIStore((s) => s.toggleTerminal);

  const [isDragging, setIsDragging] = useState(false);

  /* ─── Resize Drag ─── */

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      const startY = e.clientY;
      const startHeight = terminalHeight;

      const handleMouseMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY; // dragging up = bigger
        const newHeight = Math.min(
          Math.max(startHeight + delta, 80),
          window.innerHeight * 0.6,
        );
        setTerminalHeight(newHeight);
        // The ResizeObserver inside Terminal.tsx handles fitAddon.fit() automatically
      };

      const handleMouseUp = () => {
        setIsDragging(false);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [terminalHeight, setTerminalHeight],
  );

  if (!terminalOpen) return null;

  return (
    <div
      className="flex-shrink-0 border-t border-border-default bg-bg-primary overflow-hidden flex flex-col"
      style={{ height: terminalHeight }}
    >
      {/* Resize handle */}
      <div
        className={`
          flex-shrink-0 h-1.5 flex items-center justify-center cursor-row-resize
          transition-colors duration-150
          ${isDragging ? 'bg-accent-primary' : 'bg-transparent hover:bg-bg-hover'}
        `}
        onMouseDown={handleMouseDown}
        role="separator"
        aria-label="Resize terminal"
      >
        <GripHorizontal
          size={12}
          className={`transition-colors duration-150 ${isDragging ? 'text-white' : 'text-text-muted'}`}
        />
      </div>

      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-1 bg-bg-secondary border-b border-border-default">
        <span className="text-xs font-medium text-text-secondary">Terminal</span>
        <button
          onClick={toggleTerminal}
          className="p-0.5 rounded hover:bg-bg-hover transition-colors duration-150 cursor-pointer"
          title="Close terminal"
          aria-label="Close terminal"
        >
          <ChevronDown size={14} className="text-text-muted" />
        </button>
      </div>

      {/* Terminal instance */}
      <div className="flex-1 min-h-0">
        <Terminal />
      </div>
    </div>
  );
}