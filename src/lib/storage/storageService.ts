import type { User } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import type { Project, Folder, ProjectFile, ChatMessage } from '../../types';
import type { StorageAdapter, StorageData } from './types';
import { LocalStorageAdapter } from './localStorageAdapter';
import { SupabaseAdapter } from './supabaseAdapter';

type Listener = (user: User | null) => void;

/**
 * StorageService — the single entry-point for all persistence operations.
 *
 *   • While unauthenticated → delegates to LocalStorageAdapter
 *   • While authenticated   → delegates to SupabaseAdapter AND syncs
 *
 * Components should import `storageService` (the singleton instance) rather than
 * constructing their own, so auth state is shared across the app.
 */
export class StorageService {
  private local = new LocalStorageAdapter();
  private remote = new SupabaseAdapter();
  private currentUser: User | null = null;
  private authUnsubscribe: (() => void) | null = null;
  private listeners: Set<Listener> = new Set();

  constructor() {
    // Subscribe to Supabase auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      this.currentUser = session?.user ?? null;
      for (const cb of this.listeners) {
        cb(this.currentUser);
      }
    });
    this.authUnsubscribe = subscription?.unsubscribe?.bind(subscription) ?? (() => {});
  }

  /** The active adapter based on auth state */
  private get adapter(): StorageAdapter {
    return this.currentUser ? this.remote : this.local;
  }

  /** Whether the user is authenticated */
  get isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  /** Get the current user */
  get user(): User | null {
    return this.currentUser;
  }

  /** Listen for auth state changes */
  onAuthChange(callback: Listener): () => void {
    this.listeners.add(callback);
    // Immediately call with current state
    callback(this.currentUser);
    return () => {
      this.listeners.delete(callback);
    };
  }

  /** Clean up auth subscription */
  destroy(): void {
    this.authUnsubscribe?.();
    this.listeners.clear();
  }

  /**
   * Load all data from the active adapter.
   * On first auth, this migrates localStorage data up to Supabase.
   */
  async loadAllData(): Promise<StorageData> {
    const data = await this.adapter.loadAllData();

    // If the user just authenticated and has local data but no remote data,
    // migrate it automatically
    if (this.currentUser && data) {
      const remoteData = await this.remote.loadAllData();
      if (remoteData && remoteData.projects.length === 0 && data.projects.length > 0) {
        await this.migrateLocalToRemote(data);
      }
    }

    return data ?? { projects: [], folders: {}, files: {}, chatMessages: {} };
  }

  /**
   * Public sync-to-cloud: reads all local data then writes it to Supabase.
   * Can be called manually (e.g. from a "Sync to Cloud" button).
   */
  async syncToCloud(): Promise<void> {
    if (!this.currentUser) throw new Error('Not authenticated');
    const localData = await this.local.loadAllData();
    if (localData && localData.projects.length > 0) {
      await this.migrateLocalToRemote(localData);
    }
  }

  /** Migrate all localStorage data to Supabase */
  private async migrateLocalToRemote(data: StorageData): Promise<void> {
    const { projects, folders, files, chatMessages } = data;

    for (const project of projects) {
      await this.remote.saveProject(project);
    }

    for (const pid of Object.keys(folders)) {
      for (const folder of folders[pid]) {
        await this.remote.saveFolder(folder);
      }
    }

    for (const pid of Object.keys(files)) {
      for (const file of files[pid]) {
        await this.remote.saveFile(file);
      }
    }

    for (const pid of Object.keys(chatMessages)) {
      for (const msg of chatMessages[pid]) {
        await this.remote.saveChatMessage(msg);
      }
    }
  }

  /* ─── Projects ─── */
  async saveProject(project: Project): Promise<void> {
    await this.adapter.saveProject(project);
  }
  async deleteProject(id: string): Promise<void> {
    await this.adapter.deleteProject(id);
  }
  async renameProject(id: string, newName: string): Promise<void> {
    await this.adapter.renameProject(id, newName);
  }

  /* ─── Folders ─── */
  async saveFolder(folder: Folder): Promise<void> {
    await this.adapter.saveFolder(folder);
  }
  async deleteFolder(projectId: string, folderId: string): Promise<void> {
    await this.adapter.deleteFolder(projectId, folderId);
  }
  async renameFolder(projectId: string, folderId: string, newName: string): Promise<void> {
    await this.adapter.renameFolder(projectId, folderId, newName);
  }

  /* ─── Files ─── */
  async saveFile(file: ProjectFile): Promise<void> {
    await this.adapter.saveFile(file);
  }
  async deleteFile(projectId: string, fileId: string): Promise<void> {
    await this.adapter.deleteFile(projectId, fileId);
  }
  async updateFileContent(fileId: string, content: string): Promise<void> {
    await this.adapter.updateFileContent(fileId, content);
  }

  /* ─── Chat ─── */
  async saveChatMessage(message: ChatMessage): Promise<void> {
    await this.adapter.saveChatMessage(message);
  }
  async clearChat(projectId: string): Promise<void> {
    await this.adapter.clearChat(projectId);
  }

  /* ─── Editor State (optional) ─── */
  async saveEditorState(state: {
    openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[];
    activeTabId: string | null;
    editorContent: Record<string, string>;
  }): Promise<void> {
    await this.adapter.saveEditorState?.(state);
  }

  async loadEditorState(): Promise<{
    openTabs: { fileId: string; fileName: string; projectId: string; isDirty: boolean }[];
    activeTabId: string | null;
    editorContent: Record<string, string>;
  } | null> {
    return (await this.adapter.loadEditorState?.()) ?? null;
  }
}

/** Singleton instance — import this across the app */
export const storageService = new StorageService();