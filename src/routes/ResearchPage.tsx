import { Search } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';

export default function ResearchPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <Search size={48} className="mx-auto mb-4 text-text-disabled" />
        <p className="text-base font-medium text-text-muted">Research Workspace</p>
        <p className="text-xs text-text-disabled mt-2 max-w-xs">
          Summarize papers, datasheets, and extract key insights. Coming in a future update.
        </p>
      </div>
    </div>
  );
}