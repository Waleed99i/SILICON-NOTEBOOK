/* ─── VCD (Value Change Dump) Parser ─── */

import type {
  VCDData,
  VCDSignal,
  VCDChange,
  VCDScope,
} from '../../components/waveform/types';

/**
 * Parse raw VCD text into a structured VCDData object.
 * Handles IEEE 1364-2001 Value Change Dump format.
 */
export function parseVCD(text: string, fileName?: string): VCDData {
  const signalMap = new Map<string, VCDSignal>();
  const changes: VCDChange[] = [];
  const rootScope: VCDScope = { name: 'top', type: 'module', children: [], signals: [] };
  const scopeStack: VCDScope[] = [rootScope];

  let date: string | undefined;
  let version: string | undefined;
  let timescale = '1ps';
  let timescaleUnit = 'ps';
  let inHeader = true;
  let currentTime = 0;
  let minTime = Infinity;
  let maxTime = 0;

  const lines = text.split('\n');
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    i++;

    if (!trimmed) continue;

    // --- Header directives ---
    if (trimmed.startsWith('$date')) {
      date = extractUntilEnd(lines, i);
      i = skipToEndDirective(lines, i);
      continue;
    }

    if (trimmed.startsWith('$version')) {
      version = extractUntilEnd(lines, i);
      i = skipToEndDirective(lines, i);
      continue;
    }

    if (trimmed.startsWith('$timescale')) {
      const raw = extractUntilEnd(lines, i);
      timescale = raw.trim();
      timescaleUnit = parseTimescaleUnit(timescale);
      i = skipToEndDirective(lines, i);
      continue;
    }

    if (trimmed.startsWith('$scope')) {
      const parts = trimmed.split(/\s+/);
      const scopeType = parts[1] || 'module';
      // Name is everything after type until $end — but it's on the same line in our split
      let scopeName = parts.slice(2).join(' ').replace(/\$end$/, '').trim();
      if (!scopeName) {
        // Multiline case — read next line
        scopeName = lines[i]?.trim()?.replace(/\$end$/, '')?.trim() || 'unnamed';
        i++;
      }
      const newScope: VCDScope = {
        name: scopeName,
        type: scopeType,
        children: [],
        signals: [],
      };
      const parent = scopeStack[scopeStack.length - 1];
      parent.children.push(newScope);
      scopeStack.push(newScope);
      continue;
    }

    if (trimmed.startsWith('$upscope')) {
      if (scopeStack.length > 1) scopeStack.pop();
      continue;
    }

    if (trimmed.startsWith('$var')) {
      // $var type size identifier_code reference $end
      // e.g. $var reg 1 ! clk $end
      // e.g. $var wire 32 # data_bus [31:0] $end
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 5) {
        const varType = parts[1] || 'wire';
        const varSize = parseInt(parts[2] || '1', 10);
        const varId = parts[3] || '?';
        const rest = parts.slice(4).join(' ');
        let varName = rest.replace(/\$end$/, '').trim();

        // Some VCDs have bracketed reference: $var reg 1 ! clk $end
        // Others have: $var reg 8 & data [7:0] $end — the [7:0] is part of name or reference
        // We clean trailing $end
        if (varName.endsWith('$end')) {
          varName = varName.slice(0, -4).trim();
        }

        // If name contains brackets like "data [7:0]", the real name is just "data"
        const cleanName = varName.replace(/\s*\[.*?\]\s*$/, '').trim();

        const signal: VCDSignal = {
          id: varId,
          name: cleanName || varName,
          width: isNaN(varSize) ? 1 : varSize,
          type: mapVarType(varType),
        };

        signalMap.set(varId, signal);
        const parent = scopeStack[scopeStack.length - 1];
        parent.signals.push(signal);
      }
      continue;
    }

    if (trimmed.startsWith('$enddefinitions')) {
      inHeader = false;
      continue;
    }

    // If still in header, skip any other directive
    if (inHeader) continue;

    // --- Value changes section ---

    // Timestamp
    if (trimmed.startsWith('#')) {
      currentTime = parseInt(trimmed.slice(1), 10);
      if (isNaN(currentTime)) currentTime = 0;
      if (currentTime < minTime) minTime = currentTime;
      if (currentTime > maxTime) maxTime = currentTime;
      continue;
    }

    // Dumpvars / dumpoff / dumpall
    if (trimmed.startsWith('$dump') || trimmed.startsWith('$comment') || trimmed.startsWith('$end')) {
      continue;
    }

    // Value change: scalar (1-bit) or vector (multi-bit)
    if (trimmed.length > 0) {
      let value: string;
      let signalId: string;

      if (trimmed.startsWith('b') || trimmed.startsWith('B')) {
        // Vector value: b<binary_value> <signal_id>
        const match = trimmed.match(/^[bB]([01xzXZ]+)\s+(\S+)/);
        if (match) {
          value = match[1];
          signalId = match[2];
        } else {
          continue;
        }
      } else if (trimmed.startsWith('r') || trimmed.startsWith('R')) {
        // Real value: r<real_value> <signal_id>
        const match = trimmed.match(/^[rR]([-\d.eE+]+)\s+(\S+)/);
        if (match) {
          value = match[1];
          signalId = match[2];
        } else {
          continue;
        }
      } else {
        // Scalar value: single char followed by signal_id
        // The value char is the first char, the rest is the signal id
        // e.g. "1!" means value='1', signal_id='!'
        //      "0#" means value='0', signal_id='#'
        value = trimmed[0];
        signalId = trimmed.slice(1).trim();
      }

      if (signalId && value !== undefined) {
        changes.push({
          time: currentTime,
          signalId,
          value: value.toLowerCase(),
        });
      }
    }
  }

  // --- Build hierarchical signal names ---
  buildSignalNames(rootScope, '');

  // Deduplicate changes — keep the latest value for each signal at each timestamp
  const deduplicated = deduplicateChanges(changes);

  // If no minTime set (no timestamps), set to 0
  if (minTime === Infinity) minTime = 0;

  return {
    date,
    version,
    timescale,
    timescaleUnit,
    scope: rootScope,
    signals: signalMap,
    changes: deduplicated,
    maxTime,
    minTime,
    isParsed: true,
    fileName,
  };
}

/* ─── Helpers ─── */

function extractUntilEnd(lines: string[], startIdx: number): string {
  const parts: string[] = [];
  for (let j = startIdx; j < lines.length; j++) {
    const line = lines[j].trim();
    if (line.includes('$end')) {
      const beforeEnd = line.replace(/\$end.*$/, '').trim();
      if (beforeEnd) parts.push(beforeEnd);
      break;
    }
    parts.push(line);
  }
  return parts.join(' ');
}

function skipToEndDirective(lines: string[], startIdx: number): number {
  for (let j = startIdx; j < lines.length; j++) {
    if (lines[j].trim().endsWith('$end')) return j + 1;
  }
  return lines.length;
}

function parseTimescaleUnit(raw: string): string {
  const match = raw.match(/(\d+)\s*(s|ms|us|ns|ps|fs)/i);
  if (match) return match[2].toLowerCase();
  return 'ps';
}

function mapVarType(type: string): VCDSignal['type'] {
  const map: Record<string, VCDSignal['type']> = {
    wire: 'wire',
    reg: 'reg',
    integer: 'integer',
    real: 'real',
    supply0: 'supply0',
    supply1: 'supply1',
    tri: 'tri',
    wand: 'wand',
    wor: 'wor',
  };
  return map[type.toLowerCase()] || 'wire';
}

function buildSignalNames(scope: VCDScope, prefix: string): void {
  const fullPrefix = prefix ? `${prefix}.${scope.name}` : scope.name;
  for (const signal of scope.signals) {
    signal.name = `${fullPrefix}.${signal.name}`;
  }
  for (const child of scope.children) {
    buildSignalNames(child, fullPrefix);
  }
}

/**
 * Deduplicate changes: if multiple changes for the same signal appear at the
 * same timestamp, keep only the last one (the final value after all deltas).
 */
function deduplicateChanges(changes: VCDChange[]): VCDChange[] {
  const result: VCDChange[] = [];
  const tempMap = new Map<string, VCDChange>();

  for (const change of changes) {
    const key = `${change.time}:${change.signalId}`;
    tempMap.set(key, change);
  }

  for (const change of changes) {
    const key = `${change.time}:${change.signalId}`;
    if (tempMap.has(key)) {
      result.push(change);
      tempMap.delete(key);
    }
  }

  return result;
}

/**
 * Get a flat list of all signal names from the VCD hierarchy.
 */
export function getAllSignalNames(signalMap: Map<string, VCDSignal>): string[] {
  return Array.from(signalMap.values()).map((s) => s.name);
}

/**
 * Get signal values at a specific time.
 */
export function getValuesAtTime(
  changes: VCDChange[],
  time: number
): Map<string, string> {
  const values = new Map<string, string>();

  for (const change of changes) {
    if (change.time <= time) {
      values.set(change.signalId, change.value);
    }
  }

  return values;
}