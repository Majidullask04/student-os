import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUp,
  Check,
  Copy,
  CornerDownLeft,
  Loader2,
  MessageSquareText,
  PanelLeft,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import { StudentOsLogo } from '../components/ui/StudentOsLogo';
import { ToolCallCard } from '../components/ui/ToolCallCard';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { useToast } from '../components/ui/Toast';
import { RoadmapUploadModal } from '../components/roadmap/RoadmapUploadModal';
import { api } from '../services/api';
import { agentApi } from '../services/agent';
import type { Profile } from '../types';

interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
}

interface Citation {
  citationId?: string;
  title?: string;
  snippet?: string;
  page_number?: number;
  source_page_ref?: string;
}

interface ToolCall {
  id?: string;
  tool_name?: string;
  toolName?: string;
  input_json?: Record<string, unknown>;
  args?: Record<string, unknown>;
  output_json?: unknown;
  resultPayload?: unknown;
  latency_ms?: number;
  executionTimeMs?: number;
  status?: string;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  citations?: Citation[];
  toolCalls?: ToolCall[];
}

const SUGGESTIONS = [
  'What should I study next in my roadmap?',
  'Explain the hardest concept in my current module.',
  'Turn my current milestone into a portfolio project.',
  'How ready am I for my target role?',
];

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return 'Now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function formatTime(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Minimal, safe rendering for the assistant's plain-text markdown. */
function InlineText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      nodes.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <code
          key={match.index}
          className="rounded border border-line bg-well px-1 py-0.5 font-mono text-[11px] text-ink"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return <>{nodes}</>;
}

function MessageBody({ text }: { text: string }) {
  const parts = text.split(/```/);
  return (
    <div className="space-y-2.5">
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          return (
            <pre
              key={index}
              className="overflow-x-auto rounded-md border border-line bg-well p-3 font-mono text-[11px] leading-relaxed text-ink-soft"
            >
              {part.replace(/^[a-zA-Z0-9_+-]*\n/, '')}
            </pre>
          );
        }

        const lines = part.split('\n');
        const blocks: React.ReactNode[] = [];
        let list: string[] = [];

        const flushList = () => {
          if (list.length === 0) return;
          const items = list;
          list = [];
          blocks.push(
            <ul key={`list-${index}-${blocks.length}`} className="space-y-1 pl-4">
              {items.map((item, itemIndex) => (
                <li
                  key={itemIndex}
                  className="list-disc text-[13px] leading-relaxed text-ink-soft marker:text-line-strong"
                >
                  <InlineText text={item} />
                </li>
              ))}
            </ul>
          );
        };

        lines.forEach((raw, lineIndex) => {
          const line = raw.trimEnd();
          const bullet = line.match(/^\s*[-*]\s+(.*)$/);
          const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
          const heading = line.match(/^#{1,4}\s+(.*)$/);

          if (bullet) {
            list.push(bullet[1]);
            return;
          }
          if (numbered) {
            list.push(numbered[1]);
            return;
          }
          flushList();

          if (!line.trim()) return;
          if (heading) {
            blocks.push(
              <p
                key={`h-${index}-${lineIndex}`}
                className="text-[13px] font-semibold text-ink"
              >
                <InlineText text={heading[1]} />
              </p>
            );
            return;
          }
          blocks.push(
            <p
              key={`p-${index}-${lineIndex}`}
              className="text-[13px] leading-relaxed text-ink-soft"
            >
              <InlineText text={line} />
            </p>
          );
        });

        flushList();
        return <React.Fragment key={index}>{blocks}</React.Fragment>;
      })}
    </div>
  );
}

export const Assistant: React.FC = () => {
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [provider, setProvider] = useState<string | null>(null);

  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [threadsError, setThreadsError] = useState<string | null>(null);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [threadsOpen, setThreadsOpen] = useState(false);
  const [threadQuery, setThreadQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const initialPromptHandled = useRef(false);

  const loadConversations = useCallback(async (selectFirst = true) => {
    setLoadingThreads(true);
    setThreadsError(null);
    try {
      const list = await agentApi.listConversations();
      setConversations(list || []);
      if (selectFirst && !activeId && list?.length) {
        setActiveId(list[0].id);
      }
    } catch (err) {
      setThreadsError(
        err instanceof Error ? err.message : 'Could not load your threads.'
      );
    } finally {
      setLoadingThreads(false);
    }
  }, [activeId]);

  const loadMessages = useCallback(async (conversationId: string) => {
    setLoadingMessages(true);
    setMessagesError(null);
    try {
      const raw = (await agentApi.getMessages(conversationId)) as any[];
      setMessages(
        (raw || []).map((message) => ({
          id: message.id || crypto.randomUUID(),
          sender: message.role === 'user' ? 'user' : 'assistant',
          text: message.content || '',
          timestamp: message.createdAt || new Date().toISOString(),
          citations: message.citations || [],
          toolCalls: message.toolCalls || message.tool_calls || [],
        }))
      );
    } catch (err) {
      setMessagesError(
        err instanceof Error ? err.message : 'Could not load this conversation.'
      );
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
    api
      .getProfile()
      .then(setProfile)
      .catch(() => setProfile(null));
    api
      .listProviders()
      .then((list) => {
        setProvider(list.find((item) => item.is_active)?.provider || null);
      })
      .catch(() => setProvider(null));
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    void loadMessages(activeId);
  }, [activeId, loadMessages]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, sending]);

  const ensureConversation = useCallback(async () => {
    if (activeId) return activeId;
    const created = await agentApi.createConversation();
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    return created.id;
  }, [activeId]);

  const send = useCallback(
    async (rawText: string, options: { appendUser?: boolean } = {}) => {
      const text = rawText.trim();
      if (!text || sending) return;
      const appendUser = options.appendUser !== false;

      setSending(true);
      setSendError(null);
      setPendingText(text);
      setInput('');

      if (appendUser) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'user',
            text,
            timestamp: new Date().toISOString(),
          },
        ]);
      }

      try {
        const conversationId = await ensureConversation();
        const response = await agentApi.chat(text, 'auto', conversationId);
        const reply = response?.reply || response?.message || '';
        if (!reply) throw new Error('The assistant returned an empty reply.');

        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: reply,
            timestamp: new Date().toISOString(),
            citations: response?.citations || [],
            toolCalls: response?.toolCalls || response?.tool_calls || [],
          },
        ]);
        setPendingText(null);

        const refreshed = await agentApi.listConversations();
        setConversations(refreshed || []);
        success('Reply received', `${response?.agentType || response?.agent_type || 'Assistant'} · ${
          response?.latency_ms ?? 0
        }ms`);
      } catch (err) {
        setSendError(
          err instanceof Error ? err.message : 'The assistant could not respond.'
        );
      } finally {
        setSending(false);
      }
    },
    [ensureConversation, sending, success]
  );

  useEffect(() => {
    const prompt = searchParams.get('prompt');
    if (!prompt || initialPromptHandled.current) return;
    initialPromptHandled.current = true;
    void send(prompt);
    const next = new URLSearchParams(searchParams);
    next.delete('prompt');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filteredThreads = useMemo(() => {
    const query = threadQuery.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((thread) =>
      thread.title.toLowerCase().includes(query)
    );
  }, [conversations, threadQuery]);

  const handleNewThread = () => {
    setActiveId(null);
    setMessages([]);
    setSendError(null);
    setPendingText(null);
    setThreadsOpen(false);
    inputRef.current?.focus();
  };

  const handleCopy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toastError('Copy blocked', 'Select the message text and copy it manually.');
    }
  };

  const activeThread = conversations.find((thread) => thread.id === activeId);

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[520px] flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-tight text-ink">
            Assistant
          </h1>
          <p className="mt-1 text-[12px] text-ink-soft">
            {profile
              ? `Working from your ${profile.goal} roadmap, syllabus and project history.`
              : 'Working from your roadmap, syllabus and project history.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] text-ink-soft sm:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                provider ? 'bg-success' : 'bg-ink-muted/50'
              }`}
              aria-hidden="true"
            />
            {provider ? `${provider} connected` : 'No AI provider'}
          </span>
          <button
            type="button"
            onClick={() => setThreadsOpen((open) => !open)}
            className="btn-secondary lg:hidden"
            aria-expanded={threadsOpen}
          >
            <PanelLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            Threads
          </button>
          <button
            type="button"
            onClick={handleNewThread}
            disabled={sending}
            className="btn-primary"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            New thread
          </button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Thread rail */}
        <aside
          className={`surface min-h-0 flex-col overflow-hidden ${
            threadsOpen ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="border-b border-line p-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={threadQuery}
                onChange={(event) => setThreadQuery(event.target.value)}
                placeholder="Filter threads"
                aria-label="Filter conversations"
                className="field-input h-8 min-h-0 py-0 pl-8 text-[12px]"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadingThreads && (
              <div className="space-y-2 p-3">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="space-y-1.5">
                    <Skeleton className="h-3 w-3/4" />
                    <Skeleton className="h-2.5 w-1/3" />
                  </div>
                ))}
              </div>
            )}

            {!loadingThreads && threadsError && (
              <div className="p-3">
                <div className="rounded-md border border-danger/20 bg-danger-soft p-2.5 text-[11px] text-danger">
                  {threadsError}
                </div>
                <button
                  type="button"
                  onClick={() => loadConversations(false)}
                  className="btn-secondary mt-2 h-7 w-full text-[11px]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  Retry
                </button>
              </div>
            )}

            {!loadingThreads && !threadsError && filteredThreads.length === 0 && (
              <div className="px-3 py-8 text-center">
                <MessageSquareText
                  className="mx-auto h-4 w-4 text-ink-muted"
                  strokeWidth={1.75}
                />
                <p className="mt-2 text-[11px] font-medium text-ink">
                  {threadQuery ? 'No matching threads' : 'No threads yet'}
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
                  {threadQuery
                    ? 'Try a different word.'
                    : 'Ask the assistant a question to start one.'}
                </p>
              </div>
            )}

            {!loadingThreads &&
              !threadsError &&
              filteredThreads.map((thread) => {
                const active = thread.id === activeId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => {
                      setActiveId(thread.id);
                      setThreadsOpen(false);
                    }}
                    disabled={sending}
                    className={`flex w-full items-start gap-2 border-b border-line px-3 py-2.5 text-left transition-colors last:border-b-0 disabled:opacity-60 ${
                      active ? 'bg-accent-soft' : 'hover:bg-well/60'
                    }`}
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-[12px] ${
                          active
                            ? 'font-semibold text-accent-ink'
                            : 'font-medium text-ink'
                        }`}
                      >
                        {thread.title || 'Untitled thread'}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-ink-muted">
                        {relativeTime(thread.updatedAt)}
                      </span>
                    </span>
                  </button>
                );
              })}
          </div>
        </aside>

        {/* Conversation */}
        <section
          className="surface relative flex min-h-0 min-w-0 flex-col overflow-hidden"
          onDragOver={(event) => {
            event.preventDefault();
            if (!draggingFile) setDraggingFile(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setDraggingFile(false);
            }
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDraggingFile(false);
            const file = event.dataTransfer.files?.[0];
            if (file) {
              setDroppedFile(file);
              setUploadModalOpen(true);
            }
          }}
        >
          {draggingFile && (
            <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-lg border border-dashed border-accent bg-accent-soft/95 p-6 text-center">
              <UploadCloud className="h-6 w-6 text-accent" strokeWidth={1.75} />
              <p className="mt-2 text-[13px] font-semibold text-ink">
                Drop syllabus or planner map
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft">
                Index into knowledge base and generate a paced roadmap
              </p>
            </div>
          )}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <div className="min-w-0">
              <h2 className="truncate text-[13px] font-semibold text-ink">
                {activeThread?.title || 'New thread'}
              </h2>
              <p className="text-[10px] text-ink-muted">
                {activeId
                  ? `${messages.length} messages`
                  : 'Ask about your next step, a concept, or a project.'}
              </p>
            </div>
            {sending && (
              <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                Working
              </span>
            )}
          </div>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5"
          >
            {loadingMessages && (
              <div className="space-y-5">
                <div className="flex justify-end">
                  <Skeleton className="h-16 w-2/3" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-3 w-1/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-5/6" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </div>
            )}

            {!loadingMessages && messagesError && (
              <ErrorState
                title="Conversation unavailable"
                message={messagesError}
                onRetry={() => activeId && loadMessages(activeId)}
              />
            )}

            {!loadingMessages && !messagesError && messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <StudentOsLogo size={36} />
                <h2 className="mt-4 text-[16px] font-semibold text-ink">
                  What are you working through?
                </h2>
                <p className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-ink-soft">
                  Answers are grounded in your uploaded syllabi and roadmap. Every
                  tool call is shown with its inputs and latency.
                </p>
                <div className="mt-5 grid w-full max-w-md gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setInput(suggestion);
                        inputRef.current?.focus();
                      }}
                      className="rounded-md border border-line bg-surface px-3 py-2.5 text-left text-[11px] leading-snug text-ink-soft transition-colors hover:border-line-strong hover:bg-well/50 hover:text-ink"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!loadingMessages && !messagesError && messages.length > 0 && (
              <ul className="space-y-5">
                {messages.map((message) =>
                  message.sender === 'user' ? (
                    <li key={message.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-lg rounded-br-sm bg-well px-3.5 py-2.5">
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                          {message.text}
                        </p>
                        <p className="mt-1 text-right text-[9px] text-ink-muted">
                          {formatTime(message.timestamp)}
                        </p>
                      </div>
                    </li>
                  ) : (
                    <li key={message.id}>
                      <div className="mb-1.5 flex items-center gap-2">
                        <StudentOsLogo size={20} />
                        <span className="text-[11px] font-semibold text-ink">
                          Student OS
                        </span>
                        <span className="text-[10px] text-ink-muted">
                          {formatTime(message.timestamp)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(message)}
                          className="btn-icon ml-auto h-6 w-6"
                          aria-label="Copy reply"
                        >
                          {copiedId === message.id ? (
                            <Check className="h-3 w-3 text-success" strokeWidth={1.75} />
                          ) : (
                            <Copy className="h-3 w-3" strokeWidth={1.75} />
                          )}
                        </button>
                      </div>

                      <div className="pl-[28px]">
                        <MessageBody text={message.text} />

                        {message.toolCalls && message.toolCalls.length > 0 && (
                          <div className="mt-3 space-y-1.5">
                            {message.toolCalls.map((tool, index) => (
                              <ToolCallCard
                                key={tool.id || `${message.id}-tool-${index}`}
                                tool={{
                                  id: tool.id,
                                  toolName: tool.tool_name || tool.toolName || 'tool',
                                  args: (tool.input_json || tool.args || {}) as Record<string, any>,
                                  resultPayload:
                                    tool.output_json ?? tool.resultPayload,
                                  executionTimeMs:
                                    tool.latency_ms ?? tool.executionTimeMs,
                                  status:
                                    tool.status === 'failed'
                                      ? 'failed'
                                      : 'completed',
                                }}
                              />
                            ))}
                          </div>
                        )}

                        {message.citations && message.citations.length > 0 && (
                          <div className="mt-3 border-t border-line pt-2.5">
                            <p className="text-[10px] font-medium text-ink-muted">
                              Sources
                            </p>
                            <ul className="mt-1.5 space-y-1.5">
                              {message.citations.map((citation, index) => (
                                <li
                                  key={`${message.id}-cite-${index}`}
                                  className="flex gap-2 text-[11px] leading-snug"
                                >
                                  <span className="mono shrink-0 text-accent">
                                    {citation.citationId || `[${index + 1}]`}
                                  </span>
                                  <span className="min-w-0 text-ink-soft">
                                    <span className="font-medium text-ink">
                                      {citation.title || 'Course material'}
                                    </span>
                                    {citation.page_number != null && (
                                      <span className="text-ink-muted">
                                        {' '}
                                        · p. {citation.page_number}
                                      </span>
                                    )}
                                    {citation.snippet && (
                                      <span className="mt-0.5 block line-clamp-2 text-[10px] text-ink-muted">
                                        {citation.snippet}
                                      </span>
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </li>
                  )
                )}

                {sending && (
                  <li className="flex items-center gap-2 pl-[28px] text-[11px] text-ink-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    Reading your roadmap and knowledge base…
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="shrink-0 border-t border-line p-3">
            {sendError && (
              <div className="mb-2.5">
                <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-2.5 py-2 text-[11px] text-danger">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="flex-1">{sendError}</span>
                  <button
                    type="button"
                    onClick={() => setSendError(null)}
                    className="btn-icon h-5 w-5 text-danger"
                    aria-label="Dismiss error"
                  >
                    <X className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                </div>
                {pendingText && (
                  <button
                    type="button"
                    onClick={() => send(pendingText, { appendUser: false })}
                    disabled={sending}
                    className="btn-secondary mt-1.5 h-7 text-[11px]"
                  >
                    <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                    Retry message
                  </button>
                )}
              </div>
            )}

            <div className="rounded-lg border border-line-strong bg-surface focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-soft">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={Math.min(5, Math.max(1, input.split('\n').length))}
                placeholder="Ask about your roadmap, a concept, or your next project…"
                aria-label="Message the assistant"
                className="block w-full resize-none border-0 bg-transparent px-3 py-2.5 text-[13px] leading-relaxed text-ink outline-none placeholder:text-ink-muted"
              />
              <div className="flex items-center justify-between gap-2 border-t border-line px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDroppedFile(null);
                      setUploadModalOpen(true);
                    }}
                    className="btn-ghost h-7 px-2 text-[11px]"
                  >
                    <Paperclip className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Upload syllabus
                  </button>
                  <span className="hidden items-center gap-1 text-[10px] text-ink-muted sm:flex">
                    <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} />
                    Enter to send · Shift + Enter for a new line
                  </span>
                </div>
                <span className="flex items-center gap-2">
                  <span className="mono text-[10px] text-ink-muted">
                    {input.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => void send(input)}
                    disabled={sending || !input.trim()}
                    className="btn-primary h-8 px-3 text-[12px]"
                    aria-label="Send message"
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
                    )}
                    Send
                  </button>
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
      <RoadmapUploadModal
        isOpen={uploadModalOpen}
        onClose={() => {
          setUploadModalOpen(false);
          setDroppedFile(null);
        }}
        initialFile={droppedFile}
        onCreated={() => {
          success('Roadmap ready', 'Your uploaded document is indexed for chat.');
          navigate('/roadmap');
        }}
      />
    </div>
  );
};
