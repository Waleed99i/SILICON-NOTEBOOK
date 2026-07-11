import { useUIStore } from '../../stores/uiStore';
import { NAV_ITEMS, type NavView } from '../../types';
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Terminal as TerminalIcon,
  FolderTree,
  Code2,
  BookOpen,
  FileText,
  Search,
  FileJson,
  GraduationCap,
  Clock,
  MessageSquare,
  Activity,
} from 'lucide-react';
import AuthButton from './AuthButton';

const iconMap: Record<string, React.ComponentType<{ className?: string; size?: number }>> = {
  FolderTree,
  Code2,
  BookOpen,
  FileText,
  Search,
  FileJson,
  GraduationCap,
  Clock,
  MessageSquare,
  Activity,
};

export default function TopNav() {
  const {
    sidebarOpen,
    toggleSidebar,
    rightPanelOpen,
    toggleRightPanel,
    terminalOpen,
    toggleTerminal,
    simPanelOpen,
    toggleSimPanel,
    setBottomTab,
    bottomTab,
    activeView,
    setActiveView,
  } = useUIStore();

  return (
    <nav className="flex items-center h-12 px-3 bg-bg-secondary border-b border-border-default select-none">
      {/* Left section: logo + sidebar toggle */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={toggleSidebar}
          className="p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-150 cursor-pointer"
          title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        <div className="flex items-center gap-2 ml-1">
          <div className="w-6 h-6 rounded-md bg-accent-primary flex items-center justify-center">
            <span className="text-[10px] font-bold text-white tracking-tight">SN</span>
          </div>
          <span className="text-sm font-semibold text-text-primary hidden sm:inline-block">
            Silicon Notebook
          </span>
        </div>
      </div>

      {/* Center: navigation items */}
      <div className="flex items-center justify-center flex-1 gap-0.5 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = iconMap[item.icon];
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`
                flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm
                transition-all duration-150 cursor-pointer whitespace-nowrap
                ${isActive
                  ? 'bg-bg-active text-text-primary font-medium'
                  : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
                }
              `}
              title={item.label}
            >
              {Icon && <Icon size={15} />}
              <span className="hidden lg:inline-block">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right section: auth + simulate + terminal + AI panel toggle */}
      <div className="flex items-center gap-1">
        <AuthButton />
        <button
          onClick={() => {
            if (!simPanelOpen) setBottomTab('simulate');
            toggleSimPanel();
          }}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm
            transition-all duration-150 cursor-pointer
            ${simPanelOpen
              ? 'bg-accent-muted text-accent-primary'
              : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
            }
          `}
          title={simPanelOpen ? 'Close simulator' : 'Open simulator'}
          aria-label={simPanelOpen ? 'Close simulator' : 'Open simulator'}
        >
          <Activity size={16} />
          <span className="hidden sm:inline-block text-xs">Simulate</span>
        </button>
        <button
          onClick={() => {
            if (!terminalOpen) setBottomTab('terminal');
            toggleTerminal();
          }}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm
            transition-all duration-150 cursor-pointer
            ${terminalOpen
              ? 'bg-accent-muted text-accent-primary'
              : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
            }
          `}
          title={terminalOpen ? 'Close terminal' : 'Open terminal'}
          aria-label={terminalOpen ? 'Close terminal' : 'Open terminal'}
        >
          <TerminalIcon size={16} />
          <span className="hidden sm:inline-block text-xs">Terminal</span>
        </button>
        <button
          onClick={toggleRightPanel}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm
            transition-all duration-150 cursor-pointer
            ${rightPanelOpen
              ? 'bg-accent-muted text-accent-primary'
              : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'
            }
          `}
          title={rightPanelOpen ? 'Close AI panel' : 'Open AI panel'}
          aria-label={rightPanelOpen ? 'Close AI panel' : 'Open AI panel'}
        >
          {rightPanelOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
          <span className="hidden sm:inline-block text-xs">AI</span>
        </button>
      </div>
    </nav>
  );
}