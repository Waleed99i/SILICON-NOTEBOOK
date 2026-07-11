import TopNav from './TopNav';
import LeftSidebar from './LeftSidebar';
import RightPanel from './RightPanel';
import TerminalPanel from '../terminal/TerminalPanel';
import { useUIStore } from '../../stores/uiStore';

interface WorkspaceLayoutProps {
  children: React.ReactNode;
}

export default function WorkspaceLayout({ children }: WorkspaceLayoutProps) {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);

  return (
    <div className="h-screen flex flex-col bg-bg-primary overflow-hidden">
      <TopNav />

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <LeftSidebar />

        {/* Center Workspace + Terminal */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <main className="flex-1 overflow-hidden">
            {children}
          </main>
          <TerminalPanel />
        </div>

        {/* Right AI Panel */}
        <RightPanel />
      </div>
    </div>
  );
}