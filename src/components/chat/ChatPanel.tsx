import { useProjectStore } from '../../stores/projectStore';
import { supabase } from '../../lib/supabase';
import { useState, useCallback, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Send, Loader2, Trash2, MessageSquare, Sparkles } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface ChatPanelProps {
  projectId: string;
  projectName: string;
  /** If true, renders inside an isolated panel shell (for RightPanel use). If false, renders full-size (for ChatPage use). */
  compact?: boolean;
}

export default function ChatPanel({ projectId, projectName, compact = false }: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load chat messages from store on mount
  useEffect(() => {
    const stored = useProjectStore.getState().getChatMessages(projectId);
    if (stored && stored.length > 0) {
      setMessages(stored.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.createdAt,
      })));
    }
  }, [projectId]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    setInput('');

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    // Persist user message
    const store = useProjectStore.getState();
    store.addChatMessage(projectId, { role: userMsg.role, content: userMsg.content });

    // Build project context with file info
    const project = store.projects.find((p) => p.id === projectId);
    const projectFiles = store.files[projectId] || [];

    const fileSummary = projectFiles.length > 0
      ? projectFiles.map((f) => `  - ${f.name}${f.folderId ? ` (in folder ${f.folderId})` : ''} (${f.fileType})`).join('\n')
      : 'No files yet.';

    const projectContext = {
      name: project?.name || projectName,
      description: project?.description,
      file_summary: fileSummary,
    };

    const files = projectFiles.map((f) => ({
      name: f.name,
      path: `${f.folderId ? f.folderId + '/' : ''}${f.name}`,
      type: f.fileType,
    }));

    try {
      const { data, error } = await supabase.functions.invoke('ai-chat', {
        body: {
          message: text,
          history: messages.concat(userMsg).map((m) => ({ role: m.role, content: m.content })),
          project_context: projectContext,
          files,
          language: 'systemverilog',
        },
      });

      if (error) throw new Error(error.message || 'Failed to get response');

      const responseText = data?.response || 'No response received.';

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: responseText,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      store.addChatMessage(projectId, { role: assistantMsg.role, content: assistantMsg.content });
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `**Error:** ${err instanceof Error ? err.message : 'Something went wrong. Please try again.'}`,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [input, isLoading, messages, projectId, projectName]);

  const clearChat = useCallback(() => {
    setMessages([]);
    useProjectStore.getState().clearChat(projectId);
  }, [projectId]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }, [sendMessage]);

  // --- Empty state ---
  if (messages.length === 0 && !isLoading) {
    return (
      <div className={`flex flex-col ${compact ? 'h-full' : 'h-full'}`}>
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12">
          <div className={`rounded-full bg-accent-subtle flex items-center justify-center mb-4 ${compact ? 'w-12 h-12' : 'w-16 h-16'}`}>
            <MessageSquare size={compact ? 22 : 28} className="text-accent-primary" />
          </div>
          <h3 className={`font-medium text-text-primary mb-1 ${compact ? 'text-sm' : 'text-lg'}`}>
            Chat with your code
          </h3>
          <p className={`text-text-muted max-w-[280px] leading-relaxed ${compact ? 'text-xs' : 'text-sm'}`}>
            Ask questions about your design, get help debugging, or brainstorm architecture ideas with the AI assistant.
          </p>
        </div>

        {/* Input at bottom */}
        <div className="p-3 border-t border-panel-header">
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about your project..."
              rows={compact ? 2 : 3}
              className="flex-1 bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled resize-none focus:outline-none focus:border-accent-primary focus:ring-1 focus:ring-accent-primary transition-colors"
              aria-label="Chat message"
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim()}
              className="p-2.5 rounded-lg bg-accent-primary text-white hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Active chat ---
  return (
    <div className={`flex flex-col ${compact ? 'h-full' : 'h-full'}`}>
      {/* Message list */}
      <div className={`flex-1 overflow-y-auto ${compact ? 'px-3 py-3' : 'px-6 py-6'} space-y-4`}>
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`leading-relaxed ${
                compact ? 'max-w-[85%] text-sm' : 'max-w-[75%] text-base'
              } rounded-2xl px-4 py-2.5 ${
                msg.role === 'user'
                  ? 'bg-accent-primary text-white rounded-br-md'
                  : 'bg-bg-secondary border border-border-default text-text-secondary rounded-bl-md'
              }`}
            >
              {msg.role === 'assistant' ? (
                <div className={`prose prose-invert max-w-none [&_code]:rounded [&_code]:bg-bg-hover [&_code]:px-1 [&_pre]:bg-bg-primary [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:border [&_pre]:border-border-default [&_p]:text-text-secondary [&_strong]:text-text-primary ${
                  compact ? 'prose-sm' : ''
                }`}>
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-white/90">{msg.content}</p>
              )}
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-bg-secondary border border-border-default rounded-2xl rounded-bl-md px-4 py-3">
              <div className="flex items-center gap-2">
                <Loader2 size={14} className="text-accent-primary animate-spin" />
                <span className="text-xs text-text-muted">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className={`border-t border-panel-header ${compact ? 'p-3' : 'p-4'}`}>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything..."
            rows={compact ? 2 : 3}
            className="flex-1 bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled resize-none focus:outline-none focus:border-accent-primary focus:ring-1 focus:ring-accent-primary transition-colors"
            aria-label="Chat message"
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || isLoading}
            className="p-2.5 rounded-lg bg-accent-primary text-white hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
            aria-label="Send message"
          >
            {isLoading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Send size={15} />
            )}
          </button>
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="p-2.5 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
              aria-label="Clear chat"
              title="Clear conversation"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}