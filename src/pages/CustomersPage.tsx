import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import type { DiscoveredMcpTool, McpStatusResponse } from '../../shared/types';
import { api } from '../lib/api';
import { extractArrayRecords, findToolsByCategory, tryParseJson } from '../lib/toolUtils';
import { DynamicSchemaForm } from '../components/DynamicSchemaForm';
import { ConfirmModal } from '../components/ConfirmModal';

interface CustomersPageProps {
  mcpStatus: McpStatusResponse;
  onOpenConnect: () => void;
  onActivityChanged: () => void;
}

export function CustomersPage({ mcpStatus, onOpenConnect, onActivityChanged }: CustomersPageProps) {
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<Record<string, unknown> | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ tool: DiscoveredMcpTool; args: Record<string, unknown> } | null>(null);

  const sheetTools = useMemo(() => findToolsByCategory(mcpStatus.tools, 'sheets'), [mcpStatus.tools]);
  const readTool = sheetTools.find((t) => /(read|get|list|fetch|search)/i.test(t.name)) ?? sheetTools[0] ?? null;
  const writeTool = sheetTools.find((t) => /(append|add|write|insert|update|create)/i.test(t.name)) ?? sheetTools[0] ?? null;
  const isConnected = mcpStatus.status === 'connected' && sheetTools.length > 0;

  const handleLoad = async () => {
    if (!readTool) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.executeTool({
        toolName: readTool.name,
        args: {},
        source: 'workspace',
      });
      const parsed = tryParseJson(res.result);
      setRecords(extractArrayRecords(parsed));
      setHasLoaded(true);
      onActivityChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch customer records.');
      onActivityChanged();
    } finally {
      setLoading(false);
    }
  };

  const handleAppend = async (tool: DiscoveredMcpTool, args: Record<string, unknown>, confirmed = false) => {
    if (tool.isSensitive && !confirmed) {
      setPendingConfirm({ tool, args });
      return;
    }
    setAdding(true);
    setPendingConfirm(null);
    setError(null);
    try {
      await api.executeTool({
        toolName: tool.name,
        args,
        source: 'workspace',
        confirmed,
      });
      setShowAdd(false);
      onActivityChanged();
      if (readTool) await handleLoad();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add customer record.');
    } finally {
      setAdding(false);
    }
  };

  const columns = useMemo(() => {
    if (records.length === 0) return [];
    const keys = new Set<string>();
    records.slice(0, 20).forEach((r) => Object.keys(r).forEach((k) => keys.add(k)));
    return Array.from(keys).slice(0, 7);
  }, [records]);

  const filtered = useMemo(() => {
    if (!search.trim()) return records;
    const q = search.trim().toLowerCase();
    return records.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [records, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Google Sheets via MCP</p>
          <h1 className="font-display text-3xl font-medium text-forest-900">Customers &amp; Pets</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isConnected ? (
            <>
              <button
                type="button"
                onClick={handleLoad}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-ivory-300 bg-white hover:bg-ivory-50 text-xs font-medium text-forest-900"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Sync Sheet
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Customer
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium"
            >
              <Plug className="w-3.5 h-3.5 text-gold-400" />
              Connect Google Sheets MCP
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers, pets, phone, or email…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-ivory-300 bg-white text-sm text-charcoal-900 placeholder:text-charcoal-400 focus:border-forest-700"
          />
        </div>
        <span className="text-xs text-charcoal-500 tabular-nums">
          {hasLoaded ? `${filtered.length} record${filtered.length === 1 ? '' : 's'}` : 'Not synced yet'}
        </span>
      </div>

      {/* Table or honest empty state */}
      <div className="rounded-2xl bg-white border border-ivory-300 overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-charcoal-500">
            <Loader2 className="w-6 h-6 animate-spin text-forest-700 mb-2" />
            <p className="text-sm">Reading records from Google Sheets…</p>
          </div>
        ) : !isConnected ? (
          <div className="py-16 px-6 text-center">
            <Users className="w-8 h-8 text-sage-500 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-medium text-forest-900">
              No customer records loaded
            </h2>
            <p className="text-sm text-charcoal-500 mt-1.5 max-w-md mx-auto leading-relaxed">
              Connect your MCP Server URL to read and append real customer and pet profiles from your existing Google Sheets integration.
            </p>
            <button
              type="button"
              onClick={onOpenConnect}
              className="mt-5 px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-sm font-medium"
            >
              Connect MCP Server
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <Users className="w-8 h-8 text-sage-500 mx-auto mb-3" />
            <h2 className="font-display text-xl font-medium text-forest-900">
              {hasLoaded ? 'No matching customer records' : 'Ready to sync Google Sheets'}
            </h2>
            <p className="text-sm text-charcoal-500 mt-1.5">
              {hasLoaded
                ? 'Try clearing your search query or add a new customer record.'
                : 'Click Sync Sheet above to load live rows using your discovered MCP tool.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-ivory-50 border-b border-ivory-200 text-xs font-medium text-charcoal-500">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-5 py-3 whitespace-nowrap">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {filtered.map((row, idx) => (
                  <tr
                    key={idx}
                    onClick={() => setSelectedRecord(row)}
                    className="hover:bg-sage-50/70 cursor-pointer transition-colors"
                  >
                    {columns.map((col) => (
                      <td key={col} className="px-5 py-3 text-charcoal-800 max-w-[240px] truncate">
                        {typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Detail Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/45 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-ivory-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-2xl font-medium text-forest-900">Record Details</h3>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 rounded-lg hover:bg-ivory-200 text-charcoal-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="divide-y divide-ivory-200 max-h-[60vh] overflow-y-auto">
              {Object.entries(selectedRecord).map(([k, v]) => (
                <div key={k} className="py-2.5 grid grid-cols-3 gap-3 text-sm">
                  <dt className="font-medium text-charcoal-500 truncate">{k}</dt>
                  <dd className="col-span-2 text-charcoal-900 break-words">
                    {typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—')}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Add Record Modal */}
      {showAdd && writeTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/45 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-ivory-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-sage-600">{writeTool.name}</p>
                <h3 className="font-display text-2xl font-medium text-forest-900">Add Customer Record</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-lg hover:bg-ivory-200 text-charcoal-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <DynamicSchemaForm
              tool={writeTool}
              executing={adding}
              submitLabel="Review & Save"
              onExecute={(args) => handleAppend(writeTool, args)}
            />
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title="Confirm Sheet Update"
        description="This action writes a real record to your Google Sheets customer log."
        toolName={pendingConfirm?.tool.name}
        payloadPreview={pendingConfirm?.args}
        busy={adding}
        onConfirm={() => {
          if (pendingConfirm) handleAppend(pendingConfirm.tool, pendingConfirm.args, true);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
