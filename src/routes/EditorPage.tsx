import { useMemo } from 'react';
import { useUIStore } from '../stores/uiStore';
import { useProjectStore } from '../stores/projectStore';
import MonacoEditor from '../components/editor/MonacoEditor';
import PreviewRenderer from '../components/preview/PreviewRenderer';
import { Code2, FolderOpen, FileCode2, X, File } from 'lucide-react';

const CODE_TYPES = new Set(['v', 'sv', 'svh']);
const IMAGE_TYPES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']);

function getFileIcon(fileType: string) {
  if (CODE_TYPES.has(fileType)) return <FileCode2 size={14} className="shrink-0 text-info" />;
  if (fileType === 'pdf') return <FileCode2 size={14} className="shrink-0 text-danger" />;
  if (IMAGE_TYPES.has(fileType)) return <FileCode2 size={14} className="shrink-0 text-success" />;
  return <File size={14} className="shrink-0 text-text-muted" />;
}

function isCodeFile(fileType: string | null): boolean {
  return fileType !== null && CODE_TYPES.has(fileType);
}

export default function EditorPage() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);
  const openTabs = useProjectStore((s) => s.openTabs);
  const activeTabId = useProjectStore((s) => s.activeTabId);
  const files = useProjectStore((s) => s.files);
  const setActiveView = useUIStore((s) => s.setActiveView);

  // Build a lookup of fileId → fileType
  const fileTypeMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const projectFiles of Object.values(files)) {
      for (const f of projectFiles) {
        map[f.id] = f.fileType;
      }
    }
    return map;
  }, [files]);

  if (!activeProjectId) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center py-12">
          <FolderOpen size={40} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">Select a project first</p>
          <button
            onClick={() => setActiveView('explorer')}
            className="mt-3 text-xs text-accent-primary hover:text-accent-hover cursor-pointer"
          >
            Open Explorer
          </button>
        </div>
      </div>
    );
  }

  if (openTabs.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center py-12">
          <Code2 size={40} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">No file open</p>
          <p className="text-xs text-text-disabled mt-1">
            Select a file from the sidebar to preview it here
          </p>
        </div>
      </div>
    );
  }

  const activeTab = openTabs.find((t) => t.fileId === activeTabId) ?? openTabs[openTabs.length - 1];
  const activeFileType = activeTab ? fileTypeMap[activeTab.fileId] : null;
  const showMonaco = isCodeFile(activeFileType);

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Tab bar */}
      <div className="flex items-center bg-bg-secondary border-b border-border-default overflow-x-auto shrink-0">
        {openTabs.map((tab) => {
          const tabFileType = fileTypeMap[tab.fileId] ?? '';
          const isActive = tab.fileId === (activeTabId ?? openTabs[0]?.fileId);
          const tabIsDirty = tab.isDirty;

          return (
            <div
              key={tab.fileId}
              className={`
                flex items-center gap-1.5 px-3 py-1.5 text-xs border-r border-border-default
                transition-colors duration-150 group cursor-pointer whitespace-nowrap select-none
                ${isActive
                  ? 'bg-bg-primary text-text-primary border-t-2 border-t-accent-primary pt-[5px]'
                  : 'bg-bg-secondary text-text-muted hover:text-text-secondary hover:bg-bg-hover'
                }
              `}
              onClick={() => useProjectStore.getState().setActiveTab(tab.fileId)}
            >
              {getFileIcon(tabFileType)}
              <span className="truncate max-w-[120px]">{tab.fileName}</span>
              {tabIsDirty && (
                <span className="w-2 h-2 rounded-full bg-warning shrink-0" />
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  useProjectStore.getState().closeTab(tab.fileId);
                }}
                className="ml-0.5 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-bg-active transition-all duration-150 cursor-pointer"
                aria-label={`Close ${tab.fileName}`}
              >
                <X size={10} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Editor / Preview content */}
      {activeTab ? (
        showMonaco ? (
          <MonacoEditor fileId={activeTab.fileId} />
        ) : (
          <PreviewRenderer fileId={activeTab.fileId} />
        )
      ) : (
        <div className="flex-1 bg-editor-bg flex items-center justify-center">
          <p className="text-sm text-text-disabled">Select a file to preview</p>
        </div>
      )}
    </div>
  );
}