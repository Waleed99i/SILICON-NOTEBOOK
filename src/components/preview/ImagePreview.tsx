import { useState, useCallback } from 'react';
import type { ProjectFile } from '../../types';
import { ImageIcon, ZoomIn, ZoomOut, RotateCw, Download, X, AlertCircle, Maximize2 } from 'lucide-react';

interface ImagePreviewProps {
  file: ProjectFile;
}

export default function ImagePreview({ file }: ImagePreviewProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [lightbox, setLightbox] = useState(false);

  const imageSrc = file.content
    ? file.content.startsWith('data:')
      ? file.content
      : `data:image/${file.fileType === 'png' ? 'png' : file.fileType === 'gif' ? 'gif' : file.fileType === 'webp' ? 'webp' : 'jpeg'};base64,${file.content}`
    : null;

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(5, Math.round((s + 0.5) * 10) / 10));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((s) => Math.max(0.25, Math.round((s - 0.5) * 10) / 10));
  }, []);

  const rotate = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
  }, []);

  const reset = useCallback(() => {
    setScale(1);
    setRotation(0);
  }, []);

  if (!imageSrc) {
    return (
      <div className="flex-1 flex items-center justify-center bg-bg-primary">
        <div className="text-center py-12">
          <ImageIcon size={40} className="mx-auto mb-3 text-text-disabled" />
          <p className="text-sm text-text-muted">No image data available</p>
          <p className="text-xs text-text-disabled mt-1">
            Upload an image file to preview it here
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Normal preview */}
      <div className="flex-1 flex flex-col bg-bg-primary overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-4 py-1.5 bg-bg-secondary border-b border-border-default">
          <div className="flex items-center gap-1">
            <button
              onClick={zoomOut}
              disabled={scale <= 0.25}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover disabled:opacity-40 transition-colors cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <span className="text-xs text-text-muted min-w-[3rem] text-center tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={zoomIn}
              disabled={scale >= 5}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover disabled:opacity-40 transition-colors cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
            <div className="w-px h-4 bg-border-default mx-2" />
            <button
              onClick={rotate}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
              title="Rotate"
              aria-label="Rotate"
            >
              <RotateCw size={15} />
            </button>
            <button
              onClick={reset}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer text-xs ml-1"
              title="Reset"
              aria-label="Reset view"
            >
              Reset
            </button>
          </div>

          <button
            onClick={() => setLightbox(true)}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
            title="Fullscreen"
            aria-label="View fullscreen"
          >
            <Maximize2 size={15} />
          </button>

          <span className="text-xs text-text-disabled">{file.name}</span>
        </div>

        {/* Image display */}
        <div className="flex-1 overflow-auto bg-[var(--color-editor-bg)] flex items-center justify-center p-6">
          <img
            src={imageSrc}
            alt={file.name}
            className="max-w-full max-h-full object-contain transition-transform duration-200 ease-out cursor-pointer"
            style={{
              transform: `scale(${scale}) rotate(${rotation}deg)`,
            }}
            onClick={() => setLightbox(true)}
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = 'none';
              const fallback = target.parentElement?.querySelector('.image-error-fallback');
              if (fallback) fallback.classList.remove('hidden');
            }}
          />
          <div className="image-error-fallback hidden flex-col items-center justify-center pt-20 text-center">
            <AlertCircle size={32} className="text-danger mb-3" />
            <p className="text-sm text-text-danger font-medium mb-1">Could not load image</p>
            <p className="text-xs text-text-muted">The image data may be corrupted or in an unsupported format</p>
          </div>
        </div>
      </div>

      {/* Lightbox overlay */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-8 animate-fadeIn"
          onClick={() => setLightbox(false)}
        >
          <button
            onClick={() => setLightbox(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-bg-tertiary/80 text-text-primary hover:bg-bg-tertiary transition-colors cursor-pointer z-10"
            aria-label="Close fullscreen"
          >
            <X size={20} />
          </button>

          <div className="relative w-full h-full flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={imageSrc}
              alt={file.name}
              className="max-w-[90vw] max-h-[90vh] object-contain transition-all duration-200"
              style={{
                transform: `scale(${scale}) rotate(${rotation}deg)`,
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}