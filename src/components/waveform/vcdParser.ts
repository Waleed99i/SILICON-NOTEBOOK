/* ─── VCD (Value Change Dump) Parser ─── */

import type { VCDData, VCDSignal, VCDChange, VCDScope, SignalValue } from './types';

class VCDParserError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'VCDParserError';
  }
}

/** Parse raw VCD text content into structured data */
export function parseVCD(raw: string): VCDData {
  const lines = raw.split('\n');
  const data: VCDData = {
    timescale: '1 ps',
    timescaleUnit: 'ps',
    scope: { name: 'top', type: 'module', children: [], signals: [] },
    signals: new Map(),
    changes: [],
    maxTime: 0,
    minTime: Infinity,
    isParsed: false,
  };

  const signalDefs: Map<string, { name: string; width: number; type: string }> = new Map();
  const idToHier: Map<string, string[]> = new Map();
  let currentScope: string[] = [];
  let currentTime = 0;
  let inDump = false;
  let i = 0;

  function parseLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;

    if (trimmed.startsWith('$date')) {
      const m = trimmed.match(/^\$date\s+(.+?)\s+\$end/i);
      if (m) data.date = m[1];
      return;
    }

    if (trimmed.startsWith('$version')) {
      const m = trimmed.match(/^\$version\s+(.+?)\s+\$end/i);
      if (m) data.version = m[1];
      return;
    }

    if (trimmed.startsWith('$timescale')) {
      const m = trimmed.match(/^\$timescale\s+(\d+)\s*(ps|ns|us|ms|s)\s*\$end/i);
      if (m) {
        data.timescale = `${m[1]} ${m[2]}`;
        data.timescaleUnit = m[2].toLowerCase();
      }
      return;
    }

    if (trimmed.startsWith('$scope')) {
      const m = trimmed.match(/^\$scope\s+(\w+)\s+(\S+)\s+\$end/i);
      if (m) currentScope.push(m[2]);
      return;
    }

    if (trimmed.startsWith('$upscope')) {
      currentScope.pop();
      return;
    }

    if (trimmed.startsWith('$var')) {
      const m = trimmed.match(/^\$var\s+(\w+)\s+(\d+)\s+(\S+)\s+(\S+)\s+\$end/i);
      if (m) {
        const [, type, widthStr, id, name] = m;
        const width = parseInt(widthStr, 10);
        signalDefs.set(id, { name, width, type });
        idToHier.set(id, [...currentScope, name]);
        data.signals.set(id, {
          id,
          name: [...currentScope, name].join('.'),
          width,
          type: type as VCDSignal['type'],
        });
      }
      return;
    }

    if (trimmed.startsWith('$dumpvars')) {
      inDump = true;
      return;
    }

    if (trimmed.startsWith('$end')) {
      return;
    }

    if (trimmed.startsWith('$dumpoff')) {
      inDump = false;
      return;
    }

    if (trimmed.startsWith('$dumpon')) {
      inDump = true;
      return;
    }

    if (inDump && trimmed.startsWith('#')) {
      const timeStr = trimmed.slice(1).trim();
      currentTime = parseInt(timeStr, 10);
      if (!isNaN(currentTime)) {
        if (currentTime < data.minTime) data.minTime = currentTime;
        if (currentTime > data.maxTime) data.maxTime = currentTime;
      }
      return;
    }

    // Value changes: "0!" or "b1100 !" or "r1.5 !"
    if (inDump && currentTime >= 0) {
      if (trimmed.startsWith('b') || trimmed.startsWith('B')) {
        // Multi-bit value: b1100_0101 !id
        const m2 = trimmed.match(/^[bB]\s*([01xzXZ_]+)\s+(\S+)/);
        if (m2) {
          const val = m2[1].replace(/_/g, '');
          const id = m2[2];
          data.changes.push({ time: currentTime, signalId: id, value: val.toUpperCase() });
          return;
        }
      }
      if (trimmed.startsWith('r') || trimmed.startsWith('R')) {
        // Real value: r1.5 !id
        const m2 = trimmed.match(/^[rR]\s+(\S+)\s+(\S+)/);
        if (m2) {
          data.changes.push({ time: currentTime, signalId: m2[2], value: m2[1] });
          return;
        }
      }
      // Single-bit: "0!" or "1#" or "x$"
      const m2 = trimmed.match(/^([01xzXZ])(\S+)/);
      if (m2) {
        const [_, val, id] = m2;
        data.changes.push({ time: currentTime, signalId: id, value: val.toUpperCase() });
        return;
      }
    }
  }

  for (const line of lines) {
    // Handle multi-line keywords (date, version, timescale, scope, var)
    const keywordMatch = trimmed.match(/^\$(\w+)/i);
    if (keywordMatch) {
      const kw = keywordMatch[1].toLowerCase();
      if (['date', 'version', 'timescale', 'scope', 'upscope', 'var', 'dumpvars', 'dumpoff', 'dumpon', 'end'].includes(kw)) {
        // Check if it's a single-line keyword
        if (trimmed.includes('$end') || kw === 'upscope' || kw === 'dumpvars' || kw === 'dumpoff' || kw === 'dumpon') {
          parseLine(trimmed);
          continue;
        }
        // Multi-line: accumulate until $end
        let combined = trimmed;
        let j = i + 1;
        while (j < lines.length) {
          const nextLine = lines[j].trim();
          combined += ' ' + nextLine;
          if (nextLine.includes('$end') || nextLine.startsWith('$end')) break;
          j++;
        }
        parseLine(combined);
        i = j;
        continue;
      }
    }
    parseLine(line);
  }

  data.isParsed = true;
  if (data.minTime === Infinity) data.minTime = 0;

  // Build scope tree
  buildScopeTree(data);

  return data;
}

function buildScopeTree(data: VCDData) {
  data.scope = { name: 'root', type: 'module', children: [], signals: [] };

  const allSignals = Array.from(data.signals.values());

  for (const sig of allSignals) {
    const parts = sig.name.split('.');
    let current = data.scope;

    for (let i = 0; i < parts.length - 1; i++) {
      let child = current.children.find((c) => c.name === parts[i]);
      if (!child) {
        child = { name: parts[i], type: 'module', children: [], signals: [] };
        current.children.push(child);
      }
      current = child;
    }
    // Add signal to leaf scope
    current.signals.push(sig);
  }
}

/** Get signal value at a specific time */
export function getSignalValueAtTime(data: VCDData, signalId: string, time: number): string {
  let value = getDefaultValue(data.signals.get(signalId)?.width);
  for (const change of data.changes) {
    if (change.signalId === signalId && change.time <= time) {
      value = change.value;
    } else if (change.time > time) {
      break;
    }
  }
  return value;
}

function getDefaultValue(width?: number): string {
  if (!width || width <= 1) return '0';
  return '0'.repeat(width);
}

/** Get signal transitions (for rendering edges) */
export function getSignalTransitions(data: VCDData, signalId: string): VCDChange[] {
  return data.changes.filter((c) => c.signalId === signalId);
}

/** Convert binary value to display string */
export function formatSignalValue(value: string, width: number): string {
  if (width <= 1) return value;
  return value;
}

export { VCDParserError };