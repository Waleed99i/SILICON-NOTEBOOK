import { Clock } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';

export default function TimelinePage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <Clock size={48} className="mx-auto mb-4 text-text-disabled" />
        <p className="text-base font-medium text-text-muted">Engineering Timeline</p>
        <p className="text-xs text-text-disabled mt-2 max-w-xs">
          Chronological record of every action in your workspace. Coming in a future update.
        </p>
      </div>
    </div>
  );
}