import type {
  ChatMessage,
  ClinicKnowledgeSection,
  ClinicKnowledgeState,
  Conversation,
  DashboardMetrics,
  McpStatusResponse,
  McpTransportType,
  ToolExecutionLog,
} from '../../shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    (err as Error & { data?: unknown; status?: number }).data = data;
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getDashboard: () =>
    requestJson<{
      metrics: DashboardMetrics;
      mcp: McpStatusResponse;
      recentLogs: ToolExecutionLog[];
      clinicKnowledgeReady: boolean;
    }>('/api/dashboard'),

  getMcpStatus: () => requestJson<McpStatusResponse>('/api/mcp/status'),

  connectMcp: (payload: {
    serverUrl: string;
    transport?: McpTransportType;
    authToken?: string;
    headerName?: string;
    rawHeaderValue?: string;
  }) =>
    requestJson<McpStatusResponse>('/api/mcp/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  disconnectMcp: () =>
    requestJson<McpStatusResponse>('/api/mcp/disconnect', {
      method: 'POST',
    }),

  refreshMcp: () =>
    requestJson<McpStatusResponse>('/api/mcp/refresh', {
      method: 'POST',
    }),

  executeTool: (payload: {
    toolName: string;
    args: Record<string, unknown>;
    source?: 'workspace' | 'manual' | 'assistant';
    confirmed?: boolean;
  }) =>
    requestJson<{ ok: boolean; result?: unknown; error?: string; durationMs: number; logId: string }>(
      '/api/mcp/execute',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getConversations: () =>
    requestJson<{ conversations: Conversation[]; hasGeminiKey: boolean; model: string }>(
      '/api/assistant/conversations'
    ),

  deleteConversation: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/assistant/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendChatMessage: (payload: { conversationId?: string; message: string }) =>
    requestJson<{ conversationId: string; assistantMessage: ChatMessage }>('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmAssistantAction: (id: string, decision: 'approve' | 'cancel') =>
    requestJson<{ ok: boolean; status?: string; conversation?: Conversation; result?: unknown }>(
      `/api/assistant/confirm/${encodeURIComponent(id)}`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    ),

  getClinicKnowledge: () => requestJson<ClinicKnowledgeState>('/api/clinic/knowledge'),

  saveClinicDocument: (documentName: string | null, rawDocument: string) =>
    requestJson<ClinicKnowledgeState>('/api/clinic/knowledge/document', {
      method: 'PUT',
      body: JSON.stringify({ documentName, rawDocument }),
    }),

  saveClinicSection: (key: ClinicKnowledgeSection['key'], content: string) =>
    requestJson<ClinicKnowledgeState>(`/api/clinic/knowledge/sections/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  getLogs: () => requestJson<{ logs: ToolExecutionLog[] }>('/api/logs'),

  clearLogs: () =>
    requestJson<{ ok: boolean }>('/api/logs', {
      method: 'DELETE',
    }),

  getSettings: () =>
    requestJson<{
      requireConfirmForSensitive: boolean;
      assistantModel: string;
      hasGeminiKey: boolean;
      mcp: McpStatusResponse;
    }>('/api/settings'),

  updateSettings: (payload: { requireConfirmForSensitive?: boolean }) =>
    requestJson<{
      requireConfirmForSensitive: boolean;
      assistantModel: string;
      hasGeminiKey: boolean;
    }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
