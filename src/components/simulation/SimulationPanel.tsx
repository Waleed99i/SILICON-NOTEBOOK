import { useState, useCallback, useMemo, useRef } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUIStore } from '../../stores/uiStore';
import { parseVerilog } from '../../lib/simulator/parser';
import { runSimulation, type SimResult } from '../../lib/simulator/engine';
import {
  Play,
  Square,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileCode2,
  Activity,
  Terminal,
  ChevronDown,
  ChevronRight,
  Bug,
  RefreshCw,
  Copy,
  Download,
} from 'lucide-react';

type SimPhase = 'idle' | 'parsing' | 'compiling' | 'simulating' | 'done' | 'error';

interface LogEntry {
  type: 'info' | 'warn' | 'error' | 'output';
  message: string;
  time: number;
}

export default function SimulationPanel() {
  const activeProjectId = useUIStore((s) => s.activeProjectId);
  const files = useProjectStore((s) => s.files);
  const openFile = useProjectStore((s) => s.openFile);
  const setActiveTab = useProjectStore((s) => s.setActiveTab);
  const editorContent = useProjectStore((s) => s.editorContent);

  const [phase, setPhase] = useState<SimPhase>('idle');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [result, setResult] = useState<SimResult | null>(null);
  const [showLogs, setShowLogs] = useState(true);
  const [showResults, setShowResults] = useState(true);
  const simIdRef = useRef(0);

  // Find RTL files in the active project
  const rtlFiles = useMemo(() => {
    if (!activeProjectId) return [];
    const projectFiles = files[activeProjectId] ?? [];
    return projectFiles.filter((f) =>
      ['v', 'sv', 'svh', 'vh'].includes(f.fileType)
    );
  }, [activeProjectId, files]);

  const addLog = useCallback((type: LogEntry['type'], message: string) => {
    setLogs((prev) => [...prev, { type, message, time: Date.now() }]);
  }, []);

  const handleSimulate = useCallback(async () => {
    if (!activeProjectId) return;

    const simId = ++simIdRef.current;
    setPhase('parsing');
    setLogs([]);
    setResult(null);

    addLog('info', '=== Simulation Started ===');

    // Collect all RTL source code
    const sources: Array<{ name: string; content: string }> = [];
    for (const file of rtlFiles) {
      const content = editorContent[file.id] ?? file.content ?? '';
      if (content.trim()) {
        sources.push({ name: file.name, content });
        addLog('info', `Found source: ${file.name} (${content.length} bytes)`);
      }
    }

    if (sources.length === 0) {
      addLog('error', 'No RTL source files found in the active project.');
      setPhase('error');
      return;
    }

    setPhase('compiling');

    // Parse all source files
    const allModules: any[] = [];
    const parseErrors: string[] = [];

    for (const src of sources) {
      try {
        addLog('info', `Parsing ${src.name}...`);
        const parsed = parseVerilog(src.content);
        allModules.push(...parsed.modules);
        addLog('info', `  -> Found ${parsed.modules.length} module(s)`);
      } catch (err) {
        const msg = `Parse error in ${src.name}: ${err instanceof Error ? err.message : String(err)}`;
        parseErrors.push(msg);
        addLog('error', msg);
      }
    }

    if (allModules.length === 0) {
      addLog('error', 'No modules could be parsed. Check your code for syntax errors.');
      setPhase('error');
      return;
    }

    // List discovered modules
    addLog('info', `Discovered ${allModules.length} module(s):`);
    for (const mod of allModules) {
      const ports = mod.ports.map((p: any) => `${p.direction} ${p.name}`).join(', ');
      addLog('info', `  - ${mod.name} (${ports || 'no ports'})`);
    }

    setPhase('simulating');
    addLog('info', 'Starting simulation...');

    try {
      const simResult = runSimulation({ modules: allModules }, 5000);

      if (simResult.errors.length > 0) {
        for (const err of simResult.errors) {
          addLog('error', err);
        }
      }

      if (simResult.warnings.length > 0) {
        for (const warn of simResult.warnings) {
          addLog('warn', warn);
        }
      }

      for (const line of simResult.output) {
        addLog('output', line);
      }

      addLog('info', `Simulation completed: ${simResult.totalTime} time units, ${simResult.signalCount} signals`);
      addLog('info', `Top module: ${simResult.topModule}`);

      setResult(simResult);

      if (simResult.errors.length > 0) {
        setPhase('error');
      } else {
        setPhase('done');
      }
    } catch (err) {
      addLog('error', `Simulation failed: ${err instanceof Error ? err.message : String(err)}`);
      setPhase('error');
    }
  }, [activeProjectId, rtlFiles, editorContent, addLog]);

  const handleOpenWaveform = useCallback(() => {
    if (!result?.vcd || !activeProjectId) return;

    // Create a virtual VCD file and open it
    const vcdFileName = `${result.topModule}_sim.vcd`;
    const vcdFileId = `vcd://sim/${activeProjectId}`;

    // Store VCD content in editor content
    useProjectStore.getState().setEditorContent(vcdFileId, result.vcd);

    // Open it as a tab
    openFile(activeProjectId, {
      id: vcdFileId,
      name: vcdFileName,
      fileType: 'vcd',
      folderId: null,
      content: result.vcd,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }, [result, activeProjectId, openFile]);

  const handleCopyVCD = useCallback(() => {
    if (!result?.vcd) return;
    navigator.clipboard.writeText(result.vcd).then(() => {
      addLog('info', 'VCD data copied to clipboard');
    });
  }, [result, addLog]);

  const handleClear = useCallback(() => {
    setPhase('idle');
    setLogs([]);
    setResult(null);
  }, []);

  const formatTime = (t: number) => {
    const d = new Date(t);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}.${d.getMilliseconds().toString().padStart(3, '0')}`;
  };

  const isRunning = phase === 'parsing' || phase === 'compiling' || phase === 'simulating';

  return (
    <div className="flex flex-col h-full bg-bg-primary">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border-default flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Terminal size={16} className="text-accent-primary" />
          <h3 className="text-sm font-medium text-text-primary">Compile & Simulate</h3>
        </div>
        <div className="flex items-center gap-1">
          {phase !== 'idle' && (
            <button
              onClick={handleClear}
              className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-all duration-150 cursor-pointer"
              aria-label="Clear simulation"
              title="Clear"
            >
              <RefreshCw size={14} />
            </button>
          )}
        </div>
      </div>

      {/* File list */}
      <div className="px-4 py-2 border-b border-border-default shrink-0">
        <p className="text-xs text-text-muted mb-1.5">
          {rtlFiles.length > 0
            ? `${rtlFiles.length} RTL file(s) in project`
            : 'No RTL files in project'}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {rtlFiles.slice(0, 8).map((f) => (
            <span
              key={f.id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-bg-secondary text-text-muted border border-border-default"
            >
              <FileCode2 size={10} className="text-info" />
              {f.name}
            </span>
          ))}
          {rtlFiles.length > 8 && (
            <span className="text-[10px] text-text-muted px-1">+{rtlFiles.length - 8} more</span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className="px-4 py-3 border-b border-border-default shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={handleSimulate}
            disabled={isRunning || rtlFiles.length === 0}
            className={`
              flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium
              transition-all duration-150 cursor-pointer
              ${isRunning || rtlFiles.length === 0
                ? 'bg-bg-disabled text-text-disabled cursor-not-allowed'
                : 'bg-accent-primary text-white hover:bg-accent-hover active:scale-[0.97]'
              }
            `}
          >
            {isRunning ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                {phase === 'parsing' ? 'Parsing...' : phase === 'compiling' ? 'Compiling...' : 'Simulating...'}
              </>
            ) : (
              <>
                <Play size={14} />
                Run Simulation
              </>
            )}
          </button>

          {result && !isRunning && (
            <button
              onClick={handleOpenWaveform}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium
                bg-bg-secondary text-text-primary border border-border-default
                hover:bg-bg-hover transition-all duration-150 cursor-pointer active:scale-[0.97]"
            >
              <Activity size={14} />
              View Waveform
            </button>
          )}
        </div>
      </div>

      {/* Logs section */}
      {logs.length > 0 && (
        <div className="flex-1 flex flex-col min-h-0">
          <button
            onClick={() => setShowLogs(!showLogs)}
            className="flex items-center gap-1 px-4 py-1.5 text-xs text-text-muted hover:text-text-primary
              border-b border-border-default transition-colors duration-150 cursor-pointer shrink-0"
          >
            {showLogs ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <span className="font-medium">Console ({logs.length})</span>
            {phase === 'done' && <CheckCircle2 size={12} className="ml-1 text-success" />}
            {phase === 'error' && <AlertCircle size={12} className="ml-1 text-danger" />}
          </button>

          {showLogs && (
            <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] leading-relaxed bg-[#0d1117]">
              {logs.map((entry, idx) => {
                let color = 'text-[#c9d1d9]';
                let prefix = '>';
                if (entry.type === 'warn') { color = 'text-[#d29922]'; prefix = '!'; }
                if (entry.type === 'error') { color = 'text-[#ff7b72]'; prefix = '✗'; }
                if (entry.type === 'output') { color = 'text-[#3fb950]'; prefix = '›'; }

                return (
                  <div key={idx} className={`${color} whitespace-pre-wrap break-all`}>
                    <span className="text-[#6e7681]">[{formatTime(entry.time)}]</span>{' '}
                    <span className="text-[#6e7681]">{prefix}</span>{' '}
                    {entry.message}
                  </div>
                );
              })}
              {isRunning && (
                <div className="text-[#58a6ff]">
                  <span className="animate-pulse">▊</span>
                </div>
              )}
            </div>
          )}

          {/* Results section */}
          {result && !isRunning && (
            <>
              <button
                onClick={() => setShowResults(!showResults)}
                className="flex items-center gap-1 px-4 py-1.5 text-xs text-text-muted hover:text-text-primary
                  border-t border-border-default transition-colors duration-150 cursor-pointer shrink-0"
              >
                {showResults ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span className="font-medium">Results</span>
              </button>

              {showResults && (
                <div className="p-3 border-t border-border-default overflow-y-auto shrink-0">
                  {result.errors.length > 0 && (
                    <div className="mb-2 p-2 rounded bg-danger/10 border border-danger/20">
                      <p className="text-xs font-medium text-danger mb-1">
                        {result.errors.length} Error(s)
                      </p>
                      {result.errors.map((err, i) => (
                        <p key={i} className="text-[11px] text-danger/80 font-mono">{err}</p>
                      ))}
                    </div>
                  )}

                  {result.warnings.length > 0 && (
                    <div className="mb-2 p-2 rounded bg-warning/10 border border-warning/20">
                      <p className="text-xs font-medium text-warning mb-1">
                        {result.warnings.length} Warning(s)
                      </p>
                      {result.warnings.map((warn, i) => (
                        <p key={i} className="text-[11px] text-warning/80 font-mono">{warn}</p>
                      ))}
                    </div>
                  )}

                  {/* Summary stats */}
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <div className="p-2 rounded bg-bg-secondary border border-border-default">
                      <p className="text-[10px] text-text-muted">Simulation Time</p>
                      <p className="text-sm font-mono text-text-primary">{result.totalTime} ns</p>
                    </div>
                    <div className="p-2 rounded bg-bg-secondary border border-border-default">
                      <p className="text-[10px] text-text-muted">Signals</p>
                      <p className="text-sm font-mono text-text-primary">{result.signalCount}</p>
                    </div>
                  </div>

                  {/* VCD actions */}
                  {result.vcd && (
                    <div className="flex gap-2">
                      <button
                        onClick={handleOpenWaveform}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium
                          bg-accent-primary text-white hover:bg-accent-hover transition-all duration-150 cursor-pointer active:scale-[0.97]"
                      >
                        <Activity size={14} />
                        Open Waveform Viewer
                      </button>
                      <button
                        onClick={handleCopyVCD}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium
                          bg-bg-secondary text-text-primary border border-border-default
                          hover:bg-bg-hover transition-all duration-150 cursor-pointer active:scale-[0.97]"
                      >
                        <Copy size={14} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Empty state */}
      {phase === 'idle' && rtlFiles.length === 0 && (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-xs">
            <Bug size={28} className="mx-auto mb-2 text-text-disabled" />
            <p className="text-sm text-text-muted">No RTL files to simulate</p>
            <p className="text-xs text-text-disabled mt-1">
              Upload .v, .sv, .svh, or .vh files to your project, then click "Run Simulation".
            </p>
          </div>
        </div>
      )}

      {phase === 'idle' && rtlFiles.length > 0 && (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-xs">
            <Play size={28} className="mx-auto mb-2 text-text-muted" />
            <p className="text-sm text-text-muted">Ready to simulate</p>
            <p className="text-xs text-text-disabled mt-1">
              Click "Run Simulation" to compile and simulate {rtlFiles.length} RTL file(s).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}