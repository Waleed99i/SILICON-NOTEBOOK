import type { Project, Folder, ProjectFile, ChatMessage } from '../../types';
import type { StorageAdapter, StorageData } from './types';

/* ─── Helpers ─── */

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`sn_${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, data: unknown): void {
  try {
    localStorage.setItem(`sn_${key}`, JSON.stringify(data));
  } catch (e) {
    console.error(`[LocalStorageAdapter] Failed to save ${key}:`, e);
  }
}

const KEYS = {
  projects: 'projects',
  folders: 'folders',
  files: 'files',
  chat: 'chat',
  editor: 'editor',
} as const;

/**
 * LocalStorageAdapter — persists all data to the browser's localStorage.
 * Used as the default adapter when the user is not authenticated.
 */
export class LocalStorageAdapter implements StorageAdapter {
  async loadAllData(): Promise<StorageData | null> {
    return {
      projects: load<Project[]>(KEYS.projects, []),
      folders: load<Record<string, Folder[]>>(KEYS.folders, {}),
      files: load<Record<string, ProjectFile[]>>(KEYS.files, {}),
      chatMessages: load<Record<string, ChatMessage[]>>(KEYS.chat, {}),
    };
  }

  /* ─── Projects ─── */

  async saveProject(project: Project): Promise<void> {
    const projects = load<Project[]>(KEYS.projects, []);
    const idx = projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      projects[idx] = project;
    } else {
      projects.push(project);
    }
    save(KEYS.projects, projects);
  }

  async deleteProject(id: string): Promise<void> {
    const projects = load<Project[]>(KEYS.projects, []).filter((p) => p.id !== id);
    save(KEYS.projects, projects);

    // Clean up associated data
    const folders = load<Record<string, Folder[]>>(KEYS.folders, {});
    delete folders[id];
    save(KEYS.folders, folders);

    const files = load<Record<string, ProjectFile[]>>(KEYS.files, {});
    delete files[id];
    save(KEYS.files, files);

    const chat = load<Record<string, ChatMessage[]>>(KEYS.chat, {});
    delete chat[id];
    save(KEYS.chat, chat);
  }

  async renameProject(id: string, newName: string): Promise<void> {
    const projects = load<Project[]>(KEYS.projects, []);
    const idx = projects.findIndex((p) => p.id === id);
    if (idx >= 0) {
      projects[idx] = { ...projects[idx], name: newName, updatedAt: Date.now() };
      save(KEYS.projects, projects);
    }
  }

  /* ─── Folders ─── */

  async saveFolder(folder: Folder): Promise<void> {
    const folders = load<Record<string, Folder[]>>(KEYS.folders, {});
    const list = folders[folder.projectId] || [];
    const idx = list.findIndex((f) => f.id === folder.id);
    if (idx >= 0) {
      list[idx] = folder;
    } else {
      list.push(folder);
    }
    folders[folder.projectId] = list;
    save(KEYS.folders, folders);
  }

  async deleteFolder(_projectId: string, folderId: string): Promise<void> {
    const folders = load<Record<string, Folder[]>>(KEYS.folders, {});
    for (const pid of Object.keys(folders)) {
      folders[pid] = folders[pid].filter((f) => f.id !== folderId && f.parentId !== folderId);
    }
    save(KEYS.folders, folders);

    // Cascade: remove files in this folder
    const files = load<Record<string, ProjectFile[]>>(KEYS.files, {});
    for (const pid of Object.keys(files)) {
      files[pid] = files[pid].filter((f) => f.folderId !== folderId);
    }
    save(KEYS.files, files);
  }

  async renameFolder(_projectId: string, folderId: string, newName: string): Promise<void> {
    const folders = load<Record<string, Folder[]>>(KEYS.folders, {});
    for (const pid of Object.keys(folders)) {
      folders[pid] = folders[pid].map((f) =>
        f.id === folderId ? { ...f, name: newName } : f
      );
    }
    save(KEYS.folders, folders);
  }

  /* ─── Files ─── */

  async saveFile(file: ProjectFile): Promise<void> {
    const files = load<Record<string, ProjectFile[]>>(KEYS.files, {});
    const list = files[file.projectId] || [];
    const idx = list.findIndex((f) => f.id === file.id);
    if (idx >= 0) {
      list[idx] = file;
    } else {
      list.push(file);
    }
    files[file.projectId] = list;
    save(KEYS.files, files);
  }

  async deleteFile(projectId: string, fileId: string): Promise<void> {
    const files = load<Record<string, ProjectFile[]>>(KEYS.files, {});
    if (files[projectId]) {
      files[projectId] = files[projectId].filter((f) => f.id !== fileId);
    }
    save(KEYS.files, files);
  }

  async updateFileContent(fileId: string, content: string): Promise<void> {
    const files = load<Record<string, ProjectFile[]>>(KEYS.files, {});
    for (const pid of Object.keys(files)) {
      files[pid] = files[pid].map((f) =>
        f.id === fileId ? { ...f, content, updatedAt: Date.now() } : f
      );
    }
    save(KEYS.files, files);
  }

  /* ─── Chat ─── */

  async saveChatMessage(message: ChatMessage): Promise<void> {
    const chat = load<Record<string, ChatMessage[]>>(KEYS.chat, {});
    const list = chat[message.projectId] || [];
    list.push(message);
    chat[message.projectId] = list;
    save(KEYS.chat, chat);
  }

  async clearChat(projectId: string): Promise<void> {
    const chat = load<Record<string, ChatMessage[]>>(KEYS.chat, {});
    chat[projectId] = [];
    save(KEYS.chat, chat);
  }

  /* ─── Editor State (optional extension) ─── */

  async saveEditorState(state: {
    openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[];
    activeTabId: string | null;
    editorContent: Record<string, string>;
  }): Promise<void> {
    save(KEYS.editor, state);
  }

  async loadEditorState(): Promise<{
    openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[];
    activeTabId: string | null;
    editorContent: Record<string, string>;
  } | null> {
    return load<{
      openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[];
      activeTabId: string | null;
      editorContent: Record<string, string>;
    } | null>(KEYS.editor, null);
  }
}