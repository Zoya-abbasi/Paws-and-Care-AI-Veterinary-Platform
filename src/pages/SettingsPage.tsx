import { useEffect, useState } from 'react';
import { CheckCircle2, Plug, ShieldCheck, Unplug } from 'lucide-react';
import type { McpStatusResponse } from '../../shared/types';
import { api } from '../lib/api';

interface SettingsPageProps {
  mcpStatus: McpStatusResponse;
  onStatusChange: (status: McpStatusResponse) => void;
  onOpenConnect: () => void;
}

export function SettingsPage({ mcpStatus, onStatusChange, onOpenConnect }: SettingsPageProps) {
  const [requireConfirm, setRequireConfirm] = useState(true);
  const [modelName, setModelName] = useState('gemini-helium');
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getSettings().then((data) => {
      setRequireConfirm(data.requireConfirmForSensitive);
      setModelName(data.assistantModel);
      setHasGeminiKey(data.hasGeminiKey);
    }).catch(() => {});
  }, []);

  const toggleConfirm = async (next: boolean) => {
    setRequireConfirm(next);
    setSaving(true);
    try {
      await api.updateSettings({ requireConfirmForSensitive: next });
      setSavedMsg('Safety preference updated.');
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    const updated = await api.disconnectMcp();
    onStatusChange(updated);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-medium text-sage-600 mb-1">Platform Configuration</p>
        <h1 className="font-display text-3xl font-medium text-forest-900">Settings</h1>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* MCP Server Configuration */}
      <section className="rounded-2xl bg-white border border-ivory-300 p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-medium text-forest-900">MCP Server Connection</h2>
            <p className="text-sm text-charcoal-500 mt-1">
              Manage your remote Model Context Protocol endpoint. Credentials stay exclusively in server memory.
            </p>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              mcpStatus.status === 'connected' ? 'text-emerald-700' : mcpStatus.status === 'error' ? 'text-red-700' : 'text-charcoal-400'
            }`}
          >
            {mcpStatus.status === 'connected' ? 'Connected' : mcpStatus.status === 'error' ? 'Error' : 'Disconnected'}
          </span>
        </div>

        <div className="rounded-xl bg-ivory-50 border border-ivory-200 p-4 text-xs space-y-1.5">
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Server URL</span>
            <span className="font-mono text-forest-900 truncate">{mcpStatus.serverUrl || 'Not configured'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Active Transport</span>
            <span className="font-mono text-forest-900">{mcpStatus.activeTransport || '—'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Discovered Tools</span>
            <span className="font-mono text-forest-900 tabular-nums">{mcpStatus.toolCount}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Auth Header Stored</span>
            <span className="text-forest-900">{mcpStatus.hasAuthHeader ? 'Yes (server memory)' : 'None'}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium"
          >
            <Plug className="w-3.5 h-3.5 text-gold-400" />
            {mcpStatus.status === 'connected' ? 'Update Server URL' : 'Connect MCP Server'}
          </button>
          {mcpStatus.status === 'connected' && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-ivory-300 bg-white hover:bg-red-50 hover:text-red-700 text-xs font-medium text-charcoal-700"
            >
              <Unplug className="w-3.5 h-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </section>

      {/* Safety Guardrails */}
      <section className="rounded-2xl bg-white border border-ivory-300 p-6 flex items-start justify-between gap-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-forest-800 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-xl font-medium text-forest-900">
              Confirm Sensitive Actions
            </h2>
            <p className="text-sm text-charcoal-500 mt-1 leading-relaxed">
              Require explicit approval before sending emails, creating or modifying Google Calendar events, or writing rows to Google Sheets.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={requireConfirm}
          disabled={saving}
          onClick={() => toggleConfirm(!requireConfirm)}
          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
            requireConfirm ? 'bg-forest-900' : 'bg-ivory-300'
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
              requireConfirm ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </section>

      {/* AI Inference Status (Read-only, never prompts for API keys) */}
      <section className="rounded-2xl bg-white border border-ivory-300 p-6 space-y-3">
        <h2 className="font-display text-xl font-medium text-forest-900">AI Assistant Runtime</h2>
        <p className="text-sm text-charcoal-500 leading-relaxed">
          AI model inference runs exclusively on the backend server using the configured environment secret.
        </p>
        <div className="rounded-xl bg-ivory-50 border border-ivory-200 p-4 text-xs space-y-1.5">
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Model</span>
            <span className="font-mono text-forest-900">{modelName}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-charcoal-500">Server Runtime Key</span>
            <span className={hasGeminiKey ? 'text-emerald-700 font-medium' : 'text-gold-600 font-medium'}>
              {hasGeminiKey ? 'Configured on server' : 'Not detected in environment'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
