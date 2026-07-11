import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';
import { FolderClosed, Plus, Clock, FileCode2 } from 'lucide-react';
import { useState } from 'react';

export default function Home() {
  const projects = useProjectStore((s) => s.projects);
  const createProject = useProjectStore((s) => s.createProject);
  const setActiveProjectId = useUIStore((s) => s.setActiveProjectId);
  const setActiveView = useUIStore((s) => s.setActiveView);

  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');

  const handleCreate = () => {
    if (newName.trim()) {
      const p = createProject(newName.trim());
      setActiveProjectId(p.id);
      setActiveView('explorer');
      setNewName('');
      setShowNew(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 overflow-y-auto">
      <div className="max-w-lg w-full text-center">
        {/* Logo */}
        <div className="w-14 h-14 rounded-xl bg-accent-muted flex items-center justify-center mx-auto mb-4">
          <FileCode2 size={28} className="text-accent-primary" />
        </div>

        <h1 className="text-xl font-semibold text-text-primary mb-1">
          Silicon Notebook
        </h1>
        <p className="text-sm text-text-muted mb-8">
          AI-native engineering workspace for digital hardware design
        </p>

        {/* Quick actions */}
        <div className="flex items-center justify-center gap-3 mb-8">
          {!showNew ? (
            <button
              onClick={() => setShowNew(true)}
              className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white text-sm font-medium rounded-lg hover:bg-accent-hover transition-all duration-150 cursor-pointer active:scale-[0.97]"
            >
              <Plus size={16} />
              New Project
            </button>
          ) : (
            <div className="flex items-center gap-2 w-full max-w-xs">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate();
                  if (e.key === 'Escape') { setShowNew(false); setNewName(''); }
                }}
                placeholder="Project name..."
                className="flex-1 px-3 py-2 text-sm bg-bg-tertiary border border-border-default rounded-lg text-text-primary placeholder-text-disabled focus:outline-none focus:border-accent-primary"
                autoFocus
              />
              <button
                onClick={handleCreate}
                className="px-3 py-2 bg-accent-primary text-white text-sm font-medium rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
              >
                Create
              </button>
            </div>
          )}
        </div>

        {/* Recent projects */}
        {projects.length > 0 && (
          <div className="w-full">
            <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3 text-left">
              Recent Projects
            </h2>
            <div className="space-y-1">
              {projects.map((project) => (
                <button
                  key={project.id}
                  onClick={() => {
                    setActiveProjectId(project.id);
                    setActiveView('explorer');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg bg-bg-secondary border border-border-default hover:border-accent-primary hover:bg-accent-subtle transition-all duration-150 text-left cursor-pointer group"
                >
                  <FolderClosed size={18} className="text-text-muted shrink-0 group-hover:text-accent-primary transition-colors" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{project.name}</p>
                    {project.description && (
                      <p className="text-xs text-text-muted truncate">{project.description}</p>
                    )}
                  </div>
                  <Clock size={14} className="text-text-disabled shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {projects.length === 0 && !showNew && (
          <div className="py-8">
            <FolderClosed size={32} className="mx-auto mb-3 text-text-disabled" />
            <p className="text-sm text-text-muted">No projects yet</p>
            <p className="text-xs text-text-disabled mt-1">
              Create a project to get started with your hardware designs
            </p>
          </div>
        )}
      </div>
    </div>
  );
}