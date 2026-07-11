import { useUIStore } from '../../stores/uiStore';
import { useProjectStore } from '../../stores/projectStore';
import {
  Plus,
  FolderClosed,
  FolderOpen,
  FileCode2,
  FileText,
  Image,
  Trash2,
  ChevronRight,
  ChevronDown,
  Pencil,
  FolderPlus,
  FilePlus,
  Upload,
  MoreHorizontal,
  FileUp,
  AlertCircle,
} from 'lucide-react';
import { useState, useCallback, useRef, useId } from 'react';
import type { Project, Folder, ProjectFile } from '../../types';
import ContextMenu from '../workspace/ContextMenu';
import type { MenuItem } from '../workspace/ContextMenu';

export default function LeftSidebar() {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const activeView = useUIStore((s) => s.activeView);
  const activeProjectId = useUIStore((s) => s.activeProjectId);
  const setActiveProjectId = useUIStore((s) => s.setActiveProjectId);

  const projects = useProjectStore((s) => s.projects);
  const createProject = useProjectStore((s) => s.createProject);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const handleCreateProject = () => {
    if (newName.trim()) {
      const project = createProject(newName.trim(), newDescription.trim());
      setActiveProjectId(project.id);
      setNewName('');
      setNewDescription('');
      setCreating(false);
    }
  };

  if (!sidebarOpen) return null;

  return (
    <aside className="w-[var(--spacing-sidebar)] bg-sidebar-bg border-r border-sidebar-border flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-sidebar-border">
        <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider">
          {activeView === 'explorer' ? 'Projects' : activeView.charAt(0).toUpperCase() + activeView.slice(1)}
        </h2>
        <button
          onClick={() => setCreating(true)}
          className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-150 cursor-pointer"
          title="New Project"
          aria-label="New Project"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-y-auto py-1">
        {/* Create new project input */}
        {creating && (
          <div className="px-3 pb-1 pt-2 flex flex-col gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateProject();
                if (e.key === 'Escape') { setCreating(false); setNewName(''); setNewDescription(''); }
              }}
              placeholder="Project name..."
              className="w-full px-2.5 py-1.5 text-sm bg-bg-tertiary border border-border-default rounded-md text-text-primary placeholder-text-disabled focus:outline-none focus:border-accent-primary"
              autoFocus
            />
            <textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)..."
              rows={2}
              className="w-full resize-none px-2.5 py-1.5 text-xs bg-bg-tertiary border border-border-default rounded-md text-text-primary placeholder-text-disabled focus:outline-none focus:border-accent-primary"
            />
            <div className="flex gap-2">
              <button
                disabled={!newName.trim()}
                onClick={handleCreateProject}
                className="flex-1 rounded bg-accent-primary px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-primary/90 disabled:opacity-40 cursor-pointer"
              >
                Create
              </button>
              <button
                onClick={() => { setCreating(false); setNewName(''); setNewDescription(''); }}
                className="rounded bg-bg-tertiary px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {projects.length === 0 && !creating && (
          <div className="px-4 py-10 text-center">
            <FolderClosed size={24} className="mx-auto mb-2 text-text-disabled" />
            <p className="text-xs text-text-muted">No projects yet</p>
            <p className="text-xs text-text-disabled mt-1">Click + to create one</p>
          </div>
        )}

        {projects.map((project) => (
          <ProjectItem
            key={project.id}
            project={project}
            isActive={project.id === activeProjectId}
            onSelect={() => setActiveProjectId(project.id)}
          />
        ))}
      </div>
    </aside>
  );
}

/* ─── Project Item ─── */

function ProjectItem({
  project,
  isActive,
  onSelect,
}: {
  project: Project;
  isActive: boolean;
  onSelect: () => void;
}) {
  const folders = useProjectStore((s) => s.folders);
  const files = useProjectStore((s) => s.files);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const renameProject = useProjectStore((s) => s.renameProject);

  const projectFolders = folders[project.id] || [];
  const projectFiles = files[project.id] || [];

  const [expanded, setExpanded] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(project.name);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const itemRef = useRef<HTMLDivElement>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  };

  const contextItems: MenuItem[] = [
    {
      label: 'Rename',
      icon: <Pencil size={14} />,
      onClick: () => {
        setRenaming(true);
        setRenameValue(project.name);
      },
    },
    {
      label: 'Delete',
      icon: <Trash2 size={14} />,
      danger: true,
      onClick: () => deleteProject(project.id),
    },
  ];

  const handleRenameSubmit = () => {
    if (renameValue.trim() && renameValue.trim() !== project.name) {
      renameProject?.(project.id, renameValue.trim());
    }
    setRenaming(false);
  };

  return (
    <div>
      {/* Project header */}
      <div
        ref={itemRef}
        className={`
          group flex items-center gap-1.5 px-3 py-1.5 mx-1.5 rounded-md text-sm
          cursor-pointer transition-colors duration-150 select-none
          ${isActive
            ? 'bg-sidebar-active text-text-primary'
            : 'text-sidebar-text hover:bg-sidebar-hover'
          }
        `}
        onClick={() => {
          onSelect();
          setExpanded((e) => !e);
        }}
        onContextMenu={handleContextMenu}
      >
        <span className="shrink-0">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
        <span className="shrink-0">
          {expanded
            ? <FolderOpen size={15} className={isActive ? 'text-accent-primary' : 'text-text-muted'} />
            : <FolderClosed size={15} className={isActive ? 'text-accent-primary' : 'text-text-muted'} />
          }
        </span>

        {renaming ? (
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRenameSubmit();
              if (e.key === 'Escape') setRenaming(false);
            }}
            onBlur={handleRenameSubmit}
            className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="flex-1 truncate">{project.name}</span>
        )}

        {!renaming && (
          <span className="hidden group-hover:flex items-center gap-0.5 ml-auto">
            <button
              onClick={(e) => { e.stopPropagation(); handleContextMenu(e as any); }}
              className="p-0.5 rounded text-text-disabled hover:text-text-primary transition-colors cursor-pointer"
              title="More actions"
              aria-label="More actions"
            >
              <MoreHorizontal size={13} />
            </button>
          </span>
        )}
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="ml-1">
          <ProjectContent
            projectId={project.id}
            folders={projectFolders}
            files={projectFiles}
          />
        </div>
      )}

      {/* Context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={contextItems}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
}

/* ─── Project Content (folders + files) ─── */

function ProjectContent({
  projectId,
  folders,
  files,
}: {
  projectId: string;
  folders: Folder[];
  files: ProjectFile[];
}) {
  const createFolder = useProjectStore((s) => s.createFolder);
  const addFile = useProjectStore((s) => s.addFile);

  const [showNewFolder, setShowNewFolder] = useState(false);
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState<ProjectFile['fileType']>('v');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const rootFolders = folders.filter((f) => f.parentId === null);
  const rootFiles = files.filter((f) => f.folderId === null);

  const handleFileUpload = useCallback(async (uploadedFiles: FileList) => {
    const fileArray = Array.from(uploadedFiles);
    for (const file of fileArray) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      let fileType: ProjectFile['fileType'] = 'v';
      if (ext === 'sv' || ext === 'svh') fileType = 'sv';
      else if (ext === 'pdf') fileType = 'pdf';
      else if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) fileType = ext === 'png' ? 'png' : 'jpg';
      else fileType = 'v';

      // For code files, attempt to read as text
      let textContent: string | undefined;
      if (fileType === 'v' || fileType === 'sv') {
        try {
          textContent = await file.text();
        } catch { /* binary fallback */ }
      }

      addFile(projectId, {
        projectId,
        folderId: null,
        name: file.name,
        fileType,
        sizeBytes: file.size,
        textContent,
      });
    }
  }, [projectId, addFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  }, [handleFileUpload]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      createFolder(projectId, newFolderName.trim());
      setNewFolderName('');
      setShowNewFolder(false);
    }
  };

  const handleCreateFile = () => {
    if (newFileName.trim()) {
      const fullName = `${newFileName.trim()}.${newFileType}`;
      addFile(projectId, {
        projectId,
        folderId: null,
        name: fullName,
        fileType: newFileType,
        sizeBytes: 0,
      });
      setNewFileName('');
      setShowNewFile(false);
    }
  };

  const getFileIcon = (ft: string) => {
    if (ft === 'v' || ft === 'sv') return <FileCode2 size={14} className="text-accent-primary" />;
    if (ft === 'pdf') return <FileText size={14} className="text-warning" />;
    return <Image size={14} className="text-text-muted" />;
  };

  return (
    <div
      className={`ml-2 border-l border-sidebar-border ${dragOver ? 'bg-accent-primary/10' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".v,.sv,.svh,.pdf,.png,.jpg,.jpeg,.gif,.webp,.bmp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFileUpload(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Drag-over overlay */}
      {dragOver && (
        <div className="px-3 py-6 text-center">
          <FileUp size={20} className="mx-auto mb-1 text-accent-primary" />
          <p className="text-xs text-text-muted">Drop files to add to project</p>
        </div>
      )}
      {/* Empty state */}
      {rootFolders.length === 0 && rootFiles.length === 0 && !showNewFolder && !showNewFile && (
        <div className="px-3 py-3 text-center">
          <p className="text-xs text-text-disabled">Empty project</p>
          <div className="flex items-center justify-center gap-2 mt-2">
            <button
              onClick={() => setShowNewFolder(true)}
              className="flex items-center gap-1 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              <FolderPlus size={12} />
              Folder
            </button>
            <button
              onClick={() => setShowNewFile(true)}
              className="flex items-center gap-1 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              <FilePlus size={12} />
              File
            </button>
          </div>
        </div>
      )}

      {/* Action bar when there are items */}
      {(rootFolders.length > 0 || rootFiles.length > 0) && (
        <div className="flex items-center gap-1 px-2 py-1 border-b border-sidebar-border">
          <button
            onClick={() => setShowNewFolder(true)}
            className="flex items-center gap-1 px-2 py-0.5 text-xs text-text-muted hover:text-text-primary hover:bg-bg-hover rounded transition-colors cursor-pointer"
            title="New Folder"
          >
            <FolderPlus size={12} />
            Folder
          </button>
          <button
            onClick={() => setShowNewFile(true)}
            className="flex items-center gap-1 px-2 py-0.5 text-xs text-text-muted hover:text-text-primary hover:bg-bg-hover rounded transition-colors cursor-pointer"
            title="New File"
          >
            <FilePlus size={12} />
            File
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 px-2 py-0.5 text-xs text-text-muted hover:text-text-primary hover:bg-bg-hover rounded transition-colors cursor-pointer"
            title="Upload Files"
          >
            <Upload size={12} />
            Upload
          </button>
        </div>
      )}

      {/* Inline New Folder input */}
      {showNewFolder && (
        <div className="px-2 pt-1 pb-1">
          <div className="flex items-center gap-1.5 px-2 py-1 text-sm text-sidebar-text">
            <FolderClosed size={14} className="text-text-muted shrink-0" />
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
                if (e.key === 'Escape') { setShowNewFolder(false); setNewFolderName(''); }
              }}
              placeholder="folder name"
              className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none placeholder-text-disabled"
              autoFocus
            />
          </div>
        </div>
      )}

      {/* Inline New File input */}
      {showNewFile && (
        <div className="px-2 pt-1 pb-1">
          <div className="flex items-center gap-1.5 px-2 py-1 text-sm text-sidebar-text">
            <FileCode2 size={14} className="text-accent-primary shrink-0" />
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFile();
                if (e.key === 'Escape') { setShowNewFile(false); setNewFileName(''); }
              }}
              placeholder="file name"
              className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none placeholder-text-disabled"
              autoFocus
            />
            <span className="text-xs text-text-muted shrink-0">.</span>
            <select
              value={newFileType}
              onChange={(e) => setNewFileType(e.target.value as ProjectFile['fileType'])}
              className="text-xs bg-bg-tertiary border border-border-default rounded-sm text-text-primary outline-none focus:border-accent-primary py-0.5 px-1"
              onClick={(e) => e.stopPropagation()}
            >
              <option value="v">v</option>
              <option value="sv">sv</option>
              <option value="pdf">pdf</option>
              <option value="png">png</option>
              <option value="jpg">jpg</option>
            </select>
          </div>
        </div>
      )}

      {/* Root folders */}
      {rootFolders.map((folder) => (
        <FolderItem key={folder.id} folder={folder} allFolders={folders} allFiles={files} getFileIcon={getFileIcon} />
      ))}

      {/* Root files */}
      {rootFiles.map((file) => (
        <FileItem key={file.id} file={file} getFileIcon={getFileIcon} />
      ))}
    </div>
  );
}

/* ─── Folder Item ─── */

function FolderItem({
  folder,
  allFolders,
  allFiles,
  getFileIcon,
}: {
  folder: Folder;
  allFolders: Folder[];
  allFiles: ProjectFile[];
  getFileIcon: (ft: string) => React.ReactNode;
}) {
  const deleteFolder = useProjectStore((s) => s.deleteFolder);
  const renameFolder = useProjectStore((s) => s.renameFolder);
  const createFolder = useProjectStore((s) => s.createFolder);
  const addFile = useProjectStore((s) => s.addFile);

  const childFolders = allFolders.filter((f) => f.parentId === folder.id);
  const childFiles = allFiles.filter((f) => f.folderId === folder.id);

  const [expanded, setExpanded] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(folder.name);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState<ProjectFile['fileType']>('v');
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  };

  const contextItems: MenuItem[] = [
    {
      label: 'New Folder',
      icon: <FolderPlus size={14} />,
      onClick: () => setShowNewFolder(true),
    },
    {
      label: 'New File',
      icon: <FilePlus size={14} />,
      onClick: () => setShowNewFile(true),
    },
    { label: 'Rename', icon: <Pencil size={14} />, onClick: () => { setRenaming(true); setRenameValue(folder.name); } },
    {
      label: 'Delete',
      icon: <Trash2 size={14} />,
      danger: true,
      onClick: () => deleteFolder(folder.projectId, folder.id),
    },
  ];

  const handleRenameSubmit = () => {
    if (renameValue.trim() && renameValue.trim() !== folder.name) {
      renameFolder(folder.projectId, folder.id, renameValue.trim());
    }
    setRenaming(false);
  };

  const handleCreateChildFolder = () => {
    if (newFolderName.trim()) {
      createFolder(folder.projectId, newFolderName.trim(), folder.id);
      setNewFolderName('');
      setShowNewFolder(false);
      setExpanded(true);
    }
  };

  const handleCreateChildFile = () => {
    if (newFileName.trim()) {
      const fullName = `${newFileName.trim()}.${newFileType}`;
      addFile(folder.projectId, {
        projectId: folder.projectId,
        folderId: folder.id,
        name: fullName,
        fileType: newFileType,
        sizeBytes: 0,
      });
      setNewFileName('');
      setShowNewFile(false);
      setExpanded(true);
    }
  };

  return (
    <div>
      {/* Folder row */}
      <div
        className="group flex items-center gap-1.5 px-3 py-1 text-sm text-sidebar-text hover:bg-sidebar-hover rounded-md cursor-pointer transition-colors duration-150 select-none"
        onClick={() => setExpanded((e) => !e)}
        onContextMenu={handleContextMenu}
      >
        <span className="shrink-0">
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
        <FolderClosed size={14} className="text-text-muted shrink-0" />

        {renaming ? (
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRenameSubmit();
              if (e.key === 'Escape') setRenaming(false);
            }}
            onBlur={handleRenameSubmit}
            className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="flex-1 truncate">{folder.name}</span>
        )}

        {!renaming && (
          <span className="hidden group-hover:flex items-center gap-0.5 ml-auto">
            <button
              onClick={(e) => { e.stopPropagation(); setShowNewFolder(true); }}
              className="p-0.5 rounded text-text-disabled hover:text-text-primary transition-colors cursor-pointer"
              title="New Folder"
              aria-label="New Folder"
            >
              <FolderPlus size={12} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowNewFile(true); }}
              className="p-0.5 rounded text-text-disabled hover:text-text-primary transition-colors cursor-pointer"
              title="New File"
              aria-label="New File"
            >
              <FilePlus size={12} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleContextMenu(e as any); }}
              className="p-0.5 rounded text-text-disabled hover:text-text-primary transition-colors cursor-pointer"
              title="More"
              aria-label="More"
            >
              <MoreHorizontal size={12} />
            </button>
          </span>
        )}
      </div>

      {/* Expanded children */}
      {expanded && (
        <div className="ml-3 border-l border-sidebar-border">
          {/* Inline new folder within folder */}
          {showNewFolder && (
            <div className="px-2 pt-1 pb-0.5">
              <div className="flex items-center gap-1.5 px-2 py-1 text-sm text-sidebar-text">
                <FolderClosed size={14} className="text-text-muted shrink-0" />
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateChildFolder();
                    if (e.key === 'Escape') { setShowNewFolder(false); setNewFolderName(''); }
                  }}
                  placeholder="folder name"
                  className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none placeholder-text-disabled"
                  autoFocus
                />
              </div>
            </div>
          )}

          {/* Inline new file within folder */}
          {showNewFile && (
            <div className="px-2 pt-1 pb-0.5">
              <div className="flex items-center gap-1.5 px-2 py-1 text-sm text-sidebar-text">
                <FileCode2 size={14} className="text-accent-primary shrink-0" />
                <input
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateChildFile();
                    if (e.key === 'Escape') { setShowNewFile(false); setNewFileName(''); }
                  }}
                  placeholder="file name"
                  className="flex-1 min-w-0 px-1 py-0 text-sm bg-bg-tertiary border border-accent-primary rounded-sm text-text-primary outline-none placeholder-text-disabled"
                  autoFocus
                />
                <span className="text-xs text-text-muted shrink-0">.</span>
                <select
                  value={newFileType}
                  onChange={(e) => setNewFileType(e.target.value as ProjectFile['fileType'])}
                  className="text-xs bg-bg-tertiary border border-border-default rounded-sm text-text-primary outline-none focus:border-accent-primary py-0.5 px-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <option value="v">v</option>
                  <option value="sv">sv</option>
                  <option value="pdf">pdf</option>
                  <option value="png">png</option>
                  <option value="jpg">jpg</option>
                </select>
              </div>
            </div>
          )}

          {/* Nested folders */}
          {childFolders.map((cf) => (
            <FolderItem key={cf.id} folder={cf} allFolders={allFolders} allFiles={allFiles} getFileIcon={getFileIcon} />
          ))}

          {/* Files in folder */}
          {childFiles.map((file) => (
            <FileItem key={file.id} file={file} getFileIcon={getFileIcon} />
          ))}

          {/* Empty child state */}
          {childFolders.length === 0 && childFiles.length === 0 && !showNewFolder && !showNewFile && (
            <p className="px-3 py-1.5 text-xs text-text-disabled italic">Empty folder</p>
          )}
        </div>
      )}

      {/* Context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={contextItems}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
}

/* ─── File Item ─── */

function FileItem({
  file,
  getFileIcon,
}: {
  file: ProjectFile;
  getFileIcon: (ft: string) => React.ReactNode;
}) {
  const deleteFile = useProjectStore((s) => s.deleteFile);
  const openFile = useProjectStore((s) => s.openFile);

  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  };

  const contextItems: MenuItem[] = [
    {
      label: 'Open',
      icon: <FileCode2 size={14} />,
      onClick: () => openFile(file),
    },
    {
      label: 'Delete',
      icon: <Trash2 size={14} />,
      danger: true,
      onClick: () => deleteFile(file.projectId, file.id),
    },
  ];

  return (
    <div>
      <div
        className="group flex items-center gap-2 px-3 py-1 text-sm text-sidebar-text hover:bg-sidebar-hover rounded-md cursor-pointer transition-colors duration-150 select-none"
        onClick={() => openFile(file)}
        onContextMenu={handleContextMenu}
      >
        <span className="shrink-0 ml-3.5">{getFileIcon(file.fileType)}</span>
        <span className="flex-1 truncate">{file.name}</span>
        {!['v', 'sv'].includes(file.fileType) && file.sizeBytes > 0 && (
          <span className="text-xs text-text-disabled">{formatFileSize(file.sizeBytes)}</span>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); handleContextMenu(e as any); }}
          className="p-0.5 rounded text-text-disabled hover:text-text-primary opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
          title="Delete"
          aria-label="Delete file"
        >
          <Trash2 size={12} />
        </button>
      </div>

      {/* Context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={contextItems}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
}

/* ─── Helpers ─── */

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}