import { useRef, useEffect, useCallback, useState } from 'react';
import type { VCDData, VCDChange, CursorInfo } from './types';

interface WaveformCanvasProps {
  vcdData: VCDData;
  selectedSignals: string[];
  startTime: number;
  endTime: number;
  zoomLevel: number;
  cursorTime: number | null;
  onCursorChange: (time: number | null) => void;
  signalHeight?: number;
}

const SIGNAL_HEIGHT = 44;
const LABEL_WIDTH = 0; // Labels are in the signal tree panel
const TIME_BAR_HEIGHT = 28;
const BASELINE = SIGNAL_HEIGHT / 2;
const GRID_COLOR = 'rgba(255,255,255,0.06)';
const GRID_LINE_COLOR = 'rgba(255,255,255,0.04)';
const WAVE_COLOR = '#5b9bd5';
const WAVE_HIGH = '#7ec7ff';
const WAVE_LOW = '#3a6a9e';
const WAVE_X = '#e88a6b';
const WAVE_Z = '#c0a0c0';
const CURSOR_COLOR = '#ff6b6b';
const TEXT_COLOR = '#c0c0c0';
const TIMELINE_TEXT_COLOR = '#888';
const HEX_COLOR = '#b0b0f0';

function drawSignalWave(
  ctx: CanvasRenderingContext2D,
  changes: VCDChange[],
  signalId: string,
  width: number,
  timeToX: (t: number) => number,
  y: number,
  minTime: number,
  maxTime: number
) {
  const filtered = changes.filter((c) => c.signalId === signalId);
  const midY = y + BASELINE;
  ctx.strokeStyle = WAVE_COLOR;
  ctx.lineWidth = 1.5;

  if (width === 1) {
    // Single-bit signal
    let currentVal = '0';
    let prevX = timeToX(minTime);

    for (const change of filtered) {
      const x = timeToX(change.time);
      const val = change.value;

      // Draw horizontal segment
      const color = val === '1' ? WAVE_HIGH : val === '0' ? WAVE_LOW : val === 'X' ? WAVE_X : WAVE_Z;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(prevX, currentVal === '1' ? midY - 10 : midY + 10);
      ctx.lineTo(x, currentVal === '1' ? midY - 10 : midY + 10);
      ctx.stroke();

      // Draw vertical transition
      if (val !== currentVal) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, currentVal === '1' ? midY - 10 : midY + 10);
        ctx.lineTo(x, val === '1' ? midY - 10 : midY + 10);
        ctx.stroke();
      }

      currentVal = val;
      prevX = x;
    }

    // Final segment to end
    const finalX = timeToX(maxTime);
    const finalColor = currentVal === '1' ? WAVE_HIGH : currentVal === '0' ? WAVE_LOW : currentVal === 'X' ? WAVE_X : WAVE_Z;
    ctx.strokeStyle = finalColor;
    ctx.beginPath();
    ctx.moveTo(prevX, currentVal === '1' ? midY - 10 : midY + 10);
    ctx.lineTo(finalX, currentVal === '1' ? midY - 10 : midY + 10);
    ctx.stroke();

    // Vertical level indicator
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.5;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(timeToX(minTime), midY - 14);
    ctx.lineTo(timeToX(minTime), midY + 14);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Multi-bit signal (hex bus)
    let currentVal = '0'.repeat(width);
    let prevX = timeToX(minTime);

    for (const change of filtered) {
      const x = timeToX(change.time);
      const val = change.value.padStart(width, '0');

      // Draw horizontal
      ctx.strokeStyle = WAVE_LOW;
      ctx.beginPath();
      ctx.moveTo(prevX, midY);
      ctx.lineTo(x, midY);
      ctx.stroke();

      ctx.strokeStyle = WAVE_LOW;
      ctx.lineWidth = 2;

      // Draw value label at transition
      const hexVal = parseInt(val.slice(-16), 2).toString(16).toUpperCase();
      ctx.fillStyle = HEX_COLOR;
      ctx.font = '10px monospace';
      ctx.fillText(`${width}'h${hexVal}`, x + 3, midY + 4);

      currentVal = val;
      prevX = x;
    }

    // Final horizontal
    ctx.strokeStyle = WAVE_LOW;
    ctx.beginPath();
    ctx.moveTo(prevX, midY);
    ctx.lineTo(timeToX(maxTime), midY);
    ctx.stroke();
  }
}

export default function WaveformCanvas({
  vcdData,
  selectedSignals,
  startTime,
  endTime,
  zoomLevel,
  cursorTime,
  onCursorChange,
  signalHeight = SIGNAL_HEIGHT,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [canvasWidth, setCanvasWidth] = useState(800);
  const [pixelsPerUnit, setPixelsPerUnit] = useState(0.5);

  // Compute visible time range
  const totalTime = endTime - startTime || 1;
  const visibleSignals = selectedSignals.length > 0
    ? selectedSignals
    : Array.from(vcdData.signals.keys()).slice(0, 20);

  // Resize observer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setCanvasWidth(entry.contentRect.width);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Calculate pixels per unit based on zoom and canvas width
  const totalWidth = canvasWidth * zoomLevel;
  const effectivePpu = totalWidth / totalTime;

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const height = TIME_BAR_HEIGHT + visibleSignals.length * signalHeight;
    canvas.width = totalWidth;
    canvas.height = height;

    // Clear
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Time axis
    const timeToX = (t: number) => (t - startTime) * effectivePpu;

    // Draw grid lines
    const gridStep = calculateGridStep(totalTime / canvasWidth * 80, vcdData.timescaleUnit);
    for (let t = Math.ceil(startTime / gridStep) * gridStep; t <= endTime; t += gridStep) {
      const x = timeToX(t);
      if (x < 0 || x > canvas.width) continue;

      ctx.strokeStyle = GRID_COLOR;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, TIME_BAR_HEIGHT);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();

      // Time label
      ctx.fillStyle = TIMELINE_TEXT_COLOR;
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      const label = formatTime(t, vcdData.timescaleUnit);
      ctx.fillText(label, x, 18);

      // Tick mark
      ctx.strokeStyle = TIMELINE_TEXT_COLOR;
      ctx.beginPath();
      ctx.moveTo(x, TIME_BAR_HEIGHT - 4);
      ctx.lineTo(x, TIME_BAR_HEIGHT);
      ctx.stroke();
    }

    // Draw signals
    visibleSignals.forEach((signalId, idx) => {
      const y = TIME_BAR_HEIGHT + idx * signalHeight;
      const signal = vcdData.signals.get(signalId);
      if (!signal) return;

      // Signal background (alternating)
      if (idx % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.02)';
        ctx.fillRect(0, y, canvas.width, signalHeight);
      }

      // Signal name
      ctx.fillStyle = TEXT_COLOR;
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(signal.name.split('.').pop() || signal.name, 8, y + 16);

      // Draw waveform
      const changes = vcdData.changes;
      drawSignalWave(ctx, changes, signalId, signal.width, timeToX, y, startTime, endTime);

      // Bottom border
      ctx.strokeStyle = GRID_LINE_COLOR;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y + signalHeight);
      ctx.lineTo(canvas.width, y + signalHeight);
      ctx.stroke();
    });

    // Draw cursor
    if (cursorTime !== null) {
      const cx = timeToX(cursorTime);
      ctx.strokeStyle = CURSOR_COLOR;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, canvas.height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cursor label
      ctx.fillStyle = CURSOR_COLOR;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`▼ ${formatTime(cursorTime, vcdData.timescaleUnit)}`, cx, 8);
    }

  }, [vcdData, selectedSignals, startTime, endTime, zoomLevel, totalWidth, effectivePpu, visibleSignals, signalHeight, cursorTime, canvasWidth]);

  // Mouse handlers for cursor
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left + scrollOffset;
    const time = startTime + x / effectivePpu;
    onCursorChange(Math.round(time));
  }, [scrollOffset, startTime, effectivePpu, onCursorChange]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollOffset(e.currentTarget.scrollLeft);
  }, []);

  return (
    <div ref={containerRef} className="flex-1 overflow-hidden bg-[#1a1a2e]">
      <div
        ref={containerRef}
        className="overflow-auto w-full h-full scrollbar-thin"
        onScroll={handleScroll}
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="min-w-full cursor-crosshair"
          style={{ height: 'auto' }}
        />
      </div>
    </div>
  );
}

/** Determine a reasonable grid step (powers of 10 / 2 / 5) */
function calculateGridStep(approxPixelsPerDivision: number, unit: string): number {
  const raw = 1; // start from 1 unit
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const targetPixels = 80; // desired pixels between grid lines
  let best = steps[0];
  for (const s of steps) {
    const ppd = approxPixelsPerDivision * s;
    if (Math.abs(ppd - targetPixels) < Math.abs(approxPixelsPerDivision * best - targetPixels)) {
      best = s;
    }
  }
  return best;
}

/** Format time value with unit suffix */
function formatTime(time: number, unit: string): string {
  if (unit === 'ps') {
    if (time >= 1000000) return `${(time / 1000000).toFixed(1)}us`;
    if (time >= 1000) return `${(time / 1000).toFixed(0)}ns`;
    return `${time}ps`;
  }
  if (unit === 'ns') {
    if (time >= 1000000) return `${(time / 1000000).toFixed(1)}ms`;
    if (time >= 1000) return `${(time / 1000).toFixed(0)}us`;
    return `${time}ns`;
  }
  return `${time}${unit}`;
}