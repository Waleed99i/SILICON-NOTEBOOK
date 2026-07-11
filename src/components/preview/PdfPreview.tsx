import { useState, useCallback, useRef, useEffect } from 'react';
import type { ProjectFile } from '../../types';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCw, Loader2, AlertCircle, FileText } from 'lucide-react';

interface PdfPreviewProps {
  file: ProjectFile;
}

export default function PdfPreview({ file }: PdfPreviewProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [rotation, setRotation] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);
  const [pdfjs, setPdfjs] = useState<any>(null);

  // Dynamic import of pdfjs-dist
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
        if (!cancelled) setPdfjs(() => pdfjsLib);
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load PDF engine');
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load PDF document
  useEffect(() => {
    if (!pdfjs || !file.content) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        // Convert base64 or raw string to typed array
        let data: ArrayBuffer;
        if (file.content.startsWith('data:')) {
          // Data URL
          const res = await fetch(file.content);
          data = await res.arrayBuffer();
        } else {
          // Raw binary string content
          const binaryStr = atob(file.content);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          data = bytes.buffer;
        }

        const doc = await pdfjs.getDocument({ data }).promise;
        if (!cancelled) {
          pdfDocRef.current = doc;
          setNumPages(doc.numPages);
          setPageNumber(1);
          setLoading(false);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Failed to load PDF');
          setLoading(false);
        }
      }
    })();

    return () => { cancelled = true; };
  }, [pdfjs, file.content, file.id]);

  // Render current page
  useEffect(() => {
    if (!pdfDocRef.current || !canvasRef.current) return;

    const renderPage = async () => {
      if (renderTaskRef.current) {
        try { await renderTaskRef.current.cancel(); } catch {}
      }

      try {
        const page = await pdfDocRef.current.getPage(pageNumber);
        const viewport = page.getViewport({ scale, rotation });
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d')!;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const renderTask = page.render({
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
        renderTaskRef.current = null;
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('PDF render error:', err);
        }
      }
    };

    renderPage();
  }, [pageNumber, scale, rotation]);

  const goPrev = useCallback(() => {
    setPageNumber((p) => Math.max(1, p - 1));
  }, []);

  const goNext = useCallback(() => {
    setPageNumber((p) => Math.min(numPages ?? p, p + 1));
  }, [numPages]);

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(3, Math.round((s + 0.25) * 100) / 100));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((s) => Math.max(0.5, Math.round((s - 0.25) * 100) / 100));
  }, []);

  const rotate = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
  }, []);

  return (
    <div className="flex-1 flex flex-col bg-bg-primary overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-bg-secondary border-b border-border-default">
        <div className="flex items-center gap-1">
          <button
            onClick={zoomOut}
            disabled={scale <= 0.5}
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
            disabled={scale >= 3}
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
            title="Rotate clockwise"
            aria-label="Rotate clockwise"
          >
            <RotateCw size={15} />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={goPrev}
            disabled={pageNumber <= 1}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover disabled:opacity-40 transition-colors cursor-pointer"
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="text-xs text-text-muted min-w-[5rem] text-center tabular-nums">
            {numPages ? `${pageNumber} / ${numPages}` : '—'}
          </span>
          <button
            onClick={goNext}
            disabled={!!numPages && pageNumber >= numPages}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover disabled:opacity-40 transition-colors cursor-pointer"
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <span className="text-xs text-text-disabled">{file.name}</span>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-auto bg-[var(--color-editor-bg)] flex items-start justify-center p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center pt-20">
            <Loader2 size={28} className="text-accent-primary animate-spin mb-3" />
            <p className="text-sm text-text-muted">Loading PDF...</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center pt-20 max-w-sm text-center">
            <AlertCircle size={32} className="text-danger mb-3" />
            <p className="text-sm text-text-danger font-medium mb-1">Could not load PDF</p>
            <p className="text-xs text-text-muted">{error}</p>
          </div>
        )}

        {!file.content && !loading && (
          <div className="flex flex-col items-center justify-center pt-20">
            <FileText size={40} className="text-text-disabled mb-3" />
            <p className="text-sm text-text-muted">No PDF content available</p>
            <p className="text-xs text-text-disabled mt-1">Upload a .pdf file to view it here</p>
          </div>
        )}

        <canvas
          ref={canvasRef}
          className={`shadow-elevated rounded-sm ${loading || error ? 'hidden' : ''}`}
        />
      </div>
    </div>
  );
}