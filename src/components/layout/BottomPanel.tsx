import { useCallback, useState } from 'react';
import { ChevronDown, GripHorizontal, Terminal as TerminalIcon, Activity } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import Terminal from '../terminal/Terminal';
import SimulationPanel from '../simulation/SimulationPanel';

export default function BottomPanel() {
  const {
    terminalOpen,
    terminalHeight,
    setTerminalHeight,
    toggleTerminal,
    simPanelOpen,
    toggleSimPanel,
    bottomTab,
    setBottomTab,
  } = useUIStore();

  const [isDragging, setIsDragging] = useState(false);

  /* ─── Resize Drag ─── */

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      const startY = e.clientY;
      const startHeight = terminalHeight;

      const handleMouseMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY;
        const newHeight = Math.min(
          Math.max(startHeight + delta, 80),
          window.innerHeight * 0.6,
        );
        setTerminalHeight(newHeight);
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

  /* If nothing is open, don't render */
  if (!terminalOpen && !simPanelOpen) return null;

  const activeTab = terminalOpen && simPanelOpen
    ? bottomTab
    : terminalOpen ? 'terminal' : 'simulate';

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
        aria-label="Resize bottom panel"
      >
        <GripHorizontal
          size={12}
          className={`transition-colors duration-150 ${isDragging ? 'text-white' : 'text-text-muted'}`}
        />
      </div>

      {/* Tab bar */}
      <div className="flex-shrink-0 flex items-center justify-between bg-bg-secondary border-b border-border-default">
        <div className="flex items-center">
          {/* Terminal tab */}
          <button
            onClick={() => {
              if (!terminalOpen) toggleTerminal();
              else setBottomTab('terminal');
            }}
            className={`
              flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium
              transition-all duration-150 cursor-pointer border-r border-border-default
              ${activeTab === 'terminal'
                ? 'bg-bg-primary text-text-primary border-b-2 border-b-accent-primary pb-[5px]'
                : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
              }
            `}
            aria-label="Terminal tab"
            aria-selected={activeTab === 'terminal'}
            role="tab"
          >
            <TerminalIcon size={14} />
            Terminal
          </button>

          {/* Simulate tab */}
          <button
            onClick={() => {
              if (!simPanelOpen) toggleSimPanel();
              else setBottomTab('simulate');
            }}
            className={`
              flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium
              transition-all duration-150 cursor-pointer border-r border-border-default
              ${activeTab === 'simulate'
                ? 'bg-bg-primary text-text-primary border-b-2 border-b-accent-primary pb-[5px]'
                : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
              }
            `}
            aria-label="Simulate tab"
            aria-selected={activeTab === 'simulate'}
            role="tab"
          >
            <Activity size={14} />
            Simulate
          </button>
        </div>

        {/* Close button for the active panel */}
        <button
          onClick={() => {
            if (activeTab === 'terminal') toggleTerminal();
            else toggleSimPanel();
          }}
          className="p-1.5 mr-1 rounded hover:bg-bg-hover transition-colors duration-150 cursor-pointer"
          title={`Close ${activeTab === 'terminal' ? 'terminal' : 'simulator'}`}
          aria-label={`Close ${activeTab === 'terminal' ? 'terminal' : 'simulator'}`}
        >
          <ChevronDown size={14} className="text-text-muted" />
        </button>
      </div>

      {/* Panel content */}
      <div className="flex-1 min-h-0">
        {activeTab === 'terminal' ? (
          <div className="h-full">
            <Terminal />
          </div>
        ) : (
          <div className="h-full overflow-y-auto">
            <SimulationPanel />
          </div>
        )}
      </div>
    </div>
  );
}