/* ─── VCD Waveform Data Types ─── */

export interface VCDSignal {
  id: string;       // VCD identifier code (e.g. "!$#")
  name: string;     // Full hierarchical name (e.g. "top.clk")
  width: number;    // Bit width
  type: 'wire' | 'reg' | 'integer' | 'real' | 'supply0' | 'supply1' | 'tri' | 'wand' | 'wor';
}

export interface VCDChange {
  time: number;       // Simulation time (ps)
  signalId: string;   // VCD identifier
  value: string;      // Binary/hex value string
}

export interface VCDScope {
  name: string;
  type: string;       // module, begin, fork, function, task
  children: VCDScope[];
  signals: VCDSignal[];
}

export interface VCDData {
  date?: string;
  version?: string;
  timescale: string;
  timescaleUnit: string;  // "ps", "ns", "us", "ms", "s"
  scope: VCDScope;
  signals: Map<string, VCDSignal>;
  changes: VCDChange[];
  maxTime: number;
  minTime: number;
  isParsed: boolean;
  fileName?: string;
}

export interface WaveformDisplaySettings {
  startTime: number;
  endTime: number;
  visibleWindow: number;
  pixelsPerUnit: number;    // pixels per time unit
  signalHeight: number;
  selectedSignals: string[];
  expandedGroups: Set<string>;
  cursorTime: number | null;
  secondCursorTime: number | null;
  showGrid: boolean;
  zoomLevel: number;
}

export interface CursorInfo {
  time: number;
  values: Map<string, string>;
}

export type SignalValue = '0' | '1' | 'X' | 'Z' | string;