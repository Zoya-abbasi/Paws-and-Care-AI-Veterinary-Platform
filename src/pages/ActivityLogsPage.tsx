import { useMemo, useState } from 'react';
import { Activity, Search, Trash2, X } from 'lucide-react';
import type { ToolExecutionLog } from '../../shared/types';
import { api } from '../lib/api';
import { categoryLabel, extractResultText } from '../lib/toolUtils';

interface ActivityLogsPageProps {
  logs: ToolExecutionLog[];
  onRefresh: () => void;
}

export function ActivityLogsPage({ logs, onRefresh }: ActivityLogsPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error' | 'awaiting_confirmation' | 'cancelled'>('all');
  const [selected, setSelected] = useState<ToolExecutionLog | null>(null);
  const [clearing, setClearing] = useState(false);

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      if (statusFilter !== 'all' && log.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          log.toolName.toLowerCase().includes(q) ||
          log.category.toLowerCase().includes(q) ||
          log.source.toLowerCase().includes(q) ||
          JSON.stringify(log.args).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, search, statusFilter]);

  const handleClear = async () => {
    setClearing(true);
    try {
      await api.clearLogs();
      onRefresh();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Execution Audit Trail</p>
          <h1 className="font-display text-3xl font-medium text-forest-900">Activity Logs</h1>
        </div>
        {logs.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={clearing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-ivory-300 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-charcoal-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Session Logs
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by tool name, category, or argument…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-ivory-300 bg-white text-sm text-charcoal-900 focus:border-forest-700"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ivory-200 border border-ivory-300 overflow-x-auto">
          {([
            { id: 'all', label: 'All' },
            { id: 'success', label: 'Success' },
            { id: 'error', label: 'Error' },
            { id: 'awaiting_confirmation', label: 'Pending' },
            { id: 'cancelled', label: 'Cancelled' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                statusFilter === opt.id ? 'bg-white text-forest-900 shadow-xs' : 'text-charcoal-500 hover:text-forest-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-ivory-300 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <Activity className="w-8 h-8 text-sage-500 mx-auto mb-3" />
            <h2 className="font-display text-xl font-medium text-forest-900">
              {logs.length === 0 ? 'No executions recorded yet' : 'No logs match your filters'}
            </h2>
            <p className="text-sm text-charcoal-500 mt-1.5 max-w-md mx-auto">
              Real MCP tool invocations executed by the AI Assistant or dedicated workspaces appear here with full audit details.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-ivory-50 border-b border-ivory-200 text-xs font-medium text-charcoal-500">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Tool</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Source</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {filtered.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelected(log)}
                    className="hover:bg-sage-50/70 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3 text-xs font-mono text-charcoal-500 whitespace-nowrap tabular-nums">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs font-medium text-forest-900 whitespace-nowrap">
                      {log.toolName}
                    </td>
                    <td className="px-5 py-3 text-xs text-charcoal-600 whitespace-nowrap">
                      {categoryLabel(log.category)}
                    </td>
                    <td className="px-5 py-3 text-xs text-charcoal-600 capitalize whitespace-nowrap">
                      {log.source}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          log.status === 'success'
                            ? 'text-emerald-700'
                            : log.status === 'error'
                              ? 'text-red-700'
                              : log.status === 'cancelled'
                                ? 'text-charcoal-500'
                                : 'text-gold-600'
                        }
                      >
                        {log.status === 'awaiting_confirmation' ? 'Pending approval' : log.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs font-mono text-charcoal-500 text-right tabular-nums whitespace-nowrap">
                      {log.durationMs > 0 ? `${log.durationMs}ms` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/45 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-ivory-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-sage-600">{categoryLabel(selected.category)} · {selected.source}</p>
                <h3 className="font-display text-2xl font-medium text-forest-900">{selected.toolName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg hover:bg-ivory-200 text-charcoal-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <p className="text-xs font-medium text-charcoal-500 mb-1.5">Arguments</p>
              <pre className="rounded-xl bg-ivory-100 border border-ivory-300 p-3.5 text-xs font-mono overflow-x-auto">
                {JSON.stringify(selected.args, null, 2)}
              </pre>
            </div>
            {selected.result !== undefined && (
              <div>
                <p className="text-xs font-medium text-charcoal-500 mb-1.5">Result</p>
                <pre className="rounded-xl bg-forest-950 text-ivory-100 p-3.5 text-xs font-mono overflow-x-auto max-h-72 whitespace-pre-wrap">
                  {extractResultText(selected.result)}
                </pre>
              </div>
            )}
            {selected.error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                {selected.error}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
