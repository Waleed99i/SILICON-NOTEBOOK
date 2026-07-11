/* ─── AI Waveform Q&A Panel ─── */

import { useState, useRef, useEffect } from 'react';
import { Brain, Send, Loader2, AlertCircle, MessageSquare, X, ChevronRight, Sparkles } from 'lucide-react';
import type { VCDData } from './types';
import { supabase } from '../../lib/supabase';

interface QAEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
}

interface WaveformQAPanelProps {
  vcdData: VCDData;
  selectedSignals: string[];
  isOpen: boolean;
  onClose: () => void;
}

export default function WaveformQAPanel({
  vcdData,
  selectedSignals,
  isOpen,
  onClose,
}: WaveformQAPanelProps) {
  const [entries, setEntries] = useState<QAEntry[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSentContext, setHasSentContext] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Auto-send context introduction when first opened
  useEffect(() => {
    if (isOpen && !hasSentContext && vcdData.isParsed && selectedSignals.length > 0) {
      const introEntry: QAEntry = {
        id: 'context-intro',
        role: 'assistant',
        content: `I've loaded the waveform with **${vcdData.signals.size} signals** (${selectedSignals.length} visible) spanning **${vcdData.maxTime - vcdData.minTime} ${vcdData.timescaleUnit}**.

You can ask me questions like:
- *"Why does signal X stay low after reset?"*
- *"What happens on the first clock edge?"*
- *"Is there a timing violation between X and Y?"*
- *"Walk me through what happens during the handshake"*
- *"Are there any glitches or race conditions?"*`,
      };
      setEntries([introEntry]);
      setHasSentContext(true);
    }
  }, [isOpen, hasSentContext, vcdData, selectedSignals]);

  const askQuestion = async () => {
    const question = input.trim();
    if (!question || isLoading) return;

    const userEntry: QAEntry = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
    };

    setEntries((prev) => [...prev, userEntry]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      // Build history from previous entries
      const history = entries
        .filter((e) => e.id !== 'context-intro' && !e.error)
        .map((e) => ({ role: e.role, content: e.content }));

      // Convert VCD data to compact payload
      const signals = Array.from(vcdData.signals.values()).map((s) => ({
        id: s.id,
        name: s.name,
        width: s.width,
        type: s.type,
      }));

      const changes = vcdData.changes.slice(0, 5000); // Limit to 5k changes for performance

      const { data, error: invokeError } = await supabase.functions.invoke('analyze-waveform', {
        body: {
          question,
          signals,
          changes,
          selectedSignalIds: selectedSignals,
          timescale: vcdData.timescale,
          timescaleUnit: vcdData.timescaleUnit,
          duration: vcdData.maxTime - vcdData.minTime,
          minTime: vcdData.minTime,
          maxTime: vcdData.maxTime,
          history,
        },
      });

      if (invokeError) {
        throw new Error(invokeError.message || 'Failed to analyze waveform');
      }

      if (data.error) {
        throw new Error(data.error);
      }

      const assistantEntry: QAEntry = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: data.response || 'No analysis was generated. Please try rephrasing your question.',
      };

      setEntries((prev) => [...prev, assistantEntry]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(errMsg);

      const errorEntry: QAEntry = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `I couldn't analyze the waveform: **${errMsg}**\n\nTry again or rephrase your question.`,
        error: true,
      };

      setEntries((prev) => [...prev, errorEntry]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      askQuestion();
    }
  };

  // Suggestion chips
  const suggestions = [
    "What happened at the first clock edge?",
    "Are there any signals stuck at reset?",
    "Is there a timing violation?",
    "Walk me through the first transaction",
  ];

  return (
    <div
      className={`
        flex flex-col h-full border-l border-border-default bg-bg-primary
        transition-all duration-300 ease-out overflow-hidden
        ${isOpen ? 'w-[380px] opacity-100' : 'w-0 opacity-0 border-l-0'}
      `}
    >
      {isOpen && (
        <>
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-default shrink-0">
            <div className="flex items-center gap-2">
              <Brain size={16} className="text-accent-primary" />
              <span className="text-sm font-semibold text-text-primary">AI Waveform Analysis</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
              title="Close panel"
              aria-label="Close waveform analysis panel"
            >
              <X size={16} />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin" role="log" aria-live="polite">
            {entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full px-6 text-center">
                <Sparkles size={36} className="text-accent-primary/50 mb-3" />
                <p className="text-sm text-text-secondary font-medium">Ask about your waveform</p>
                <p className="text-xs text-text-disabled mt-1 max-w-[260px]">
                  The AI analyzes signal transitions, timing, and patterns to explain behavior
                </p>
              </div>
            ) : (
              <div className="px-3 py-3 space-y-3">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex gap-2 ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {entry.role === 'assistant' && (
                      <div className="shrink-0 mt-1">
                        <Brain size={14} className="text-accent-primary" />
                      </div>
                    )}

                    <div
                      className={`
                        max-w-[85%] rounded-lg px-3 py-2 text-sm leading-relaxed
                        ${
                          entry.role === 'user'
                            ? 'bg-accent-primary/15 text-text-primary rounded-br-sm'
                            : entry.error
                              ? 'bg-red-500/10 text-text-primary border border-red-500/20 rounded-bl-sm'
                              : 'bg-bg-secondary text-text-primary border border-border-default/50 rounded-bl-sm'
                        }
                      `}
                    >
                      <div className="prose prose-sm prose-invert max-w-none">
                        <ResponseContent content={entry.content} />
                      </div>
                    </div>

                    {entry.role === 'user' && (
                      <div className="shrink-0 mt-1">
                        <MessageSquare size={14} className="text-text-muted" />
                      </div>
                    )}
                  </div>
                ))}

                {isLoading && (
                  <div className="flex gap-2 justify-start">
                    <div className="shrink-0 mt-1">
                      <Brain size={14} className="text-accent-primary" />
                    </div>
                    <div className="max-w-[85%] rounded-lg px-3 py-2 bg-bg-secondary border border-border-default/50 rounded-bl-sm">
                      <div className="flex items-center gap-2 text-text-muted">
                        <Loader2 size={14} className="animate-spin" />
                        <span className="text-xs">Analyzing signals...</span>
                      </div>
                    </div>
                  </div>
                )}

                {error && !isLoading && (
                  <div className="flex items-start gap-2 px-3 py-2 bg-red-500/5 border border-red-500/20 rounded-lg">
                    <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-400" />
                    <p className="text-xs text-red-300">{error}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Suggestions (show only when no messages) */}
          {entries.length <= 1 && (
            <div className="px-3 py-2 border-t border-border-default/50">
              <p className="text-[10px] text-text-disabled uppercase tracking-wider font-medium mb-2">
                Suggested questions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setInput(s);
                      inputRef.current?.focus();
                    }}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] text-text-muted hover:text-text-primary 
                               bg-bg-tertiary hover:bg-bg-hover rounded-full transition-colors cursor-pointer border border-border-default/30"
                  >
                    <ChevronRight size={10} />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="px-3 py-2 border-t border-border-default bg-bg-secondary shrink-0">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about this waveform..."
                rows={1}
                disabled={isLoading}
                className="flex-1 resize-none px-3 py-2 text-sm bg-bg-tertiary border border-border-default rounded-lg
                           text-text-primary placeholder:text-text-disabled
                           focus:outline-none focus:border-accent-primary transition-colors
                           disabled:opacity-50 disabled:cursor-not-allowed
                           max-h-24 overflow-y-auto"
                aria-label="Ask a question about the waveform"
              />
              <button
                onClick={askQuestion}
                disabled={!input.trim() || isLoading}
                className="p-2 rounded-lg bg-accent-primary text-white hover:bg-accent-primary/90 
                           disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150
                           active:scale-95 cursor-pointer shrink-0"
                title="Send question"
                aria-label="Send question about waveform"
              >
                {isLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Send size={16} />
                )}
              </button>
            </div>
            <p className="text-[10px] text-text-disabled mt-1 px-1">
              Press Enter to send · Shift+Enter for newline
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/* ─── Simple Markdown-ish Response Renderer ─── */

function ResponseContent({ content }: { content: string }) {
  // Split by code blocks
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('```')) {
          // Code block
          const lines = part.slice(3, -3).split('\n');
          const lang = lines[0]?.trim() || '';
          const code = lines.slice(1).join('\n').trim();
          return (
            <pre
              key={i}
              className="my-2 px-3 py-2 bg-bg-tertiary rounded-lg overflow-x-auto text-xs text-text-secondary font-mono leading-relaxed"
            >
              <code>{code || lines.slice(1).join('\n') || lines[0]}</code>
            </pre>
          );
        }

        // Render inline markdown
        return <MarkdownText key={i} text={part} />;
      })}
    </>
  );
}

function MarkdownText({ text }: { text: string }) {
  // Bold: **text**
  const segments = text.split(/(\*\*[^*]+\*\*)/g);

  return (
    <span>
      {segments.map((seg, i) => {
        if (seg.startsWith('**') && seg.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-text-primary">
              {seg.slice(2, -2)}
            </strong>
          );
        }
        // Inline code: `code`
        const codeParts = seg.split(/(`[^`]+`)/g);
        return (
          <span key={i}>
            {codeParts.map((cp, j) => {
              if (cp.startsWith('`') && cp.endsWith('`')) {
                return (
                  <code
                    key={j}
                    className="px-1 py-0.5 bg-bg-tertiary rounded text-xs text-accent-secondary font-mono"
                  >
                    {cp.slice(1, -1)}
                  </code>
                );
              }
              return <span key={j}>{cp}</span>;
            })}
          </span>
        );
      })}
    </span>
  );
}