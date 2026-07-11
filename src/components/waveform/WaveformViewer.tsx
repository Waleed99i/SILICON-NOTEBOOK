/* ─── Interactive SVG-Based Waveform Viewer ─── */

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import type { VCDData, VCDChange } from './types';
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Grid3X3, MousePointer2, Activity, Brain } from 'lucide-react';
import WaveformQAPanel from './WaveformQAPanel';

interface WaveformViewerProps {
  vcdData: VCDData;
  selectedSignals: string[];
}

const SIGNAL_HEIGHT = 28;
const SIGNAL_LABEL_WIDTH = 180;
const RULER_HEIGHT = 28;
const MIN_PIXELS_PER_UNIT = 0.02;
const MAX_PIXELS_PER_UNIT = 20;
const SCROLL_STEP = 0.15;

// Color scheme for waveform rendering
const WAVE_COLORS = [
  '#60a5fa', '#34d399', '#f472b6', '#a78bfa', '#fbbf24',
  '#f87171', '#2dd4bf', '#fb923c', '#818cf8', '#e879f9',
];

export default function WaveformViewer({ vcdData, selectedSignals }: WaveformViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // View state
  const [pixelsPerUnit, setPixelsPerUnit] = useState(0.5);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [cursorTime, setCursorTime] = useState<number | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState(0);
  const [hoveredSignal, setHoveredSignal] = useState<string | null>(null);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);

  const totalTime = vcdData.maxTime - vcdData.minTime || 1;
  const totalWidth = totalTime * pixelsPerUnit;

  // Get signal display order from selected signals
  const selectedSignalInfo = useMemo(() => {
    return selectedSignals
      .map((id) => vcdData.signals.get(id))
      .filter((s): s is NonNullable<typeof s> => s !== undefined);
  }, [selectedSignals, vcdData.signals]);

  // Compute viewport dimensions
  const [viewportWidth, setViewportWidth] = useState(800);
  const viewportHeight = selectedSignalInfo.length * SIGNAL_HEIGHT + RULER_HEIGHT;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportWidth(entry.contentRect.width);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Visible time range
  const visibleDuration = viewportWidth / pixelsPerUnit;
  const visibleStart = scrollOffset;
  const visibleEnd = scrollOffset + visibleDuration;

  // Grid line intervals (adaptive)
  const gridInterval = useMemo(() => {
    const targetLines = 10;
    const raw = visibleDuration / targetLines;
    // Snap to nice numbers: 1, 2, 5, 10, 20, 50, 100, etc.
    const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    const residual = raw / magnitude;
    let snap: number;
    if (residual < 1.5) snap = magnitude;
    else if (residual < 3.5) snap = 2 * magnitude;
    else if (residual < 7.5) snap = 5 * magnitude;
    else snap = 10 * magnitude;
    return snap;
  }, [visibleDuration]);

  // Render a single signal's waveform as SVG path
  const renderSignalWave = useCallback(
    (signalId: string, y: number, color: string) => {
      const signal = vcdData.signals.get(signalId);
      if (!signal) return null;

      const changes = vcdData.changes.filter((c) => c.signalId === signalId);
      if (changes.length === 0) {
        // No changes — draw a flat line at 0
        const x0 = 0;
        const x1 = totalWidth;
        return (
          <line
            key={`${signalId}-flat`}
            x1={x0}
            y1={y}
            x2={x1}
            y2={y}
            stroke={color}
            strokeWidth={1.5}
          />
        );
      }

      // Build path segments within visible range
      const segments: JSX.Element[] = [];
      const orderedChanges = [...changes].sort((a, b) => a.time - b.time);
      const localMinTime = vcdData.minTime;

      // Determine the starting value before visible range
      let currentValue = '0';
      for (const c of orderedChanges) {
        if (c.time <= visibleStart) {
          currentValue = normalizeValue(c.value, signal.width);
        } else {
          break;
        }
      }

      // Draw from visibleStart to the first change in range
      const firstChangeInRange = orderedChanges.find((c) => c.time >= visibleStart && c.time <= visibleEnd);
      const lastChangeInRange = [...orderedChanges].reverse().find((c) => c.time >= visibleStart && c.time <= visibleEnd);
      const initialValueY = valueToY(currentValue, y, signal.width);

      // Build path segments
      let prevTime = Math.max(visibleStart, localMinTime);
      let prevValue = currentValue;

      for (const change of orderedChanges) {
        if (change.time < visibleStart) {
          prevValue = normalizeValue(change.value, signal.width);
          prevTime = change.time;
          continue;
        }
        if (change.time > visibleEnd) break;

        const xPrev = (prevTime - localMinTime) * pixelsPerUnit;
        const xCurr = (change.time - localMinTime) * pixelsPerUnit;
        const yPrev = valueToY(prevValue, y, signal.width);
        const yCurr = valueToY(normalizeValue(change.value, signal.width), y, signal.width);

        // Only draw if visible
        if (xCurr >= 0 || xPrev <= viewportWidth) {
          // Horizontal segment
          segments.push(
            <line
              key={`${signalId}-h-${change.time}`}
              x1={Math.max(xPrev, 0)}
              y1={yPrev}
              x2={xCurr}
              y2={yPrev}
              stroke={color}
              strokeWidth={1.5}
            />
          );
          // Vertical transition
          if (yPrev !== yCurr) {
            segments.push(
              <line
                key={`${signalId}-v-${change.time}`}
                x1={xCurr}
                y1={yPrev}
                x2={xCurr}
                y2={yCurr}
                stroke={color}
                strokeWidth={1.5}
              />
            );
          }
        }

        prevValue = normalizeValue(change.value, signal.width);
        prevTime = change.time;
      }

      // Draw to end of visible range
      const xEnd = Math.min(totalWidth, (visibleEnd - localMinTime) * pixelsPerUnit);
      const yEnd = valueToY(prevValue, y, signal.width);
      segments.push(
        <line
          key={`${signalId}-end`}
          x1={(prevTime - localMinTime) * pixelsPerUnit}
          y1={yEnd}
          x2={xEnd}
          y2={yEnd}
          stroke={color}
          strokeWidth={1.5}
        />
      );

      // For multi-bit signals, draw a bus line (thicker with slashes)
      if (signal.width > 1) {
        // Draw a thick bus line with a pair of parallel lines
        return (
          <g key={signalId}>
            {segments}
            {/* Bus indicator: thicker region */}
            {(totalWidth > 0) && (
              <line
                x1={(changes[0]?.time ?? localMinTime - localMinTime) * pixelsPerUnit}
                y1={y - 2}
                x2={Math.min(totalWidth, (visibleEnd - localMinTime) * pixelsPerUnit)}
                y2={y - 2}
                stroke={color}
                strokeWidth={0.5}
                opacity={0.4}
              />
            )}
          </g>
        );
      }

      return <g key={signalId}>{segments}</g>;
    },
    [vcdData, pixelsPerUnit, visibleStart, visibleEnd, totalWidth, viewportWidth]
  );

  // Zoom handling
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.15 : 0.15;
      const zoomFactor = 1 + delta;
      const newPpu = Math.max(MIN_PIXELS_PER_UNIT, Math.min(MAX_PIXELS_PER_UNIT, pixelsPerUnit * zoomFactor));

      // Zoom towards cursor position
      const mouseX = e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left;
      const timeAtMouse = scrollOffset + mouseX / pixelsPerUnit;
      const newScrollOffset = timeAtMouse - mouseX / newPpu;

      setPixelsPerUnit(newPpu);
      setScrollOffset(Math.max(0, newScrollOffset));
    },
    [pixelsPerUnit, scrollOffset]
  );

  // Pan with mouse drag
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button === 0) {
        setIsDragging(true);
        setDragStart(e.clientX);
      }
    },
    []
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (isDragging) {
        const dx = e.clientX - dragStart;
        const timeDelta = dx / pixelsPerUnit;
        setScrollOffset(Math.max(0, scrollOffset - timeDelta));
        setDragStart(e.clientX);
      } else if (cursorTime !== null) {
        // Update cursor time on hover
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = e.clientX - rect.left;
        const time = scrollOffset + x / pixelsPerUnit;
        setCursorTime(Math.round(time));
      }
    },
    [isDragging, dragStart, pixelsPerUnit, scrollOffset, cursorTime]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleWaveformClick = useCallback(
    (e: React.MouseEvent) => {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = e.clientX - rect.left;
      const time = scrollOffset + x / pixelsPerUnit;
      setCursorTime(cursorTime === Math.round(time) ? null : Math.round(time));
    },
    [scrollOffset, pixelsPerUnit, cursorTime]
  );

  // Get value under cursor for each signal
  const cursorValues = useMemo(() => {
    if (cursorTime === null) return null;
    const values = new Map<string, string>();
    for (const sig of selectedSignalInfo) {
      let value = '0';
      for (const c of vcdData.changes) {
        if (c.signalId === sig.id && c.time <= cursorTime) {
          value = c.value;
        } else if (c.time > cursorTime) {
          break;
        }
      }
      values.set(sig.id, formatValue(value, sig.width));
    }
    return values;
  }, [cursorTime, selectedSignalInfo, vcdData.changes]);

  return (
    <div className="flex flex-col h-full bg-editor-bg select-none">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border-default bg-bg-secondary">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-text-muted font-medium mr-2">
            <Activity size={14} className="inline mr-1" />
            Waveform
          </span>
          <button
            onClick={() => setPixelsPerUnit((p) => Math.max(MIN_PIXELS_PER_UNIT, p * 0.67))}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut size={14} />
          </button>
          <button
            onClick={() => setPixelsPerUnit((p) => Math.min(MAX_PIXELS_PER_UNIT, p * 1.5))}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn size={14} />
          </button>
          <span className="text-[10px] text-text-disabled ml-1">
            {Math.round(visibleDuration)} {vcdData.timescaleUnit}
          </span>
          <div className="w-px h-4 bg-border-default mx-1.5" />
          <button
            onClick={() => setScrollOffset(Math.max(0, scrollOffset - visibleDuration * SCROLL_STEP))}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
            title="Scroll Left"
            aria-label="Scroll Left"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={() => setScrollOffset(Math.min(totalWidth / pixelsPerUnit - visibleDuration, scrollOffset + visibleDuration * SCROLL_STEP))}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
            title="Scroll Right"
            aria-label="Scroll Right"
          >
            <ChevronRight size={14} />
          </button>
          <button
            onClick={() => {
              setScrollOffset(0);
              setPixelsPerUnit(0.5);
            }}
            className="px-2 py-0.5 text-[10px] text-text-muted hover:text-text-primary hover:bg-bg-hover rounded transition-colors cursor-pointer"
            title="Fit to View"
          >
            Fit
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`p-1 rounded transition-colors cursor-pointer ${
              showGrid ? 'text-accent-primary bg-accent-muted/20' : 'text-text-muted hover:text-text-primary hover:bg-bg-hover'
            }`}
            title="Toggle Grid"
            aria-label="Toggle Grid"
          >
            <Grid3X3 size={14} />
          </button>
          <div className="w-px h-4 bg-border-default mx-1" />
          <button
            onClick={() => setAiPanelOpen(!aiPanelOpen)}
            className={`p-1 rounded transition-colors cursor-pointer ${
              aiPanelOpen ? 'text-accent-primary bg-accent-muted/20' : 'text-text-muted hover:text-accent-primary hover:bg-accent-muted/10'
            }`}
            title="Ask AI about waveforms"
            aria-label="Ask AI about waveforms"
          >
            <Brain size={14} />
          </button>
          <span className="text-[10px] text-text-disabled">
            {vcdData.timescale}
          </span>
        </div>
      </div>

      {/* Main content area with optional AI panel */}
      <div className="flex flex-1 overflow-hidden">
        {/* Waveform canvas */}
        <div
          ref={containerRef}
          className="flex-1 overflow-hidden relative"
          onWheel={handleWheel}
        >
          {selectedSignalInfo.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center py-12">
                <Activity size={32} className="mx-auto mb-2 text-text-disabled" />
                <p className="text-sm text-text-muted">No signals selected</p>
                <p className="text-xs text-text-disabled mt-1">
                  Select signals from the tree to view waveforms
                </p>
              </div>
            </div>
          ) : (
            <div className="flex h-full">
              {/* Signal labels panel (fixed) */}
              <div
                className="shrink-0 overflow-hidden border-r border-border-default bg-bg-primary z-10"
                style={{ width: SIGNAL_LABEL_WIDTH }}
              >
                {/* Ruler label placeholder */}
                <div
                  className="border-b border-border-default bg-bg-secondary flex items-center px-3"
                  style={{ height: RULER_HEIGHT }}
                >
                  <span className="text-[10px] text-text-disabled uppercase tracking-wider font-medium">
                    Signal
                  </span>
                </div>
                {/* Signal labels */}
                <div style={{ height: viewportHeight - RULER_HEIGHT, overflow: 'hidden' }}>
                  {selectedSignalInfo.map((sig, i) => (
                    <div
                      key={sig.id}
                      className="flex items-center px-3 border-b border-border-default/50 text-xs text-text-secondary hover:bg-bg-hover transition-colors"
                      style={{ height: SIGNAL_HEIGHT }}
                      onMouseEnter={() => setHoveredSignal(sig.id)}
                      onMouseLeave={() => setHoveredSignal(null)}
                      title={sig.name}
                    >
                      <span className="truncate">{sig.name.split('.').pop()}</span>
                      <span className="ml-auto text-[10px] text-text-disabled">
                        {sig.width > 1 ? `[${sig.width}:0]` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Waveform canvas (scrollable) */}
              <div
                className="flex-1 overflow-hidden relative"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onClick={handleWaveformClick}
              >
                <svg
                  ref={svgRef}
                  width={Math.max(viewportWidth, totalWidth)}
                  height={viewportHeight}
                  className="block"
                  style={{ transform: `translateX(${-scrollOffset * pixelsPerUnit}px)` }}
                >
                  {/* Background */}
                  <rect width="100%" height="100%" fill="var(--editor-bg, #1e1e2e)" />

                  {/* Grid lines */}
                  {showGrid &&
                    Array.from(
                      { length: Math.ceil(totalTime / gridInterval) + 1 },
                      (_, i) => vcdData.minTime + i * gridInterval
                    ).map((t) => {
                      const x = (t - vcdData.minTime) * pixelsPerUnit;
                      return (
                        <line
                          key={`grid-${t}`}
                          x1={x}
                          y1={RULER_HEIGHT}
                          x2={x}
                          y2={viewportHeight}
                          stroke="rgba(255,255,255,0.06)"
                          strokeWidth={1}
                        />
                      );
                    })}

                  {/* Time ruler */}
                  {Array.from(
                    { length: Math.ceil(totalTime / gridInterval) + 1 },
                    (_, i) => vcdData.minTime + i * gridInterval
                  ).map((t) => {
                    const x = (t - vcdData.minTime) * pixelsPerUnit;
                    return (
                      <g key={`ruler-${t}`}>
                        <line
                          x1={x}
                          y1={RULER_HEIGHT}
                          x2={x}
                          y2={RULER_HEIGHT + 5}
                          stroke="rgba(255,255,255,0.3)"
                          strokeWidth={1}
                        />
                        <text
                          x={x + 4}
                          y={RULER_HEIGHT - 6}
                          fill="rgba(255,255,255,0.5)"
                          fontSize="9"
                          fontFamily="ui-monospace, monospace"
                        >
                          {formatTime(t)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Ruler baseline */}
                  <line
                    x1={0}
                    y1={RULER_HEIGHT}
                    x2="100%"
                    y2={RULER_HEIGHT}
                    stroke="rgba(255,255,255,0.15)"
                    strokeWidth={1}
                  />

                  {/* Signal waveforms */}
                  {selectedSignalInfo.map((sig, i) => {
                    const y = RULER_HEIGHT + i * SIGNAL_HEIGHT + SIGNAL_HEIGHT / 2;
                    const color = WAVE_COLORS[i % WAVE_COLORS.length];
                    return (
                      <g key={sig.id}>
                        {/* Signal separator line */}
                        <line
                          x1={0}
                          y1={RULER_HEIGHT + i * SIGNAL_HEIGHT}
                          x2="100%"
                          y2={RULER_HEIGHT + i * SIGNAL_HEIGHT}
                          stroke="rgba(255,255,255,0.03)"
                          strokeWidth={1}
                        />
                        {/* Waveform */}
                        {renderSignalWave(sig.id, y, color)}
                        {/* Cursor value overlay */}
                        {cursorValues && cursorValues.has(sig.id) && (
                          <text
                            x={(cursorTime! - vcdData.minTime) * pixelsPerUnit + 4}
                            y={y + 4}
                            fill={color}
                            fontSize="10"
                            fontFamily="ui-monospace, monospace"
                            fontWeight="bold"
                            style={{
                              paintOrder: 'stroke',
                              stroke: 'rgba(0,0,0,0.7)',
                              strokeWidth: 3,
                            }}
                          >
                            {cursorValues.get(sig.id)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Cursor line */}
                  {cursorTime !== null && (
                    <line
                      x1={(cursorTime - vcdData.minTime) * pixelsPerUnit}
                      y1={0}
                      x2={(cursorTime - vcdData.minTime) * pixelsPerUnit}
                      y2={viewportHeight}
                      stroke="#f472b6"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Cursor time label */}
                  {cursorTime !== null && (
                    <g>
                      <rect
                        x={(cursorTime - vcdData.minTime) * pixelsPerUnit - 24}
                        y={2}
                        width={48}
                        height={16}
                        rx={3}
                        fill="#f472b6"
                      />
                      <text
                        x={(cursorTime - vcdData.minTime) * pixelsPerUnit}
                        y={13}
                        fill="white"
                        fontSize="9"
                        fontFamily="ui-monospace, monospace"
                        textAnchor="middle"
                        fontWeight="bold"
                      >
                        {formatTime(cursorTime)}
                      </text>
                    </g>
                  )}
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* AI Waveform Q&A Panel (slide-in sidebar) */}
        {aiPanelOpen && (
          <div className="w-[380px] shrink-0 border-l border-border-default bg-bg-primary animate-in slide-in-from-right duration-200">
            <WaveformQAPanel
              vcdData={vcdData}
              selectedSignals={selectedSignals}
              onClose={() => setAiPanelOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="flex items-center justify-between px-3 py-1 border-t border-border-default bg-bg-secondary text-[10px] text-text-disabled">
        <span>
          {selectedSignalInfo.length} signal{selectedSignalInfo.length !== 1 ? 's' : ''}
          {' · '}
          {vcdData.changes.length} transitions
        </span>
        <span>
          {vcdData.maxTime - vcdData.minTime} {vcdData.timescaleUnit} total
          {cursorTime !== null && ` · Cursor: ${formatTime(cursorTime)} ${vcdData.timescaleUnit}`}
        </span>
      </div>
    </div>
  );
}

/* ─── Helpers ─── */

function valueToY(value: string, centerY: number, width: number): number {
  if (width > 1) return centerY; // bus — draw at center
  if (value === '1' || value === 'h') return centerY - 6; // high
  if (value === 'x' || value === 'X') return centerY;
  if (value === 'z' || value === 'Z') return centerY;
  return centerY + 6; // low (0)
}

function normalizeValue(value: string, width: number): string {
  if (!value) return width > 1 ? '0'.repeat(width) : '0';
  if (width <= 1) {
    if (value === '1' || value === 'h' || value === 'H') return '1';
    if (value === 'x' || value === 'X') return 'X';
    if (value === 'z' || value === 'Z') return 'Z';
    return '0';
  }
  // Pad or truncate to width
  if (value.length < width) return value.padStart(width, '0');
  return value.slice(-width);
}

function formatValue(value: string, width: number): string {
  if (width <= 1) return normalizeValue(value, width);
  const norm = normalizeValue(value, width);
  const hexLen = Math.ceil(width / 4);
  const hex = parseInt(norm.slice(0, hexLen * 4), 2).toString(16).toUpperCase();
  return `${norm.length}'h${hex}`;
}

function formatTime(time: number): string {
  if (time >= 1000) return `${(time / 1000).toFixed(1)}k`;
  if (time >= 1000000) return `${(time / 1000000).toFixed(1)}M`;
  return time.toString();
}