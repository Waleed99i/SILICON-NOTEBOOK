import { useUIStore } from '../../stores/uiStore';
import { useProjectStore } from '../../stores/projectStore';
import { supabase } from '../../lib/supabase';
import { getEditorSelection } from '../../lib/editorBridge';
import { Sparkles, PanelRightClose, Loader2, AlertCircle, CheckCircle, RotateCcw, MessageSquare } from 'lucide-react';
import { useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import ChatPanel from '../chat/ChatPanel';

export default function RightPanel() {
  const { rightPanelOpen, setRightPanelOpen, activeView, activeProjectId } = useUIStore();
  const projects = useProjectStore((s) => s.projects);
  const [activeTab, setActiveTab] = useState<'actions' | 'chat'>('actions');

  if (!rightPanelOpen) return null;

  const activeProject = projects.find((p) => p.id === activeProjectId);

  return (
    <aside className="w-[var(--spacing-panel-right)] bg-panel-bg border-l border-panel-border flex flex-col shrink-0 overflow-hidden">
      {/* Panel Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-panel-header bg-panel-header">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-accent-primary" />
          <span className="text-sm font-medium text-text-primary">AI Assistant</span>
        </div>
        <button
          onClick={() => setRightPanelOpen(false)}
          className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-150 cursor-pointer"
          title="Close panel"
          aria-label="Close AI panel"
        >
          <PanelRightClose size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-panel-header">
        <button
          onClick={() => setActiveTab('actions')}
          className={`flex-1 py-2 text-xs font-medium transition-colors duration-150 cursor-pointer ${
            activeTab === 'actions'
              ? 'text-accent-primary border-b-2 border-accent-primary'
              : 'text-text-muted hover:text-text-secondary'
          }`}
        >
          Actions
        </button>
        <button
          onClick={() => setActiveTab('chat')}
          className={`flex-1 py-2 text-xs font-medium transition-colors duration-150 cursor-pointer ${
            activeTab === 'chat'
              ? 'text-accent-primary border-b-2 border-accent-primary'
              : 'text-text-muted hover:text-text-secondary'
          }`}
        >
          Chat
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'actions' && (
          <div>
            {activeView === 'editor' ? (
              <ActionsPanel activeProjectName={activeProject?.name ?? ''} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center py-12">
                <Sparkles size={28} className="text-text-disabled mb-3" />
                <p className="text-sm text-text-muted">Open the Editor</p>
                <p className="text-xs text-text-disabled mt-1">
                  Select code to see AI actions
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'chat' && (
          activeProjectId ? (
            <ChatPanel projectId={activeProjectId} projectName={activeProject?.name ?? ''} />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-12">
              <MessageSquare size={28} className="text-text-disabled mb-3" />
              <p className="text-sm text-text-muted">No project selected</p>
              <p className="text-xs text-text-disabled mt-1">
                Select a project to start chatting
              </p>
            </div>
          )
        )}
      </div>
    </aside>
  );
}

/* ─── Editor AI Actions ─── */

const actions = [
  { id: 'explain', label: 'Explain Code', description: 'Get a plain-English explanation of the selected code' },
  { id: 'add-comments', label: 'Add Comments', description: 'Auto-generate comments for the selected code' },
  { id: 'generate-docs', label: 'Generate Documentation', description: 'Create module-level documentation' },
  { id: 'generate-testbench', label: 'Generate Testbench', description: 'Generate a testbench for the module' },
  { id: 'suggest-improvements', label: 'Suggest Improvements', description: 'Get suggestions for optimization and best practices' },
];

function ActionsPanel({ activeProjectName }: { activeProjectName: string }) {
  const [actionsState, setActionsState] = useState<Record<string, { actionId: string; state: 'idle' | 'loading' | 'success' | 'error'; result: string; error?: string }>>({});

  const handleAction = useCallback(async (actionId: string) => {
    // Get selected code from the editor
    const code = getEditorSelection();
    if (!code.trim()) {
      setActionsState((prev) => ({
        ...prev,
        [actionId]: { actionId, state: 'error' as const, result: '', error: 'No code selected. Select code in the editor first.' },
      }));
      return;
    }

    // Map UI action ID to edge function action type
    const actionTypeMap: Record<string, string> = {
      'explain': 'explain',
      'add-comments': 'add_comments',
      'generate-docs': 'generate_docs',
      'generate-testbench': 'generate_testbench',
      'suggest-improvements': 'suggest_improvements',
    };

    setActionsState((prev) => ({
      ...prev,
      [actionId]: { actionId, state: 'loading' as const, result: '' },
    }));

    try {
      const { data, error } = await supabase.functions.invoke('ai-code-action', {
        body: {
          action_type: actionTypeMap[actionId],
          code,
          language: 'systemverilog',
          project_context: activeProjectName ? `Project: ${activeProjectName}` : undefined,
        },
      });

      if (error) {
        throw new Error(error.message || 'Failed to get AI response');
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      setActionsState((prev) => ({
        ...prev,
        [actionId]: { actionId, state: 'success' as const, result: data.response || 'No response received.' },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setActionsState((prev) => ({
        ...prev,
        [actionId]: { actionId, state: 'error' as const, result: '', error: message },
      }));
    }
  }, [activeProjectName]);

  const clearResult = useCallback((actionId: string) => {
    setActionsState((prev) => {
      const next = { ...prev };
      delete next[actionId];
      return next;
    });
  }, []);

  return (
    <div className="space-y-3">
      <p className="text-xs text-text-muted mb-3">
        Select code in the editor, then choose an action:
      </p>
      {actions.map((action) => {
        const state = actionsState[action.id];

        return (
          <div key={action.id}>
            <button
              onClick={() => handleAction(action.id)}
              disabled={state?.state === 'loading'}
              className={`w-full text-left p-3 rounded-lg border transition-all duration-150 cursor-pointer group disabled:cursor-not-allowed ${
                state?.state === 'success'
                  ? 'bg-accent-subtle border-accent-primary'
                  : state?.state === 'error'
                  ? 'bg-bg-secondary border-error hover:border-error'
                  : 'bg-bg-secondary border-border-default hover:border-accent-primary hover:bg-accent-subtle'
              }`}
              title={action.description}
              aria-label={action.label}
            >
              <div className="flex items-center gap-2">
                {state?.state === 'loading' ? (
                  <Loader2 size={14} className="text-accent-primary animate-spin shrink-0" />
                ) : state?.state === 'success' ? (
                  <CheckCircle size={14} className="text-success shrink-0" />
                ) : state?.state === 'error' ? (
                  <AlertCircle size={14} className="text-error shrink-0" />
                ) : (
                  <Sparkles size={14} className="text-accent-primary shrink-0" />
                )}
                <span className={`text-sm font-medium transition-colors ${
                  state?.state === 'success'
                    ? 'text-accent-primary'
                    : 'text-text-primary group-hover:text-accent-primary'
                }`}>
                  {action.label}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                {action.description}
              </p>
            </button>

            {/* Result display */}
            {state && (state.state === 'success' || state.state === 'error') && (
              <div className={`mt-2 p-3 rounded-lg border text-sm ${
                state.state === 'success'
                  ? 'bg-bg-secondary border-border-default'
                  : 'bg-bg-secondary border-error/30'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-xs font-medium ${
                    state.state === 'success' ? 'text-success' : 'text-error'
                  }`}>
                    {state.state === 'success' ? 'Response' : 'Error'}
                  </span>
                  <button
                    onClick={() => clearResult(action.id)}
                    className="text-text-muted hover:text-text-primary transition-colors p-0.5 rounded cursor-pointer"
                    aria-label="Clear result"
                    title="Clear result"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
                {state.state === 'success' ? (
                  <div className="prose prose-sm prose-invert max-w-none text-text-secondary [&_code]:text-xs [&_pre]:bg-bg-primary [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:border [&_pre]:border-border-default [&_code]:bg-bg-hover [&_code]:px-1 [&_code]:rounded">
                    <ReactMarkdown>{state.result}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-xs text-error">{state.error}</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}