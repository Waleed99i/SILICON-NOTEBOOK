/* ─── Silicon Notebook Type Definitions ─── */

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  projectId: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

export type FileType = 'v' | 'sv' | 'svh' | 'vcd' | 'pdf' | 'png' | 'jpg' | 'jpeg' | 'gif' | 'webp' | 'bmp';

export interface ProjectFile {
  id: string;
  projectId: string;
  folderId: string | null;
  name: string;
  fileType: FileType;
  content?: string;
  storagePath?: string;
  sizeBytes: number;
  createdAt: number;
  updatedAt: number;
}

export interface EditorTab {
  fileId: string;
  fileName: string;
  projectId: string;
  isDirty: boolean;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export type AIActionType =
  | 'explain'
  | 'add-comments'
  | 'generate-docs'
  | 'generate-testbench'
  | 'suggest-improvements';

export interface AIActionRequest {
  action: AIActionType;
  code: string;
  projectId: string;
  fileName: string;
}

export interface AIActionResponse {
  action: AIActionType;
  content: string;
  error?: string;
}

export type NavView =
  | 'explorer'
  | 'editor'
  | 'notebook'
  | 'reports'
  | 'research'
  | 'documentation'
  | 'learning'
  | 'timeline'
  | 'chat'
  | 'waveform';

export interface NavItem {
  id: NavView;
  label: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'explorer', label: 'Explorer', icon: 'FolderTree' },
  { id: 'editor', label: 'Editor', icon: 'Code2' },
  { id: 'notebook', label: 'Notebook', icon: 'BookOpen' },
  { id: 'reports', label: 'Reports', icon: 'FileText' },
  { id: 'research', label: 'Research', icon: 'Search' },
  { id: 'documentation', label: 'Documentation', icon: 'FileJson' },
  { id: 'learning', label: 'Learning', icon: 'GraduationCap' },
  { id: 'timeline', label: 'Timeline', icon: 'Clock' },
  { id: 'chat', label: 'AI Chat', icon: 'MessageSquare' },
  { id: 'waveform', label: 'Waveform', icon: 'Activity' },
];