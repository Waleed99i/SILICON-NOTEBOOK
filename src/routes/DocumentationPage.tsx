import { FileJson } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';

export default function DocumentationPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <FileJson size={48} className="mx-auto mb-4 text-text-disabled" />
        <p className="text-base font-medium text-text-muted">Documentation</p>
        <p className="text-xs text-text-disabled mt-2 max-w-xs">
          Generate READMEs, module descriptions, and architecture summaries. Coming in a future update.
        </p>
      </div>
    </div>
  );
}