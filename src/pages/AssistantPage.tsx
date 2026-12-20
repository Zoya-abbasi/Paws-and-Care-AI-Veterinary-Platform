import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  Plug,
  Send,
  ShieldAlert,
  Trash2,
  User,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ChatMessage, Conversation, McpStatusResponse, NavPage } from '../../shared/types';
import { api } from '../lib/api';
import { ASSETS } from '../lib/assets';
import { extractResultText, formatRelativeTime, isSafeHttpUrl } from '../lib/toolUtils';
import { SafeImage } from '../components/SafeImage';

const SUGGESTED_PROMPTS = [
  'Book an appointment',
  'Check vaccination prices',
  'Find grooming services',
  'Check boarding information',
  "Calculate my pet's treatment cost",
  'Ask a general pet care question',
];

interface AssistantPageProps {
  mcpStatus: McpStatusResponse;
  onOpenConnect: () => void;
  onNavigate: (page: NavPage) => void;
  onActivityChanged: () => void;
}

export function AssistantPage({ mcpStatus, onOpenConnect, onNavigate, onActivityChanged }: AssistantPageProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    try {
      const data = await api.getConversations();
      setConversations(data.conversations);
      if (!activeId && data.conversations.length > 0) {
        setActiveId(data.conversations[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversation?.messages.length, sending]);

  const handleNewConversation = () => {
    setActiveId(null);
    setError(null);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) setActiveId(null);
    } catch {
      // ignore
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;
    setError(null);
    setInput('');
    setSending(true);

    const tempUserId = `temp-user-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };

    const targetId = activeId ?? `draft-${Date.now()}`;
    if (!activeId) {
      setActiveId(targetId);
      setConversations((prev) => [
        {
          id: targetId,
          title: content.slice(0, 48),
          createdAt: optimisticUser.createdAt,
          updatedAt: optimisticUser.createdAt,
          messages: [optimisticUser],
        },
        ...prev,
      ]);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId ? { ...c, messages: [...c.messages, optimisticUser], updatedAt: optimisticUser.createdAt } : c
        )
      );
    }

    try {
      const response = await api.sendChatMessage({
        conversationId: activeId && !activeId.startsWith('draft-') ? activeId : undefined,
        message: content,
      });

      const refreshed = await api.getConversations();
      setConversations(refreshed.conversations);
      setActiveId(response.conversationId);
      onActivityChanged();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach AI assistant.';
      setError(message);
      // Keep user message visible with error note
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `err-${Date.now()}`,
                    role: 'assistant',
                    content: '',
                    error: message,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : c
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirm = async (confirmationId: string, decision: 'approve' | 'cancel') => {
    setResolvingId(confirmationId);
    setError(null);
    try {
      const res = await api.confirmAssistantAction(confirmationId, decision);
      if (res.conversation) {
        setConversations((prev) =>
          prev.map((c) => (c.id === res.conversation!.id ? res.conversation! : c))
        );
      } else {
        await loadConversations();
      }
      onActivityChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process confirmation.');
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-8.25rem)] min-h-[600px]">
      {/* Conversation History Rail */}
      <aside className="lg:col-span-3 rounded-2xl bg-white border border-ivory-300 flex flex-col overflow-hidden min-h-[180px] lg:min-h-0">
        <div className="p-4 border-b border-ivory-200 flex items-center justify-between gap-2 shrink-0">
          <h2 className="font-display text-lg font-medium text-forest-900">Conversations</h2>
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-900 text-ivory-50 hover:bg-forest-800 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {loading ? (
            <div className="space-y-2 p-2">
              <div className="h-12 rounded-xl bg-ivory-200/70 animate-pulse" />
              <div className="h-12 rounded-xl bg-ivory-200/70 animate-pulse" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-charcoal-500 leading-relaxed">
                Start a conversation to view history here.
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === activeId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={`group w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start justify-between gap-2 ${
                    active ? 'bg-sage-50 text-forest-900 border border-sage-300/60' : 'hover:bg-ivory-100 text-charcoal-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{conv.title}</p>
                    <p className="text-[11px] text-charcoal-400 mt-0.5">
                      {conv.messages.length} msg · {formatRelativeTime(conv.updatedAt)}
                    </p>
                  </div>
                  {!conv.id.startsWith('draft-') && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => handleDeleteConversation(conv.id, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleDeleteConversation(conv.id, e as unknown as React.MouseEvent);
                      }}
                      aria-label="Delete conversation"
                      className="p-1 rounded-md text-charcoal-400 hover:text-red-700 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="p-3.5 border-t border-ivory-200 bg-ivory-50 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-charcoal-500">MCP Tools</span>
            {mcpStatus.status === 'connected' ? (
              <button
                type="button"
                onClick={() => onNavigate('mcp-tools')}
                className="font-medium text-emerald-700 hover:underline whitespace-nowrap"
              >
                {mcpStatus.toolCount} active
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenConnect}
                className="font-medium text-gold-600 hover:underline whitespace-nowrap"
              >
                Connect server
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 rounded-2xl bg-white border border-ivory-300 flex flex-col overflow-hidden min-h-0">
        {/* Header */}
        <div className="px-6 py-4 border-b border-ivory-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full overflow-hidden border border-ivory-300 shrink-0 bg-sage-50">
              <SafeImage
                src={ASSETS.assistantAvatar}
                alt="Paws & Care AI Assistant"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-medium text-forest-900 truncate">
                Paws &amp; Care AI Assistant
              </h1>
              <p className="text-xs text-charcoal-500 truncate">
                {mcpStatus.status === 'connected'
                  ? `Connected to ${mcpStatus.toolCount} MCP tool${mcpStatus.toolCount === 1 ? '' : 's'} · Confirmation enabled for sensitive actions`
                  : 'General veterinary care ready · Connect your MCP Server URL for live tools'}
              </p>
            </div>
          </div>

          {mcpStatus.status !== 'connected' && (
            <button
              type="button"
              onClick={onOpenConnect}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-ivory-200 text-forest-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Plug className="w-3.5 h-3.5 text-gold-600" />
              Connect MCP
            </button>
          )}
        </div>

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-6">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border border-ivory-300 shadow-sm mb-5">
                <SafeImage
                  src={ASSETS.assistantAvatar}
                  alt="Paws & Care"
                  className="w-full h-full object-cover"
                />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-medium text-forest-900">
                How can I help care for your clinic and pets today?
              </h2>
              <p className="text-sm text-charcoal-500 mt-2.5 leading-relaxed max-w-lg">
                Ask about vaccination schedules, grooming, boarding, treatment calculations, or customer appointments. When connected, I will automatically invoke your discovered MCP tools.
              </p>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="text-left px-4 py-3 rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-sage-50 hover:border-sage-300 text-sm text-charcoal-900 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {activeConversation.messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex items-start gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-ivory-300 shrink-0 mt-0.5">
                        <SafeImage src={ASSETS.assistantAvatar} alt="Assistant" className="w-full h-full object-cover" />
                      </div>
                    )}

                    <div className={`max-w-[85%] sm:max-w-[78%] space-y-2.5 ${isUser ? 'items-end flex flex-col' : ''}`}>
                      {msg.error ? (
                        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                          <span>{msg.error}</span>
                        </div>
                      ) : (
                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                            isUser
                              ? 'bg-forest-900 text-ivory-50 rounded-tr-sm'
                              : 'bg-ivory-100 border border-ivory-200 text-charcoal-900 rounded-tl-sm'
                          }`}
                        >
                          {isUser ? (
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          ) : (
                            <div className="paws-prose">
                              <ReactMarkdown
                                components={{
                                  a: ({ href, children }) =>
                                    href && isSafeHttpUrl(href) ? (
                                      <a href={href} target="_blank" rel="noopener noreferrer">
                                        {children}
                                      </a>
                                    ) : (
                                      <span>{children}</span>
                                    ),
                                }}
                              >
                                {msg.content}
                              </ReactMarkdown>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Tool Execution Traces */}
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div className="w-full space-y-1.5">
                          {msg.toolCalls.map((tc) => {
                            const isExpanded = Boolean(expandedTools[tc.id]);
                            return (
                              <div
                                key={tc.id}
                                className="rounded-xl border border-ivory-300 bg-white overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTools((prev) => ({ ...prev, [tc.id]: !prev[tc.id] }))
                                  }
                                  className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs hover:bg-ivory-50 transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Wrench className="w-3.5 h-3.5 text-sage-600 shrink-0" />
                                    <span className="font-mono font-medium text-forest-900 truncate">
                                      {tc.name}
                                    </span>
                                    <span aria-hidden="true" className="text-ivory-300">·</span>
                                    <span
                                      className={`inline-flex items-center gap-1 ${
                                        tc.status === 'completed'
                                          ? 'text-emerald-700'
                                          : tc.status === 'error'
                                            ? 'text-red-700'
                                            : tc.status === 'cancelled'
                                              ? 'text-charcoal-500'
                                              : 'text-gold-600'
                                      }`}
                                    >
                                      {tc.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                                      {tc.status === 'error' && <XCircle className="w-3 h-3" />}
                                      {tc.status === 'awaiting_confirmation' && <ShieldAlert className="w-3 h-3" />}
                                      {tc.status === 'awaiting_confirmation' ? 'Needs approval' : tc.status}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0 text-charcoal-400">
                                    {tc.durationMs !== undefined && (
                                      <span className="font-mono tabular-nums">{tc.durationMs}ms</span>
                                    )}
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </div>
                                </button>

                                {isExpanded && (
                                  <div className="px-3.5 py-2.5 border-t border-ivory-200 bg-ivory-50 text-[11px] font-mono space-y-2 overflow-x-auto">
                                    <div>
                                      <span className="text-charcoal-500">Arguments:</span>
                                      <pre className="mt-1 text-charcoal-900 whitespace-pre-wrap">
                                        {JSON.stringify(tc.args, null, 2)}
                                      </pre>
                                    </div>
                                    {tc.result !== undefined && (
                                      <div>
                                        <span className="text-charcoal-500">Result:</span>
                                        <pre className="mt-1 text-forest-900 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                          {extractResultText(tc.result)}
                                        </pre>
                                      </div>
                                    )}
                                    {tc.error && (
                                      <div className="text-red-700">Error: {tc.error}</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Pending Confirmations */}
                      {msg.pendingConfirmations && msg.pendingConfirmations.length > 0 && (
                        <div className="w-full space-y-2">
                          {msg.pendingConfirmations.map((pc) => (
                            <div
                              key={pc.id}
                              className="rounded-xl border border-gold-400/50 bg-gold-100/55 p-4 space-y-3"
                            >
                              <div className="flex items-start gap-2.5">
                                <ShieldAlert className="w-4 h-4 text-gold-600 shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-sm font-medium text-forest-900">
                                    Confirm action: <span className="font-mono text-xs">{pc.toolName}</span>
                                  </p>
                                  <p className="text-xs text-charcoal-700 mt-0.5">{pc.reason}</p>
                                </div>
                              </div>
                              <pre className="rounded-lg bg-white/90 border border-ivory-300 p-2.5 text-[11px] font-mono text-charcoal-700 overflow-x-auto max-h-40">
                                {JSON.stringify(pc.args, null, 2)}
                              </pre>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={resolvingId === pc.id}
                                  onClick={() => handleConfirm(pc.id, 'approve')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest-900 text-ivory-50 hover:bg-forest-800 disabled:opacity-60 text-xs font-medium transition-colors"
                                >
                                  {resolvingId === pc.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                  Approve &amp; Execute
                                </button>
                                <button
                                  type="button"
                                  disabled={resolvingId === pc.id}
                                  onClick={() => handleConfirm(pc.id, 'cancel')}
                                  className="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white hover:bg-ivory-100 text-xs font-medium text-charcoal-700 transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Sources */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sage-600">
                          {msg.sources.map((src) =>
                            isSafeHttpUrl(src.url) ? (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-forest-900 underline underline-offset-2"
                              >
                                <span className="truncate max-w-[220px]">{src.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="w-8 h-8 rounded-full bg-forest-900 text-ivory-50 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}

          {/* Typing indicator */}
          {sending && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start gap-3.5"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden border border-ivory-300 shrink-0">
                <SafeImage src={ASSETS.assistantAvatar} alt="Assistant" className="w-full h-full object-cover" />
              </div>
              <div className="rounded-2xl rounded-tl-sm bg-ivory-100 border border-ivory-200 px-4 py-3 flex items-center gap-1.5">
                <motion.span
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 1, repeat: Infinity, delay: 0 }}
                  className="w-1.5 h-1.5 rounded-full bg-forest-700"
                />
                <motion.span
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 1, repeat: Infinity, delay: 0.18 }}
                  className="w-1.5 h-1.5 rounded-full bg-forest-700"
                />
                <motion.span
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 1, repeat: Infinity, delay: 0.36 }}
                  className="w-1.5 h-1.5 rounded-full bg-forest-700"
                />
                <span className="text-xs text-charcoal-500 ml-1.5">Thinking…</span>
              </div>
            </motion.div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="px-4 sm:px-6 py-4 border-t border-ivory-200 bg-ivory-50/70 shrink-0"
        >
          {error && (
            <p className="text-xs text-red-700 mb-2">{error}</p>
          )}
          <div className="flex items-end gap-2.5">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              rows={1}
              placeholder="Ask Paws & Care Assistant anything about appointments, vaccinations, grooming, or costs…"
              className="flex-1 resize-none rounded-xl border border-ivory-300 bg-white px-4 py-3 text-sm text-charcoal-900 placeholder:text-charcoal-400 focus:border-forest-700 max-h-36 leading-relaxed"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-45 text-ivory-50 transition-colors shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] text-charcoal-400 mt-2">
            Responses use live AI inference grounded in your Paws &amp; Care document and connected MCP tools. Press Enter to send, Shift+Enter for a new line.
          </p>
        </form>
      </section>
    </div>
  );
}
