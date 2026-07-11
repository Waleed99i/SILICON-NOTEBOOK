import { BookOpen } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';

export default function NotebookPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);

  if (!activeProjectId) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center py-12">
          <BookOpen size={40} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">Select a project to use the Notebook</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <BookOpen size={48} className="mx-auto mb-4 text-text-disabled" />
        <p className="text-base font-medium text-text-muted">AI Notebook</p>
        <p className="text-xs text-text-disabled mt-2 max-w-xs">
          Cell-based notebook with markdown, code, and AI prompt cells. Coming in a future update.
        </p>
      </div>
    </div>
  );
}