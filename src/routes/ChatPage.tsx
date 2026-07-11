import ChatPanel from '../components/chat/ChatPanel';
import { useUIStore } from '../stores/uiStore';
import { useProjectStore } from '../stores/projectStore';
import { MessageSquare } from 'lucide-react';

export default function ChatPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);
  const projects = useProjectStore((s) => s.projects);
  const activeProject = projects.find((p) => p.id === activeProjectId);

  if (!activeProjectId) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center py-12">
          <MessageSquare size={40} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">Select a project to start chatting</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-bg-primary">
      <ChatPanel projectId={activeProjectId} projectName={activeProject?.name ?? ''} />
    </div>
  );
}