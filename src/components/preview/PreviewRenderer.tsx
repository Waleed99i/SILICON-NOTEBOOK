import { useProjectStore } from '../../stores/projectStore';
import type { ProjectFile } from '../../types';
import CodePreview from './CodePreview';
import PdfPreview from './PdfPreview';
import ImagePreview from './ImagePreview';
import { FileCode2, FileText, ImageIcon, AlertCircle } from 'lucide-react';

const CODE_TYPES = new Set(['v', 'sv', 'svh']);
const IMAGE_TYPES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']);
const PDF_TYPE = 'pdf';

function getPreviewComponent(file: ProjectFile) {
  const ft = file.fileType;
  if (CODE_TYPES.has(ft)) return 'code';
  if (ft === PDF_TYPE) return 'pdf';
  if (IMAGE_TYPES.has(ft)) return 'image';
  return 'unknown';
}

interface PreviewRendererProps {
  fileId: string;
}

export default function PreviewRenderer({ fileId }: PreviewRendererProps) {
  const files = useProjectStore((s) => s.files);
  const editorContent = useProjectStore((s) => s.editorContent[fileId]);
  const openTabs = useProjectStore((s) => s.openTabs);

  // Find which project has this file
  const fileEntry = Object.entries(files).reduce<ProjectFile | null>((found, [, projectFiles]) => {
    if (found) return found;
    return projectFiles.find((f) => f.id === fileId) ?? null;
  }, null);

  if (!fileEntry) {
    return (
      <div className="flex-1 flex items-center justify-center bg-bg-primary">
        <div className="text-center py-12">
          <AlertCircle size={32} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">File not found</p>
        </div>
      </div>
    );
  }

  const previewType = getPreviewComponent(fileEntry);

  switch (previewType) {
    case 'code':
      return <CodePreview file={fileEntry} />;
    case 'pdf':
      return <PdfPreview file={fileEntry} />;
    case 'image':
      return <ImagePreview file={fileEntry} />;
    default: {
      const tab = openTabs.find((t) => t.fileId === fileId);
      const ext = fileEntry.name.split('.').pop()?.toLowerCase() ?? 'unknown';
      return (
        <div className="flex-1 flex items-center justify-center bg-bg-primary">
          <div className="text-center py-12 max-w-xs">
            <FileCode2 size={32} className="mx-auto mb-3 text-text-disabled" />
            <p className="text-sm text-text-muted">Unsupported file type</p>
            <p className="text-xs text-text-disabled mt-1">
              .{ext} files cannot be previewed yet
            </p>
          </div>
        </div>
      );
    }
  }
}