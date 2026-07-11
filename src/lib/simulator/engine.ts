/**
 * Simplified Verilog simulation engine.
 * Evaluates combinational logic, sequential always blocks,
 * initial blocks, and generates VCD output.
 */

import type {
  SimFile, Module, Expression, Statement, SimValue,
  SensitivityItem, Port,
} from './ast';

/* ─── Signal State ─── */

interface SimState {
  /** Current simulation time */
  time: number;
  /** Signal values: name → current value */
  values: Record<string, SimValue>;
  /** Signal widths: name → bit width */
  widths: Record<string, number>;
  /** Signal changes logged for VCD */
  changes: Array<{ time: number; name: string; value: SimValue }>;
  /** Active module instances */
  modules: Module[];
  /** Top-level testbench module */
  top: Module | null;
  /** Whether we should stop */
  finished: boolean;
  /** Non-blocking assignment update queue */
  nbUpdates: Array<{ name: string; value: SimValue; delay: number }>;
  /** Monitor callbacks */
  monitors: Array<{ fmt: string; args: string[] }>;
}

function createSimState(simFile: SimFile): SimState {
  const modules = simFile.modules;
  const top = modules[modules.length - 1] ?? null; // Last module is usually testbench
  const values: Record<string, SimValue> = {};
  const widths: Record<string, number> = {};

  // Initialize all signals to 0 or 'x'
  for (const mod of modules) {
    for (const sig of mod.signals) {
      values[sig.name] = 0;
      widths[sig.name] = sig.width;
    }
    for (const port of mod.ports) {
      values[port.name] = 0;
      widths[port.name] = port.width;
    }
  }

  return {
    time: 0,
    values,
    widths,
    changes: [],
    modules,
    top,
    finished: false,
    nbUpdates: [],
    monitors: [],
  };
}

/* ─── Expression Evaluator ─── */

function evalExpr(expr: Expression, state: SimState): number {
  switch (expr.kind) {
    case 'literal': {
      const mask = expr.bits < 32 ? (1 << expr.bits) - 1 : 0xFFFFFFFF;
      return expr.value & mask;
    }

    case 'identifier': {
      const val = state.values[expr.name];
      if (typeof val !== 'number') return 0;
      const width = state.widths[expr.name] ?? 32;
      const mask = width < 32 ? (1 << width) - 1 : 0xFFFFFFFF;
      return val & mask;
    }

    case 'bitselect': {
      const base = evalExpr(expr.expr, state);
      return (base >> expr.index) & 1;
    }

    case 'partselect': {
      const base = evalExpr(expr.expr, state);
      const w = expr.msb - expr.lsb + 1;
      return (base >> expr.lsb) & ((1 << w) - 1);
    }

    case 'concat': {
      let result = 0;
      for (const part of expr.parts) {
        const val = evalExpr(part, state);
        const width = getExprWidth(part, state);
        result = (result << width) | (val & ((1 << width) - 1));
      }
      return result;
    }

    case 'binary': {
      const left = evalExpr(expr.left, state);
      const right = evalExpr(expr.right, state);
      switch (expr.op) {
        case '&': case '&&': return left & right;
        case '|': case '||': return left | right;
        case '^': return left ^ right;
        case '+': return left + right;
        case '-': return left - right;
        case '*': return left * right;
        case '/': return right !== 0 ? Math.floor(left / right) : 0;
        case '==': return left === right ? 1 : 0;
        case '!=': return left !== right ? 1 : 0;
        case '<': return left < right ? 1 : 0;
        case '>': return left > right ? 1 : 0;
        case '<=': return left <= right ? 1 : 0;
        case '>=': return left >= right ? 1 : 0;
        case '<<': return left << right;
        case '>>': return left >>> right;
        default: return 0;
      }
    }

    case 'unary': {
      const val = evalExpr(expr.expr, state);
      switch (expr.op) {
        case '~': return ~val;
        case '&': return val === 0 ? 0 : 1; // reduction AND (all bits?)
        case '|': return val !== 0 ? 1 : 0; // reduction OR
        case '^': {
          let p = val; let r = 0; while (p) { r ^= (p & 1); p >>>= 1; } return r;
        }
        default: return 0;
      }
    }
  }
}

function getExprWidth(expr: Expression, state: SimState): number {
  switch (expr.kind) {
    case 'literal': return expr.bits;
    case 'identifier': return state.widths[expr.name] ?? 32;
    case 'concat': return expr.parts.reduce((sum, p) => sum + getExprWidth(p, state), 0);
    case 'binary': return Math.max(getExprWidth(expr.left, state) || 1, getExprWidth(expr.right, state) || 1);
    default: return 1;
  }
}

/* ─── Signal Updates ─── */

function setSignal(name: string, value: SimValue, state: SimState, forceLog = false): boolean {
  const prev = state.values[name];
  if (prev === value && !forceLog) return false;

  state.values[name] = value;
  state.changes.push({ time: state.time, name, value });
  return true;
}

/* ─── Statement Execution ─── */

function execStatement(stmt: Statement, state: SimState): void {
  switch (stmt.kind) {
    case 'blocking_assign': {
      const value = evalExpr(stmt.expr, state);
      const width = state.widths[stmt.target] ?? 32;
      const mask = width < 32 ? (1 << width) - 1 : 0xFFFFFFFF;
      setSignal(stmt.target, value & mask, state);
      break;
    }

    case 'nonblocking_assign': {
      const value = evalExpr(stmt.expr, state);
      const width = state.widths[stmt.target] ?? 32;
      const mask = width < 32 ? (1 << width) - 1 : 0xFFFFFFFF;
      state.nbUpdates.push({ name: stmt.target, value: value & mask, delay: 0 });
      break;
    }

    case 'if': {
      const cond = evalExpr(stmt.cond, state);
      if (cond !== 0) {
        for (const s of stmt.then) execStatement(s, state);
      } else if (stmt.else_) {
        for (const s of stmt.else_) execStatement(s, state);
      }
      break;
    }

    case 'case': {
      const val = evalExpr(stmt.expr, state);
      let matched = false;
      for (const item of stmt.items) {
        for (const m of item.match) {
          if (evalExpr(m, state) === val) {
            for (const s of item.statements) execStatement(s, state);
            matched = true;
            break;
          }
        }
        if (matched) break;
      }
      if (!matched && stmt.default_) {
        for (const s of stmt.default_) execStatement(s, state);
      }
      break;
    }

    case 'for': {
      setSignal(stmt.init, evalExpr(stmt.initExpr, state), state);
      while (evalExpr(stmt.cond, state) !== 0) {
        for (const s of stmt.body) execStatement(s, state);
        setSignal(stmt.incr, (state.values[stmt.incr] as number) + 1, state);
      }
      break;
    }

    case 'while': {
      while (evalExpr(stmt.cond, state) !== 0) {
        for (const s of stmt.body) execStatement(s, state);
      }
      break;
    }

    case 'forever': {
      // Run with a safety limit
      let iter = 0;
      while (!state.finished && iter < 10000) {
        for (const s of stmt.body) execStatement(s, state);
        iter++;
      }
      break;
    }

    case 'block': {
      for (const s of stmt.statements) execStatement(s, state);
      break;
    }

    case 'delay': {
      state.time += stmt.value;
      for (const s of state.modules) {
        for (const init of s.initialBlocks) {
          for (const st of init.statements) execStatement(st, state);
        }
      }
      break;
    }

    case 'display': {
      let output = stmt.fmt;
      for (let i = 0; i < stmt.args.length; i++) {
        const val = evalExpr(stmt.args[i], state);
        output = output.replace(/%[dbh]/g, (match) => {
          switch (match) {
            case '%d': return String(val);
            case '%b': return (val >>> 0).toString(2);
            case '%h': return (val >>> 0).toString(16).toUpperCase();
            default: return String(val);
          }
        });
      }
      // Remove unused format specifiers
      output = output.replace(/%[dbh]/g, '?');
      state.changes.push({ time: state.time, name: `$display`, value: output });
      break;
    }

    case 'wait': {
      // Simple wait — skip for now
      break;
    }
  }
}

/* ─── Combinational Updates ─── */

function evalContinuousAssigns(state: SimState): boolean {
  let changed = false;
  for (const mod of state.modules) {
    for (const assign of mod.assigns) {
      const value = evalExpr(assign.expr, state);
      if (setSignal(assign.target, value, state)) changed = true;
    }
  }
  return changed;
}

function evalAlwaysBlocks(state: SimState, sensitivity: string[]): boolean {
  let changed = false;

  for (const mod of state.modules) {
    for (const block of mod.alwaysBlocks) {
      // Check if any sensitivity signal changed
      let triggered = false;
      for (const item of block.sensitivity) {
        if (item.kind === 'level') {
          if (item.signal === '*' || sensitivity.includes(item.signal)) {
            triggered = true;
            break;
          }
        } else if (item.kind === 'posedge' || item.kind === 'negedge') {
          // We handle edge sensitivity separately
          if (sensitivity.includes(item.signal)) {
            triggered = true;
            break;
          }
        }
      }

      if (triggered) {
        for (const stmt of block.statements) {
          execStatement(stmt, state);
        }
        changed = true;
      }
    }
  }

  return changed;
}

/* ─── Initial Block Execution ─── */

function execInitialBlocks(state: SimState): void {
  for (const mod of state.modules) {
    for (const block of mod.initialBlocks) {
      for (const stmt of block.statements) {
        execStatement(stmt, state);
      }
    }
  }
}

/* ─── Edge Detection ─── */

function detectEdges(
  prevValues: Record<string, SimValue>,
  state: SimState,
): string[] {
  const edges: string[] = [];
  for (const [name, value] of Object.entries(prevValues)) {
    if (value !== state.values[name]) {
      edges.push(name);
    }
  }
  return edges;
}

/* ─── VCD Generation ─── */

export function generateVCD(state: SimState, topName: string): string {
  const lines: string[] = [];

  lines.push('$date');
  lines.push('    Simulation run from Silicon Notebook');
  lines.push('$end');
  lines.push('$version');
  lines.push('    Silicon Notebook Simulator 1.0');
  lines.push('$end');
  lines.push('$timescale');
  lines.push('    1 ns');
  lines.push('$end');

  // Scope definition
  lines.push('$scope module ' + topName + ' $end');

  // Declare signals
  const signalNames = Object.keys(state.widths).sort();
  const varMap: Record<string, string> = {};
  let nextId = 0;

  const toId = (n: number): string => {
    // VCD uses a base-33 encoding (printable chars)
    const chars = '!%&*+-/0123456789:<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz~';
    let id = '';
    let v = n;
    do {
      id = chars[v % chars.length] + id;
      v = Math.floor(v / chars.length);
    } while (v > 0);
    return id;
  };

  for (const name of signalNames) {
    const id = toId(nextId++);
    varMap[name] = id;
    const width = state.widths[name] ?? 1;

    if (width > 1) {
      lines.push(`$var wire ${width} ${id} ${name} $end`);
    } else {
      lines.push(`$var wire 1 ${id} ${name} $end`);
    }
  }

  lines.push('$upscope $end');
  lines.push('$enddefinitions $end');
  lines.push('$dumpvars');

  // Initial values
  for (const name of signalNames) {
    const id = varMap[name];
    const val = state.values[name];
    if (typeof val === 'number') {
      const width = state.widths[name] ?? 1;
      if (width > 1) {
        lines.push(`b${val.toString(2)} ${id}`);
      } else {
        lines.push(`${val}${id}`);
      }
    }
  }

  lines.push('$end');

  // Time-ordered changes
  const sortedChanges = [...state.changes].sort((a, b) => a.time - b.time);
  let currentTime = -1;

  for (const change of sortedChanges) {
    if (change.name === '$display') continue; // Skip display messages

    if (change.time !== currentTime) {
      lines.push(`#${change.time}`);
      currentTime = change.time;
    }

    const id = varMap[change.name];
    if (!id) continue;

    if (typeof change.value === 'number') {
      const width = state.widths[change.name] ?? 1;
      if (width > 1) {
        lines.push(`b${change.value.toString(2)} ${id}`);
      } else {
        lines.push(`${change.value}${id}`);
      }
    }
  }

  return lines.join('\n');
}

/* ─── Main Simulation Runner ─── */

export interface SimResult {
  vcd: string;
  output: string[];
  errors: string[];
  warnings: string[];
  totalTime: number;
  signalCount: number;
  topModule: string;
}

export function runSimulation(simFile: SimFile, maxTime = 10000): SimResult {
  const state = createSimState(simFile);
  const output: string[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  const top = state.top;
  const topName = top?.name ?? 'top';

  if (!top) {
    errors.push('No module found in source file');
    return { vcd: '', output, errors, warnings, totalTime: 0, signalCount: 0, topModule: '' };
  }

  try {
    // Phase 1: Evaluate continuous assigns to steady state
    let steady = false;
    let iter = 0;
    while (!steady && iter < 100) {
      steady = !evalContinuousAssigns(state);
      iter++;
    }

    if (iter >= 100) {
      warnings.push('Combinational logic may have a combinational loop (did not stabilize)');
    }

    // Phase 2: Run initial blocks
    execInitialBlocks(state);

    // Phase 3: Main simulation loop
    const prevValues: Record<string, SimValue> = {};
    let safetyCounter = 0;

    while (state.time < maxTime && !state.finished && safetyCounter < 100000) {
      safetyCounter++;

      // Save previous values for edge detection
      Object.assign(prevValues, state.values);

      // Process non-blocking assignments
      if (state.nbUpdates.length > 0) {
        for (const update of state.nbUpdates) {
          setSignal(update.name, update.value, state);
        }
        state.nbUpdates = [];
      }

      // Evaluate continuous assigns
      evalContinuousAssigns(state);

      // Detect changed signals
      const changed = detectEdges(prevValues, state);

      if (changed.length === 0) {
        // Advance time
        state.time += 1;
        continue;
      }

      // Evaluate always blocks triggered by changes
      // For posedge/negedge, check edges
      for (const mod of state.modules) {
        for (const block of mod.alwaysBlocks) {
          let triggered = false;

          for (const item of block.sensitivity) {
            if (item.kind === 'level' && item.signal === '*') {
              triggered = true;
              break;
            }
            if (item.kind === 'posedge' && changed.includes(item.signal)) {
              const prev = prevValues[item.signal] ?? 0;
              const curr = state.values[item.signal] ?? 0;
              if (prev === 0 && curr === 1) { triggered = true; break; }
            }
            if (item.kind === 'negedge' && changed.includes(item.signal)) {
              const prev = prevValues[item.signal] ?? 0;
              const curr = state.values[item.signal] ?? 0;
              if (prev === 1 && curr === 0) { triggered = true; break; }
            }
            // Level sensitivity (combinational)
            if (item.kind === 'level' && changed.includes(item.signal)) {
              triggered = true;
              break;
            }
          }

          if (triggered) {
            for (const stmt of block.statements) {
              execStatement(stmt, state);
            }
          }
        }
      }

      // Process any display outputs
      for (const change of state.changes) {
        if (change.name === '$display' && change.time === state.time) {
          output.push(String(change.value));
        }
      }

      // Advance time
      state.time += 1;
    }

    if (safetyCounter >= 100000) {
      warnings.push('Simulation stopped: maximum iteration count reached');
    }

  } catch (err) {
    errors.push(`Simulation error: ${err instanceof Error ? err.message : String(err)}`);
  }

  const vcd = generateVCD(state, topName);

  return {
    vcd,
    output,
    errors,
    warnings,
    totalTime: state.time,
    signalCount: Object.keys(state.widths).length,
    topModule: topName,
  };
}