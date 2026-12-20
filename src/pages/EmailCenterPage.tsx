import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Mail, Plug, Send } from 'lucide-react';
import type { DiscoveredMcpTool, McpStatusResponse, ToolExecutionLog } from '../../shared/types';
import { api } from '../lib/api';
import { findToolsByCategory, formatRelativeTime } from '../lib/toolUtils';
import { DynamicSchemaForm } from '../components/DynamicSchemaForm';
import { ConfirmModal } from '../components/ConfirmModal';

interface EmailCenterPageProps {
  mcpStatus: McpStatusResponse;
  logs: ToolExecutionLog[];
  onOpenConnect: () => void;
  onActivityChanged: () => void;
}

export function EmailCenterPage({ mcpStatus, logs, onOpenConnect, onActivityChanged }: EmailCenterPageProps) {
  const emailTools = useMemo(() => findToolsByCategory(mcpStatus.tools, 'email'), [mcpStatus.tools]);
  const [selectedToolName, setSelectedToolName] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ tool: DiscoveredMcpTool; args: Record<string, unknown> } | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const activeTool =
    emailTools.find((t) => t.name === selectedToolName) ??
    emailTools.find((t) => /(send|compose|mail)/i.test(t.name)) ??
    emailTools[0] ??
    null;
  const isConnected = mcpStatus.status === 'connected' && emailTools.length > 0;
  const emailLogs = logs.filter((l) => l.category === 'email');

  const executeEmail = async (tool: DiscoveredMcpTool, args: Record<string, unknown>, confirmed = false) => {
    if (!confirmed) {
      setPendingConfirm({ tool, args });
      return;
    }
    setSending(true);
    setPendingConfirm(null);
    setFeedback(null);
    try {
      await api.executeTool({
        toolName: tool.name,
        args,
        source: 'workspace',
        confirmed: true,
      });
      setFeedback({ ok: true, message: `Email action "${tool.name}" executed successfully.` });
      onActivityChanged();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Email execution failed.',
      });
      onActivityChanged();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Email Integration via MCP</p>
          <h1 className="font-display text-3xl font-medium text-forest-900">Email Center</h1>
        </div>
        {!isConnected && (
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium"
          >
            <Plug className="w-3.5 h-3.5 text-gold-400" />
            Connect Email MCP Tool
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-ivory-300 p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-medium text-forest-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-sage-600" />
              Compose Dispatch
            </h2>
            {activeTool && <span className="text-xs font-mono text-sage-600">{activeTool.name}</span>}
          </div>

          {!isConnected ? (
            <div className="rounded-xl bg-ivory-50 border border-dashed border-ivory-300 py-12 px-6 text-center">
              <Mail className="w-8 h-8 text-sage-500 mx-auto mb-3" />
              <p className="font-display text-xl text-forest-900">Email tool not connected</p>
              <p className="text-sm text-charcoal-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
                Connect your MCP Server URL to load the exact fields required by your existing Email tool. Confirmation is always required before sending.
              </p>
              <button
                type="button"
                onClick={onOpenConnect}
                className="mt-5 px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-sm font-medium"
              >
                Connect MCP Server
              </button>
            </div>
          ) : (
            <>
              {emailTools.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {emailTools.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => setSelectedToolName(t.name)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono ${
                        activeTool?.name === t.name
                          ? 'bg-forest-900 text-ivory-50'
                          : 'bg-ivory-200 text-charcoal-700 hover:bg-sage-100'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
              {activeTool && (
                <DynamicSchemaForm
                  tool={activeTool}
                  executing={sending}
                  submitLabel="Review & Send Email"
                  onExecute={(args) => executeEmail(activeTool, args)}
                />
              )}
            </>
          )}
        </div>

        <aside className="lg:col-span-5 rounded-2xl bg-white border border-ivory-300 p-6 space-y-4">
          <h3 className="font-display text-xl font-medium text-forest-900">Dispatch History</h3>
          {emailLogs.length === 0 ? (
            <p className="text-sm text-charcoal-500 leading-relaxed">
              Verified emails sent through your MCP Email tool will appear here with timestamps and status.
            </p>
          ) : (
            <div className="divide-y divide-ivory-200">
              {emailLogs.map((log) => (
                <div key={log.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-medium text-forest-900 truncate">{log.toolName}</span>
                    <span
                      className={`font-medium shrink-0 ${
                        log.status === 'success' ? 'text-emerald-700' : log.status === 'error' ? 'text-red-700' : 'text-gold-600'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <p className="text-xs text-charcoal-500 truncate">
                    {String(log.args.subject || log.args.to || log.args.recipient || 'Email action')} · {formatRelativeTime(log.timestamp)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title="Confirm Sending Email"
        description="Please review the recipient, subject, and message before dispatching this real email."
        toolName={pendingConfirm?.tool.name}
        payloadPreview={pendingConfirm?.args}
        confirmLabel="Send Email"
        busy={sending}
        onConfirm={() => {
          if (pendingConfirm) executeEmail(pendingConfirm.tool, pendingConfirm.args, true);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
