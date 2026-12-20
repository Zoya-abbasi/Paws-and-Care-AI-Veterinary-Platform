import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Plug,
  RefreshCw,
  Sheet,
  Unplug,
  Wrench,
} from 'lucide-react';
import type { DiscoveredMcpTool, McpStatusResponse, ToolCategory, ToolExecutionLog } from '../../shared/types';
import { api } from '../lib/api';
import {
  EXPECTED_TOOL_CATEGORIES,
  extractArrayRecords,
  extractResultText,
  findToolsByCategory,
  formatRelativeTime,
  isSafeHttpUrl,
  tryParseJson,
} from '../lib/toolUtils';
import { DynamicSchemaForm } from '../components/DynamicSchemaForm';
import { ConfirmModal } from '../components/ConfirmModal';

const CATEGORY_ICONS: Record<ToolCategory, typeof Wrench> = {
  email: Mail,
  calendar: CalendarDays,
  sheets: Sheet,
  tavily: Globe,
  wikipedia: BookOpen,
  calculator: Calculator,
  other: Wrench,
};

interface McpToolsPageProps {
  mcpStatus: McpStatusResponse;
  logs: ToolExecutionLog[];
  onStatusChange: (status: McpStatusResponse) => void;
  onOpenConnect: () => void;
  onActivityChanged: () => void;
}

type WorkspaceTab = 'overview' | 'email' | 'calendar' | 'sheets' | 'tavily' | 'wikipedia' | 'calculator' | 'explorer';

export function McpToolsPage({
  mcpStatus,
  logs,
  onStatusChange,
  onOpenConnect,
  onActivityChanged,
}: McpToolsPageProps) {
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [selectedToolName, setSelectedToolName] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [lastResult, setLastResult] = useState<{ toolName: string; ok: boolean; data: unknown; error?: string; durationMs?: number } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ tool: DiscoveredMcpTool; args: Record<string, unknown> } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Calculator workspace state
  const [calcExpr, setCalcExpr] = useState('');
  const [calcHistory, setCalcHistory] = useState<Array<{ expr: string; result: string; time: string }>>([]);

  // Quick search inputs for Tavily & Wikipedia
  const [searchQuery, setSearchQuery] = useState('');

  const isConnected = mcpStatus.status === 'connected';
  const extraTools = useMemo(() => findToolsByCategory(mcpStatus.tools, 'other'), [mcpStatus.tools]);

  const activeTool = useMemo(() => {
    if (selectedToolName) {
      const found = mcpStatus.tools.find((t) => t.name === selectedToolName);
      if (found) return found;
    }
    if (tab !== 'overview' && tab !== 'explorer') {
      const matched = findToolsByCategory(mcpStatus.tools, tab);
      return matched[0] ?? null;
    }
    return mcpStatus.tools[0] ?? null;
  }, [mcpStatus.tools, selectedToolName, tab]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setActionError(null);
    try {
      const updated = await api.refreshMcp();
      onStatusChange(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to refresh tools.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDisconnect = async () => {
    const updated = await api.disconnectMcp();
    onStatusChange(updated);
    setSelectedToolName(null);
    setLastResult(null);
  };

  const runTool = async (tool: DiscoveredMcpTool, args: Record<string, unknown>, confirmed = false) => {
    setActionError(null);
    if (tool.isSensitive && !confirmed) {
      setPendingConfirm({ tool, args });
      return;
    }

    setExecuting(true);
    setPendingConfirm(null);
    try {
      const res = await api.executeTool({
        toolName: tool.name,
        args,
        source: 'workspace',
        confirmed,
      });
      setLastResult({
        toolName: tool.name,
        ok: true,
        data: res.result,
        durationMs: res.durationMs,
      });
      if (tool.category === 'calculator') {
        setCalcHistory((prev) => [
          {
            expr: Object.values(args).join(' '),
            result: extractResultText(res.result),
            time: new Date().toISOString(),
          },
          ...prev.slice(0, 14),
        ]);
      }
      onActivityChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tool execution failed.';
      setLastResult({ toolName: tool.name, ok: false, data: null, error: msg });
      setActionError(msg);
      onActivityChanged();
    } finally {
      setExecuting(false);
    }
  };

  const runQuickSearch = async (category: 'tavily' | 'wikipedia') => {
    const tool = findToolsByCategory(mcpStatus.tools, category)[0];
    if (!tool || !searchQuery.trim()) return;
    const props = Object.keys(tool.inputSchema?.properties ?? {});
    const targetKey = props.find((k) => /(query|term|topic|search|q|title|input)/i.test(k)) || props[0] || 'query';
    await runTool(tool, { [targetKey]: searchQuery.trim() });
  };

  const runCalcTool = async () => {
    const tool = findToolsByCategory(mcpStatus.tools, 'calculator')[0];
    if (!tool || !calcExpr.trim()) return;
    const props = Object.keys(tool.inputSchema?.properties ?? {});
    const targetKey = props.find((k) => /(expr|expression|formula|input|query|math|calculation)/i.test(k)) || props[0] || 'expression';
    await runTool(tool, { [targetKey]: calcExpr.trim() });
  };

  const parsedResult = lastResult?.ok ? tryParseJson(lastResult.data) : null;
  const resultRecords = parsedResult ? extractArrayRecords(parsedResult) : [];

  const tabs: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'overview', label: 'All Tools' },
    { id: 'email', label: 'Email' },
    { id: 'calendar', label: 'Google Calendar' },
    { id: 'sheets', label: 'Google Sheets' },
    { id: 'tavily', label: 'Tavily Search' },
    { id: 'wikipedia', label: 'Wikipedia' },
    { id: 'calculator', label: 'Calculator' },
    { id: 'explorer', label: 'Schema Explorer' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Connection Card */}
      <section className="rounded-2xl bg-forest-900 text-ivory-50 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-gold-400 mb-1.5">Model Context Protocol</p>
          <h1 className="font-display text-2xl sm:text-3xl font-medium">
            {isConnected ? `${mcpStatus.toolCount} MCP Tools Discovered` : 'MCP Tool Discovery & Workspaces'}
          </h1>
          <p className="text-sm text-ivory-100/75 mt-1.5 max-w-2xl leading-relaxed">
            {isConnected
              ? `Connected to ${mcpStatus.serverUrl} via ${mcpStatus.activeTransport === 'sse' ? 'SSE' : 'Streamable HTTP'}. Every tool below is read directly from your server's live schema.`
              : 'Connect your MCP Server URL to automatically discover Email, Google Calendar, Google Sheets, Tavily Search, Wikipedia, Calculator, and any extra server tools.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isConnected && (
            <>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest-800 hover:bg-forest-700 border border-ivory-100/15 text-xs font-medium text-ivory-50 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh Tools
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest-800/60 hover:bg-red-900/60 border border-ivory-100/15 text-xs font-medium text-ivory-100 transition-colors whitespace-nowrap"
              >
                <Unplug className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ivory-50 text-forest-900 hover:bg-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plug className="w-3.5 h-3.5 text-forest-700" />
            {isConnected ? 'Change Server URL' : 'Connect MCP Server'}
          </button>
        </div>
      </section>

      {mcpStatus.lastError && !isConnected && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{mcpStatus.lastError}</span>
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ivory-200 border border-ivory-300">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedToolName(null);
                setLastResult(null);
                setActionError(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-forest-900 shadow-xs'
                  : 'text-charcoal-500 hover:text-forest-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Grid */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {EXPECTED_TOOL_CATEGORIES.map((slot) => {
              const Icon = CATEGORY_ICONS[slot.category];
              const matched = findToolsByCategory(mcpStatus.tools, slot.category);
              const connected = isConnected && matched.length > 0;
              return (
                <motion.div
                  key={slot.category}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl bg-white border border-ivory-300 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sage-50 border border-sage-100 flex items-center justify-center text-forest-800">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          connected ? 'text-emerald-700' : 'text-charcoal-400'
                        }`}
                      >
                        {connected ? `${matched.length} discovered` : 'Not connected'}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-medium text-forest-900 mt-4">
                      {slot.label}
                    </h3>
                    <p className="text-sm text-charcoal-500 mt-1 leading-relaxed">
                      {matched[0]?.description || slot.description}
                    </p>

                    {matched.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-xs font-mono text-sage-600">
                        {matched.map((t, i) => (
                          <span key={t.name}>
                            {i > 0 && <span className="text-ivory-300 mr-2">·</span>}
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-ivory-200 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setTab(slot.category as WorkspaceTab)}
                      className="text-xs font-medium text-forest-900 hover:text-sage-600 transition-colors"
                    >
                      Open {slot.shortLabel} workspace
                    </button>
                    {!isConnected && (
                      <button
                        type="button"
                        onClick={onOpenConnect}
                        className="text-xs text-gold-600 hover:underline"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {extraTools.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-medium text-forest-900">
                Additional Discovered Tools ({extraTools.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {extraTools.map((tool) => (
                  <div
                    key={tool.name}
                    className="rounded-2xl bg-white border border-ivory-300 p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-mono text-sage-600">{tool.name}</p>
                      <p className="text-sm text-charcoal-700 mt-1.5 leading-relaxed">
                        {tool.description || 'Discovered MCP server tool.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedToolName(tool.name);
                        setTab('explorer');
                      }}
                      className="text-left text-xs font-medium text-forest-900 hover:text-sage-600"
                    >
                      Open schema form →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Specific Workspace Views & Schema Explorer */}
      {tab !== 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Tool selector + interactive form */}
          <div className="lg:col-span-6 space-y-5">
            {!isConnected ? (
              <div className="rounded-2xl bg-white border border-ivory-300 p-8 text-center">
                <Plug className="w-8 h-8 text-gold-600 mx-auto mb-3" />
                <h2 className="font-display text-2xl font-medium text-forest-900">
                  Connect your MCP server first
                </h2>
                <p className="text-sm text-charcoal-500 mt-2 max-w-md mx-auto leading-relaxed">
                  No tool outputs are simulated or fabricated. Connect your MCP Server URL to discover and execute your real{' '}
                  {tab === 'explorer' ? 'server tools' : `${tab} integration`}.
                </p>
                <button
                  type="button"
                  onClick={onOpenConnect}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-forest-900 text-ivory-50 hover:bg-forest-800 text-sm font-medium transition-colors"
                >
                  Enter MCP Server URL
                </button>
              </div>
            ) : (
              <>
                {/* Tool Picker when multiple tools exist */}
                <div className="rounded-2xl bg-white border border-ivory-300 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-medium text-forest-900">
                      {tab === 'explorer'
                        ? 'Schema Explorer'
                        : `${EXPECTED_TOOL_CATEGORIES.find((c) => c.category === tab)?.label ?? 'Tool'} Workspace`}
                    </h2>
                    <span className="text-xs text-charcoal-500">
                      {(tab === 'explorer' ? mcpStatus.tools : findToolsByCategory(mcpStatus.tools, tab)).length} tool(s)
                    </span>
                  </div>

                  {(tab === 'explorer' ? mcpStatus.tools : findToolsByCategory(mcpStatus.tools, tab)).length === 0 ? (
                    <div className="rounded-xl bg-ivory-50 border border-dashed border-ivory-300 p-5 text-sm text-charcoal-500">
                      No tools matched the <span className="font-medium text-charcoal-900">{tab}</span> category on your connected MCP server. Check the <button type="button" onClick={() => setTab('explorer')} className="text-forest-800 underline">Schema Explorer</button> to run any discovered tool manually.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {(tab === 'explorer' ? mcpStatus.tools : findToolsByCategory(mcpStatus.tools, tab)).map((t) => {
                          const selected = activeTool?.name === t.name;
                          return (
                            <button
                              key={t.name}
                              type="button"
                              onClick={() => setSelectedToolName(t.name)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                                selected
                                  ? 'bg-forest-900 text-ivory-50'
                                  : 'bg-ivory-200 text-charcoal-700 hover:bg-sage-100'
                              }`}
                            >
                              {t.name}
                            </button>
                          );
                        })}
                      </div>

                      {/* Quick specialized bars for Tavily / Wikipedia / Calculator */}
                      {(tab === 'tavily' || tab === 'wikipedia') && (
                        <div className="pt-2 border-t border-ivory-200">
                          <label className="block text-xs font-medium text-charcoal-700 mb-1.5">
                            Quick {tab === 'tavily' ? 'Web Search' : 'Wikipedia Lookup'}
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  runQuickSearch(tab);
                                }
                              }}
                              placeholder={tab === 'tavily' ? 'e.g. canine core vaccine guidelines' : 'e.g. Golden Retriever'}
                              className="flex-1 rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700"
                            />
                            <button
                              type="button"
                              onClick={() => runQuickSearch(tab)}
                              disabled={executing || !searchQuery.trim()}
                              className="px-4 py-2 rounded-xl bg-forest-900 text-ivory-50 hover:bg-forest-800 disabled:opacity-50 text-xs font-medium whitespace-nowrap"
                            >
                              Search
                            </button>
                          </div>
                        </div>
                      )}

                      {tab === 'calculator' && (
                        <div className="pt-2 border-t border-ivory-200 space-y-3">
                          <div className="rounded-xl bg-forest-950 text-ivory-50 p-4 font-mono">
                            <input
                              type="text"
                              value={calcExpr}
                              onChange={(e) => setCalcExpr(e.target.value)}
                              placeholder="Enter expression, e.g. 45 + 60 * 1.08"
                              className="w-full bg-transparent text-right text-xl text-ivory-50 placeholder:text-ivory-100/35 focus:outline-none tabular-nums"
                            />
                          </div>
                          <div className="grid grid-cols-4 gap-2">
                            {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '(', ')'].map((key) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setCalcExpr((prev) => prev + key)}
                                className="py-2.5 rounded-xl bg-ivory-100 hover:bg-ivory-200 border border-ivory-300 font-mono text-sm font-medium text-charcoal-900 transition-colors"
                              >
                                {key}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setCalcExpr('')}
                              className="py-2.5 rounded-xl bg-ivory-200 hover:bg-ivory-300 text-xs font-medium text-charcoal-700"
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              onClick={() => setCalcExpr((prev) => prev + '+')}
                              className="py-2.5 rounded-xl bg-ivory-100 hover:bg-ivory-200 border border-ivory-300 font-mono text-sm font-medium"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              disabled={executing || !calcExpr.trim()}
                              onClick={runCalcTool}
                              className="col-span-2 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-50 text-ivory-50 text-xs font-medium"
                            >
                              Run via MCP Calculator
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Full Dynamic Schema Form */}
                      {activeTool && (
                        <div className="pt-4 border-t border-ivory-200 space-y-3">
                          <div>
                            <p className="font-mono text-xs text-sage-600">{activeTool.name}</p>
                            {activeTool.description && (
                              <p className="text-sm text-charcoal-600 mt-1 leading-relaxed">
                                {activeTool.description}
                              </p>
                            )}
                          </div>
                          <DynamicSchemaForm
                            tool={activeTool}
                            executing={executing}
                            onExecute={(args) => runTool(activeTool, args)}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right Panel: Execution Output & History */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl bg-white border border-ivory-300 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-medium text-forest-900">Execution Result</h3>
                {lastResult?.durationMs !== undefined && (
                  <span className="text-xs font-mono text-charcoal-400 tabular-nums">
                    {lastResult.durationMs}ms
                  </span>
                )}
              </div>

              {actionError && !lastResult && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  {actionError}
                </div>
              )}

              {executing ? (
                <div className="py-12 flex flex-col items-center justify-center text-charcoal-500">
                  <Loader2 className="w-6 h-6 animate-spin text-forest-700 mb-2" />
                  <p className="text-sm">Executing on MCP server…</p>
                </div>
              ) : !lastResult ? (
                <div className="rounded-xl bg-ivory-50 border border-dashed border-ivory-300 py-10 px-6 text-center">
                  <p className="text-sm text-charcoal-500">
                    Run a discovered tool to inspect its live response here.
                  </p>
                </div>
              ) : !lastResult.ok ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <div>
                    <p className="font-medium">{lastResult.toolName} returned an error</p>
                    <p className="text-xs mt-1 leading-relaxed">{lastResult.error}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lastResult.toolName} executed successfully</span>
                  </div>

                  {/* Structured rendering if array of objects (Sheets / Calendar / Search results) */}
                  {resultRecords.length > 0 && (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto">
                      {resultRecords.slice(0, 12).map((rec, idx) => {
                        const url = typeof rec.url === 'string' && isSafeHttpUrl(rec.url) ? rec.url : null;
                        const title = String(rec.title || rec.summary || rec.name || `Result ${idx + 1}`);
                        const body = String(rec.content || rec.snippet || rec.extract || rec.description || '');
                        return (
                          <div key={idx} className="rounded-xl border border-ivory-200 bg-ivory-50 p-3.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-medium text-forest-900">{title}</span>
                              {url && (
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sage-600 hover:text-forest-900 shrink-0"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                            {body && <p className="text-charcoal-600 mt-1 line-clamp-3 leading-relaxed">{body}</p>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <pre className="rounded-xl bg-forest-950 text-ivory-100 p-4 text-xs font-mono overflow-x-auto max-h-80 whitespace-pre-wrap">
                    {extractResultText(lastResult.data)}
                  </pre>
                </div>
              )}
            </div>

            {/* Calculator History */}
            {tab === 'calculator' && calcHistory.length > 0 && (
              <div className="rounded-2xl bg-white border border-ivory-300 p-5">
                <h3 className="font-display text-lg font-medium text-forest-900 mb-3">Calculation History</h3>
                <div className="divide-y divide-ivory-200">
                  {calcHistory.map((item, i) => (
                    <div key={`${item.time}-${i}`} className="py-2.5 flex items-center justify-between gap-3 text-xs font-mono">
                      <span className="text-charcoal-500 truncate">{item.expr}</span>
                      <span className="text-forest-900 font-medium tabular-nums shrink-0">{item.result}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent History for this tab */}
            <div className="rounded-2xl bg-white border border-ivory-300 p-5">
              <h3 className="font-display text-lg font-medium text-forest-900 mb-3">Execution History</h3>
              {logs.filter((l) => tab === 'explorer' || l.category === tab).length === 0 ? (
                <p className="text-xs text-charcoal-500">No executions logged yet for this view.</p>
              ) : (
                <div className="divide-y divide-ivory-200 max-h-60 overflow-y-auto">
                  {logs
                    .filter((l) => tab === 'explorer' || l.category === tab)
                    .slice(0, 10)
                    .map((l) => (
                      <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-mono text-forest-900 truncate">{l.toolName}</p>
                          <p className="text-charcoal-400">{formatRelativeTime(l.timestamp)} · {l.source}</p>
                        </div>
                        <span
                          className={`font-medium shrink-0 ${
                            l.status === 'success' ? 'text-emerald-700' : l.status === 'error' ? 'text-red-700' : 'text-gold-600'
                          }`}
                        >
                          {l.status}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title="Confirm Tool Execution"
        description={
          pendingConfirm?.tool.sensitiveReason ||
          'This MCP tool modifies external data or sends a message. Confirm before executing.'
        }
        toolName={pendingConfirm?.tool.name}
        payloadPreview={pendingConfirm?.args}
        busy={executing}
        onConfirm={() => {
          if (pendingConfirm) runTool(pendingConfirm.tool, pendingConfirm.args, true);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
