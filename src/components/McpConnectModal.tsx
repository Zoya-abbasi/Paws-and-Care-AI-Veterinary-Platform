import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Plug, X } from 'lucide-react';
import type { McpStatusResponse, McpTransportType } from '../../shared/types';
import { api } from '../lib/api';

interface McpConnectModalProps {
  open: boolean;
  onClose: () => void;
  mcpStatus: McpStatusResponse;
  onConnected: (status: McpStatusResponse) => void;
}

export function McpConnectModal({ open, onClose, mcpStatus, onConnected }: McpConnectModalProps) {
  const [serverUrl, setServerUrl] = useState(mcpStatus.serverUrl ?? '');
  const [transport, setTransport] = useState<McpTransportType>(mcpStatus.transport ?? 'auto');
  const [showAuth, setShowAuth] = useState(mcpStatus.authRequired);
  const [authToken, setAuthToken] = useState('');
  const [headerName, setHeaderName] = useState('Authorization');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setServerUrl(mcpStatus.serverUrl ?? '');
      setTransport(mcpStatus.transport ?? 'auto');
      setShowAuth(mcpStatus.authRequired);
      setError(null);
    }
  }, [open, mcpStatus.serverUrl, mcpStatus.transport, mcpStatus.authRequired]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!serverUrl.trim()) {
      setError('Please enter your MCP Server URL.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await api.connectMcp({
        serverUrl: serverUrl.trim(),
        transport,
        ...(authToken.trim() ? { authToken: authToken.trim(), headerName: headerName.trim() || 'Authorization' } : {}),
      });
      setAuthToken('');
      onConnected(updated);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to connect to MCP server.';
      setError(message);
      if (/401|403|auth/i.test(message)) {
        setShowAuth(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-forest-950/45 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mcp-connect-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-lg rounded-2xl bg-white border border-ivory-300 shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4 px-7 pt-7 pb-5 border-b border-ivory-200">
              <div>
                <p className="text-xs font-medium text-sage-600 mb-1">Server Integration</p>
                <h2 id="mcp-connect-title" className="font-display text-2xl font-medium text-forest-900">
                  Connect Your MCP Server
                </h2>
                <p className="text-sm text-charcoal-500 mt-1.5 leading-relaxed">
                  Enter your MCP Server URL below. Available tools, descriptions, and input schemas will be discovered automatically from the server.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 rounded-lg text-charcoal-500 hover:bg-ivory-200 hover:text-forest-900 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="px-7 py-6 space-y-5">
              <div>
                <label htmlFor="mcp-url-input" className="block text-sm font-medium text-charcoal-900 mb-1.5">
                  MCP Server URL
                </label>
                <input
                  id="mcp-url-input"
                  type="url"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://your-mcp-server.example.com/mcp"
                  autoFocus
                  className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-4 py-3 text-sm font-mono text-charcoal-900 placeholder:text-charcoal-400 focus:border-forest-700 focus:bg-white transition-colors"
                />
                <p className="text-xs text-charcoal-500 mt-1.5">
                  Supports Streamable HTTP and SSE transports over HTTPS via our backend client.
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAuth((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sage-600 hover:text-forest-900 transition-colors"
                >
                  {showAuth ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  Optional transport &amp; authentication settings
                </button>

                <AnimatePresence initial={false}>
                  {showAuth && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-4 space-y-4">
                        <div>
                          <label className="block text-xs font-medium text-charcoal-700 mb-1.5">
                            Transport Protocol
                          </label>
                          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-ivory-200">
                            {([
                              { id: 'auto', label: 'Auto-detect' },
                              { id: 'streamable-http', label: 'Streamable HTTP' },
                              { id: 'sse', label: 'SSE' },
                            ] as const).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setTransport(opt.id)}
                                className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                                  transport === opt.id
                                    ? 'bg-white text-forest-900 shadow-xs'
                                    : 'text-charcoal-500 hover:text-forest-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-1">
                            <label htmlFor="mcp-header-name" className="block text-xs font-medium text-charcoal-700 mb-1">
                              Header Name
                            </label>
                            <input
                              id="mcp-header-name"
                              type="text"
                              value={headerName}
                              onChange={(e) => setHeaderName(e.target.value)}
                              placeholder="Authorization"
                              className="w-full rounded-lg border border-ivory-300 bg-ivory-50 px-3 py-2 text-xs font-mono text-charcoal-900"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label htmlFor="mcp-auth-token" className="block text-xs font-medium text-charcoal-700 mb-1">
                              Bearer Token / Header Value (optional)
                            </label>
                            <input
                              id="mcp-auth-token"
                              type="password"
                              value={authToken}
                              onChange={(e) => setAuthToken(e.target.value)}
                              placeholder="Only needed if your server requires auth"
                              className="w-full rounded-lg border border-ivory-300 bg-ivory-50 px-3 py-2 text-xs font-mono text-charcoal-900"
                            />
                          </div>
                        </div>
                        <p className="text-xs text-charcoal-500">
                          Authentication tokens are held exclusively in server memory and are never returned to or stored in the browser.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-ivory-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-sm font-medium text-charcoal-700 hover:text-forest-900 rounded-xl hover:bg-ivory-200 transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-ivory-50 bg-forest-900 hover:bg-forest-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Connecting &amp; Discovering…
                    </>
                  ) : (
                    <>
                      <Plug className="w-4 h-4" />
                      Connect &amp; Discover Tools
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
