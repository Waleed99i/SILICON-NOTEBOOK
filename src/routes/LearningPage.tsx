import { GraduationCap } from 'lucide-react';
import { useUIStore } from '../stores/uiStore';

export default function LearningPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);

  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center py-12">
        <GraduationCap size={48} className="mx-auto mb-4 text-text-disabled" />
        <p className="text-base font-medium text-text-muted">Learning Mode</p>
        <p className="text-xs text-text-disabled mt-2 max-w-xs">
          Generate viva questions, quizzes, and concept explanations from your project. Coming in a future update.
        </p>
      </div>
    </div>
  );
}