import type { Project, Folder, ProjectFile, ChatMessage } from '../../types';

/**
 * StorageAdapter — abstract persistence interface.
 * Implementations can target localStorage (offline/default) or Supabase (cloud).
 */
export interface StorageAdapter {
  /** Load the full data set (used on app init or after auth change) */
  loadAllData(): Promise<StorageData | null>;

  /* ─── Projects ─── */
  saveProject(project: Project): Promise<void>;
  deleteProject(id: string): Promise<void>;
  renameProject(id: string, newName: string): Promise<void>;

  /* ─── Folders ─── */
  saveFolder(folder: Folder): Promise<void>;
  deleteFolder(projectId: string, folderId: string): Promise<void>;
  renameFolder(projectId: string, folderId: string, newName: string): Promise<void>;

  /* ─── Files ─── */
  saveFile(file: ProjectFile): Promise<void>;
  deleteFile(projectId: string, fileId: string): Promise<void>;
  updateFileContent(fileId: string, content: string): Promise<void>;

  /* ─── Chat ─── */
  saveChatMessage(message: ChatMessage): Promise<void>;
  clearChat(projectId: string): Promise<void>;

  /* ─── Editor (dirty tabs / content) — optional ─── */
  saveEditorState?(state: { openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[]; activeTabId: string | null; editorContent: Record<string, string> }): Promise<void>;
  loadEditorState?(): Promise<{ openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[]; activeTabId: string | null; editorContent: Record<string, string> } | null>;
}

export interface StorageData {
  projects: Project[];
  folders: Record<string, Folder[]>;
  files: Record<string, ProjectFile[]>;
  chatMessages: Record<string, ChatMessage[]>;
}

/** Sync direction for conflict resolution */
export type SyncDirection = 'local' | 'remote' | 'merge';