import { supabase } from '../supabase';
import type { Project, Folder, ProjectFile, ChatMessage } from '../../types';
import type { StorageAdapter, StorageData } from './types';

/**
 * SupabaseAdapter — persists all data to Supabase PostgreSQL tables.
 * Used when the user is authenticated.
 */
export class SupabaseAdapter implements StorageAdapter {
  async loadAllData(): Promise<StorageData | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const [projectsRes, foldersRes, filesRes, chatRes] = await Promise.all([
      supabase.from('projects').select('*').eq('user_id', user.id),
      supabase.from('project_folders').select('*'),
      supabase.from('project_files').select('*'),
      supabase.from('chat_messages').select('*'),
    ]);

    const projects: Project[] = (projectsRes.data ?? []).map(mapDbProject);
    const folders: Record<string, Folder[]> = {};
    const files: Record<string, ProjectFile[]> = {};
    const chatMessages: Record<string, ChatMessage[]> = {};

    for (const f of foldersRes.data ?? []) {
      const folder = mapDbFolder(f);
      folders[folder.projectId] ??= [];
      folders[folder.projectId].push(folder);
    }

    for (const f of filesRes.data ?? []) {
      const file = mapDbFile(f);
      files[file.projectId] ??= [];
      files[file.projectId].push(file);
    }

    for (const m of chatRes.data ?? []) {
      const msg = mapDbMessage(m);
      chatMessages[msg.projectId] ??= [];
      chatMessages[msg.projectId].push(msg);
    }

    return { projects, folders, files, chatMessages };
  }

  /* ─── Projects ─── */

  async saveProject(project: Project): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const existing = await supabase.from('projects').select('id').eq('id', project.id).maybeSingle();
    if (existing.data) {
      await supabase.from('projects').update(mapProject(project)).eq('id', project.id);
    } else {
      await supabase.from('projects').insert({ ...mapProject(project), user_id: user.id });
    }
  }

  async deleteProject(id: string): Promise<void> {
    // CASCADE handles folders, files, and chat messages
    await supabase.from('projects').delete().eq('id', id);
  }

  async renameProject(id: string, newName: string): Promise<void> {
    await supabase.from('projects').update({ name: newName }).eq('id', id);
  }

  /* ─── Folders ─── */

  async saveFolder(folder: Folder): Promise<void> {
    const existing = await supabase.from('project_folders').select('id').eq('id', folder.id).maybeSingle();
    if (existing.data) {
      await supabase.from('project_folders').update(mapFolder(folder)).eq('id', folder.id);
    } else {
      await supabase.from('project_folders').insert(mapFolder(folder));
    }
  }

  async deleteFolder(_projectId: string, folderId: string): Promise<void> {
    await supabase.from('project_folders').delete().eq('id', folderId);
  }

  async renameFolder(_projectId: string, folderId: string, newName: string): Promise<void> {
    await supabase.from('project_folders').update({ name: newName }).eq('id', folderId);
  }

  /* ─── Files ─── */

  async saveFile(file: ProjectFile): Promise<void> {
    const existing = await supabase.from('project_files').select('id').eq('id', file.id).maybeSingle();
    if (existing.data) {
      await supabase.from('project_files').update(mapFile(file)).eq('id', file.id);
    } else {
      await supabase.from('project_files').insert(mapFile(file));
    }
  }

  async deleteFile(_projectId: string, fileId: string): Promise<void> {
    await supabase.from('project_files').delete().eq('id', fileId);
  }

  async updateFileContent(fileId: string, content: string): Promise<void> {
    await supabase.from('project_files').update({ content, updated_at: new Date().toISOString() }).eq('id', fileId);
  }

  /* ─── Chat ─── */

  async saveChatMessage(message: ChatMessage): Promise<void> {
    await supabase.from('chat_messages').insert(mapMessage(message));
  }

  async clearChat(projectId: string): Promise<void> {
    await supabase.from('chat_messages').delete().eq('project_id', projectId);
  }
}

/* ─── Mappers ─── */

interface DbProject {
  id: string; name: string; description: string | null;
  created_at: string; updated_at: string; user_id: string;
}

function mapDbProject(db: DbProject): Project {
  return {
    id: db.id,
    name: db.name,
    description: db.description ?? '',
    createdAt: new Date(db.created_at).getTime(),
    updatedAt: new Date(db.updated_at).getTime(),
  };
}

function mapProject(p: Project) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    created_at: new Date(p.createdAt).toISOString(),
    updated_at: new Date(p.updatedAt).toISOString(),
  };
}

interface DbFolder {
  id: string; project_id: string; name: string;
  parent_id: string | null; created_at: string;
}

function mapDbFolder(db: DbFolder): Folder {
  return {
    id: db.id,
    projectId: db.project_id,
    name: db.name,
    parentId: db.parent_id,
    createdAt: new Date(db.created_at).getTime(),
  };
}

function mapFolder(f: Folder) {
  return {
    id: f.id,
    project_id: f.projectId,
    name: f.name,
    parent_id: f.parentId,
    created_at: new Date(f.createdAt).toISOString(),
  };
}

interface DbFile {
  id: string; project_id: string; folder_id: string | null;
  name: string; file_type: string; content: string | null;
  storage_path: string | null; size_bytes: number;
  created_at: string; updated_at: string;
}

function mapDbFile(db: DbFile): ProjectFile {
  return {
    id: db.id,
    projectId: db.project_id,
    folderId: db.folder_id,
    name: db.name,
    fileType: db.file_type as ProjectFile['fileType'],
    content: db.content ?? undefined,
    storagePath: db.storage_path ?? undefined,
    sizeBytes: db.size_bytes,
    createdAt: new Date(db.created_at).getTime(),
    updatedAt: new Date(db.updated_at).getTime(),
  };
}

function mapFile(f: ProjectFile) {
  return {
    id: f.id,
    project_id: f.projectId,
    folder_id: f.folderId,
    name: f.name,
    file_type: f.fileType,
    content: f.content ?? null,
    storage_path: f.storagePath ?? null,
    size_bytes: f.sizeBytes,
    created_at: new Date(f.createdAt).toISOString(),
    updated_at: new Date(f.updatedAt).toISOString(),
  };
}

interface DbMessage {
  id: string; project_id: string; role: string;
  content: string; created_at: string;
}

function mapDbMessage(db: DbMessage): ChatMessage {
  return {
    id: db.id,
    projectId: db.project_id,
    role: db.role as 'user' | 'assistant',
    content: db.content,
    createdAt: new Date(db.created_at).getTime(),
  };
}

function mapMessage(m: ChatMessage) {
  return {
    id: m.id,
    project_id: m.projectId,
    role: m.role,
    content: m.content,
    created_at: new Date(m.createdAt).toISOString(),
  };
}