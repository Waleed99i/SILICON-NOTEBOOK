import { useState, useMemo } from 'react';
import { ChevronRight, ChevronDown, Signal, Eye, EyeOff } from 'lucide-react';
import type { VCDData, VCDScope } from './types';

interface SignalTreeProps {
  vcdData: VCDData;
  selectedSignals: string[];
  onToggleSignal: (signalId: string) => void;
  onSelectAll: (signalIds: string[]) => void;
  onDeselectAll: () => void;
}

function ScopeNode({
  scope,
  depth,
  selectedSignals,
  onToggleSignal,
  expanded,
  onToggleExpand,
}: {
  scope: VCDScope;
  depth: number;
  selectedSignals: string[];
  onToggleSignal: (id: string) => void;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const hasSignals = scope.signals.length > 0 || scope.children.length > 0;

  if (!hasSignals) return null;

  return (
    <div>
      <button
        onClick={onToggleExpand}
        className="flex items-center gap-1 w-full px-2 py-1 text-xs text-text-secondary hover:bg-bg-hover cursor-pointer transition-colors duration-150"
        style={{ paddingLeft: `${12 + depth * 14}px` }}
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span className="font-medium">{scope.name}</span>
        <span className="text-text-disabled ml-1">
          ({scope.signals.length} sigs)
        </span>
      </button>

      {expanded && (
        <div>
          {scope.signals.map((sig) => {
            const isSelected = selectedSignals.includes(sig.id);
            return (
              <button
                key={sig.id}
                onClick={() => onToggleSignal(sig.id)}
                className={`
                  flex items-center gap-2 w-full px-2 py-1 text-xs cursor-pointer
                  transition-colors duration-150
                  ${isSelected
                    ? 'text-text-primary bg-accent-muted/30'
                    : 'text-text-muted hover:bg-bg-hover'
                  }
                `}
                style={{ paddingLeft: `${24 + depth * 14}px` }}
                title={`${sig.name} [${sig.width > 1 ? `${sig.width}'d` : ''}${sig.type}]`}
              >
                {isSelected ? <Eye size={12} className="text-accent-primary" /> : <EyeOff size={12} />}
                <Signal size={11} className="shrink-0" />
                <span className="truncate">{sig.name.split('.').pop()}</span>
                <span className="text-text-disabled ml-auto text-[10px]">
                  {sig.width > 1 ? `[${sig.width}:0]` : ''}
                </span>
              </button>
            );
          })}

          {scope.children.map((child) => (
            <ScopeNode
              key={child.name}
              scope={child}
              depth={depth + 1}
              selectedSignals={selectedSignals}
              onToggleSignal={onToggleSignal}
              expanded={expanded}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SignalTree({
  vcdData,
  selectedSignals,
  onToggleSignal,
  onSelectAll,
  onDeselectAll,
}: SignalTreeProps) {
  const [expandedScopes, setExpandedScopes] = useState<Set<string>>(new Set(['root']));

  const allSignalIds = useMemo(() => {
    return Array.from(vcdData.signals.keys());
  }, [vcdData]);

  const toggleScope = (name: string) => {
    setExpandedScopes((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div className="flex flex-col h-full bg-bg-primary border-r border-border-default">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border-default">
        <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Signals</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onSelectAll(allSignalIds)}
            className="px-2 py-0.5 text-[10px] text-accent-primary hover:bg-accent-muted/20 rounded cursor-pointer transition-colors"
            title="Select all signals"
          >
            All
          </button>
          <button
            onClick={onDeselectAll}
            className="px-2 py-0.5 text-[10px] text-text-muted hover:text-text-secondary hover:bg-bg-hover rounded cursor-pointer transition-colors"
            title="Deselect all signals"
          >
            None
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-2 py-1.5 border-b border-border-default">
        <input
          type="text"
          placeholder="Search signals..."
          className="w-full px-2 py-1 text-xs bg-bg-tertiary border border-border-default rounded
                     text-text-primary placeholder:text-text-disabled
                     focus:outline-none focus:border-accent-primary transition-colors"
        />
      </div>

      {/* Signal list */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <ScopeNode
          scope={vcdData.scope}
          depth={0}
          selectedSignals={selectedSignals}
          onToggleSignal={onToggleSignal}
          expanded={expandedScopes.has('root')}
          onToggleExpand={() => toggleScope('root')}
        />
      </div>

      {/* Status bar */}
      <div className="px-3 py-1.5 border-t border-border-default text-[10px] text-text-disabled">
        {selectedSignals.length} / {allSignalIds.length} selected
      </div>
    </div>
  );
}