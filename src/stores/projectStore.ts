import { create } from 'zustand';
import type { Project, ProjectFile, Folder, EditorTab, ChatMessage } from '../types';
import { storageService } from '../lib/storage/storageService';

interface ProjectState {
  /* Data */
  projects: Project[];
  folders: Record<string, Folder[]>;  // projectId -> folders
  files: Record<string, ProjectFile[]>;  // projectId -> files
  chatMessages: Record<string, ChatMessage[]>;  // projectId -> messages

  /* Editor */
  openTabs: EditorTab[];
  activeTabId: string | null;
  editorContent: Record<string, string>;  // fileId -> content

  /* State */
  isLoading: boolean;
  isHydrated: boolean;

  /* Auth-aware project actions */
  createProject: (name: string, description?: string) => Project;
  deleteProject: (id: string) => void;
  renameProject: (id: string, newName: string) => void;

  /* Folder actions */
  createFolder: (projectId: string, name: string, parentId?: string | null) => Folder;
  deleteFolder: (projectId: string, folderId: string) => void;
  renameFolder: (projectId: string, folderId: string, newName: string) => void;

  /* File actions */
  addFile: (projectId: string, file: Omit<ProjectFile, 'id' | 'createdAt' | 'updatedAt'>) => ProjectFile;
  deleteFile: (projectId: string, fileId: string) => void;
  updateFileContent: (fileId: string, content: string) => void;

  /* Editor actions */
  openFile: (file: ProjectFile) => void;
  closeTab: (fileId: string) => void;
  setActiveTab: (fileId: string) => void;
  setEditorContent: (fileId: string, content: string) => void;

  /* Chat actions */
  getChatMessages: (projectId: string) => ChatMessage[];
  addChatMessage: (projectId: string, message: Omit<ChatMessage, 'id' | 'createdAt'>) => void;
  clearChat: (projectId: string) => void;

  /* Persistence */
  initialize: () => Promise<void>;
  saveEditorState: () => Promise<void>;
  persistAll: () => Promise<void>;
}

function generateId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  /* ─── Initial State ─── */
  projects: [],
  folders: {},
  files: {},
  chatMessages: {},
  openTabs: [],
  activeTabId: null,
  editorContent: {},
  isLoading: true,
  isHydrated: false,

  /* ─── Persistence ─── */

  initialize: async () => {
    set({ isLoading: true });
    try {
      const data = await storageService.loadAllData();
      if (data) {
        set({
          projects: data.projects,
          folders: data.folders,
          files: data.files,
          chatMessages: data.chatMessages,
        });
      }
    } catch (e) {
      console.error('[projectStore] Failed to load data:', e);
    } finally {
      set({ isLoading: false, isHydrated: true });
    }

    // Listen for auth changes → reload data
    storageService.onAuthChange(async () => {
      const data = await storageService.loadAllData();
      if (data) {
        set({
          projects: data.projects,
          folders: data.folders,
          files: data.files,
          chatMessages: data.chatMessages,
        });
      }
    });
  },

  saveEditorState: async () => {
    const { openTabs, activeTabId, editorContent } = get();
    await storageService.saveEditorState?.({ openTabs, activeTabId, editorContent });
  },

  persistAll: async () => {
    const { projects, folders, files, chatMessages } = get();
    // Full-cycle persist: write each entity through the active adapter
    for (const p of projects) await storageService.saveProject(p);
    for (const pid of Object.keys(folders)) {
      for (const f of folders[pid]) await storageService.saveFolder(f);
    }
    for (const pid of Object.keys(files)) {
      for (const f of files[pid]) await storageService.saveFile(f);
    }
    for (const pid of Object.keys(chatMessages)) {
      for (const m of chatMessages[pid]) await storageService.saveChatMessage(m);
    }
  },

  /* ─── Project Actions ─── */

  createProject: (name, description = '') => {
    const project: Project = {
      id: generateId(),
      name,
      description,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    set((s) => ({
      projects: [...s.projects, project],
      folders: { ...s.folders, [project.id]: [] },
      files: { ...s.files, [project.id]: [] },
      chatMessages: { ...s.chatMessages, [project.id]: [] },
    }));
    storageService.saveProject(project);
    return project;
  },

  deleteProject: (id) => {
    set((s) => {
      const { [id]: _folders, ...restFolders } = s.folders;
      const { [id]: _files, ...restFiles } = s.files;
      const { [id]: _chats, ...restChats } = s.chatMessages;
      return {
        projects: s.projects.filter((p) => p.id !== id),
        folders: restFolders,
        files: restFiles,
        chatMessages: restChats,
        openTabs: s.openTabs.filter((t) => t.projectId !== id),
        activeTabId: s.activeTabId,
      };
    });
    storageService.deleteProject(id);
  },

  renameProject: (id, newName) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === id ? { ...p, name: newName, updatedAt: Date.now() } : p
      ),
    }));
    storageService.renameProject?.(id, newName);
  },

  /* ─── Folder Actions ─── */

  createFolder: (projectId, name, parentId = null) => {
    const folder: Folder = {
      id: generateId(),
      projectId,
      name,
      parentId,
      createdAt: Date.now(),
    };
    set((s) => ({
      folders: {
        ...s.folders,
        [projectId]: [...(s.folders[projectId] || []), folder],
      },
    }));
    storageService.saveFolder(folder);
    return folder;
  },

  deleteFolder: (projectId, folderId) => {
    set((s) => ({
      folders: {
        ...s.folders,
        [projectId]: (s.folders[projectId] || []).filter((f) => f.id !== folderId),
      },
      files: {
        ...s.files,
        [projectId]: (s.files[projectId] || []).filter((f) => f.folderId !== folderId),
      },
    }));
    storageService.deleteFolder(projectId, folderId);
  },

  renameFolder: (projectId, folderId, newName) => {
    set((s) => ({
      folders: {
        ...s.folders,
        [projectId]: (s.folders[projectId] || []).map((f) =>
          f.id === folderId ? { ...f, name: newName } : f
        ),
      },
    }));
    storageService.renameFolder(projectId, folderId, newName);
  },

  /* ─── File Actions ─── */

  addFile: (projectId, file) => {
    const newFile: ProjectFile = {
      ...file,
      id: generateId(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    set((s) => ({
      files: {
        ...s.files,
        [projectId]: [...(s.files[projectId] || []), newFile],
      },
    }));
    storageService.saveFile(newFile);
    return newFile;
  },

  deleteFile: (projectId, fileId) => {
    set((s) => ({
      files: {
        ...s.files,
        [projectId]: (s.files[projectId] || []).filter((f) => f.id !== fileId),
      },
      openTabs: s.openTabs.filter((t) => t.fileId !== fileId),
      activeTabId: s.activeTabId === fileId ? null : s.activeTabId,
    }));
    storageService.deleteFile(projectId, fileId);
  },

  updateFileContent: (fileId, content) => {
    set((s) => ({
      files: Object.fromEntries(
        Object.entries(s.files).map(([pid, pfiles]) => [
          pid,
          pfiles.map((f) =>
            f.id === fileId ? { ...f, content, updatedAt: Date.now() } : f
          ),
        ])
      ),
      editorContent: { ...s.editorContent, [fileId]: content },
    }));
    storageService.updateFileContent(fileId, content);
  },

  /* ─── Editor Actions ─── */

  openFile: (file) => {
    set((s) => {
      const exists = s.openTabs.some((t) => t.fileId === file.id);
      if (exists) {
        return { activeTabId: file.id };
      }
      return {
        openTabs: [
          ...s.openTabs,
          {
            fileId: file.id,
            fileName: file.name,
            projectId: file.projectId,
            isDirty: false,
          },
        ],
        activeTabId: file.id,
        editorContent: {
          ...s.editorContent,
          [file.id]: file.content || '',
        },
      };
    });
  },

  closeTab: (fileId) => {
    set((s) => {
      const tabs = s.openTabs.filter((t) => t.fileId !== fileId);
      const newActive = s.activeTabId === fileId
        ? (tabs[tabs.length - 1]?.fileId ?? null)
        : s.activeTabId;
      return { openTabs: tabs, activeTabId: newActive };
    });
  },

  setActiveTab: (fileId) => set({ activeTabId: fileId }),

  setEditorContent: (fileId, content) => {
    set((s) => ({
      editorContent: { ...s.editorContent, [fileId]: content },
      openTabs: s.openTabs.map((t) =>
        t.fileId === fileId ? { ...t, isDirty: true } : t
      ),
    }));
  },

  /* ─── Chat Actions ─── */

  getChatMessages: (projectId) => {
    return get().chatMessages[projectId] || [];
  },

  addChatMessage: (projectId, message) => {
    const msg: ChatMessage = {
      ...message,
      id: generateId(),
      createdAt: Date.now(),
    };
    set((s) => ({
      chatMessages: {
        ...s.chatMessages,
        [projectId]: [...(s.chatMessages[projectId] || []), msg],
      },
    }));
    storageService.saveChatMessage(msg);
  },

  clearChat: (projectId) => {
    set((s) => ({
      chatMessages: { ...s.chatMessages, [projectId]: [] },
    }));
    storageService.clearChat(projectId);
  },
}));