import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import type {
  DiscoveredMcpTool,
  JsonSchemaObject,
  McpConnectionStatus,
  McpStatusResponse,
  McpTransportType,
  ToolCategory,
} from '../shared/types.js';
import { validateMcpServerUrl } from './urlValidator.js';
import { appStore } from './store.js';

function categorizeTool(name: string, description: string): ToolCategory {
  const text = `${name} ${description}`.toLowerCase();
  if (/(email|gmail|mail|smtp|send_message|compose)/.test(text)) return 'email';
  if (/(calendar|gcal|event|schedule|booking|appointment)/.test(text)) return 'calendar';
  if (/(sheet|sheets|spreadsheet|row|customer_record|append_row|table)/.test(text)) return 'sheets';
  if (/(tavily|web_search|search_web|internet_search)/.test(text)) return 'tavily';
  if (/(wiki|wikipedia|encyclopedia)/.test(text)) return 'wikipedia';
  if (/(calc|calculator|math|evaluate|arithmetic|compute)/.test(text)) return 'calculator';
  return 'other';
}

function detectSensitivity(name: string, description: string, category: ToolCategory): { isSensitive: boolean; reason?: string } {
  const text = `${name} ${description}`.toLowerCase();
  if (category === 'email' && /(send|reply|forward|compose|post|dispatch|deliver)/.test(text)) {
    return { isSensitive: true, reason: 'Sending an email delivers a real message to an external recipient.' };
  }
  if (category === 'calendar' && /(create|add|book|schedule|update|modify|delete|cancel|remove|patch|reschedule)/.test(text)) {
    return { isSensitive: true, reason: 'This action creates or modifies a real Google Calendar appointment.' };
  }
  if (category === 'sheets' && /(append|write|update|insert|add|delete|clear|modify|batch|edit)/.test(text)) {
    return { isSensitive: true, reason: 'This action writes to or modifies customer records in Google Sheets.' };
  }
  if (/(delete|remove|drop|destroy|send_email|write_file|overwrite)/.test(text)) {
    return { isSensitive: true, reason: 'This tool performs a modifying or external action.' };
  }
  return { isSensitive: false };
}

class McpManager {
  private client: Client | null = null;
  private status: McpConnectionStatus = 'disconnected';
  private serverUrl: string | null = null;
  private requestedTransport: McpTransportType | null = null;
  private activeTransport: 'streamable-http' | 'sse' | null = null;
  private serverInfo: { name?: string; version?: string } | undefined = undefined;
  private connectedAt: string | null = null;
  private lastError: string | null = null;
  private authRequired = false;
  private authHeaderValue: string | null = null;
  private customHeaderName: string | null = null;
  private tools: DiscoveredMcpTool[] = [];

  getStatus(): McpStatusResponse {
    return {
      status: this.status,
      serverUrl: this.serverUrl,
      transport: this.requestedTransport,
      activeTransport: this.activeTransport,
      serverInfo: this.serverInfo,
      connectedAt: this.connectedAt,
      lastError: this.lastError,
      authRequired: this.authRequired,
      hasAuthHeader: Boolean(this.authHeaderValue),
      toolCount: this.tools.length,
      tools: this.tools,
    };
  }

  getTools(): DiscoveredMcpTool[] {
    return this.tools;
  }

  getToolByName(name: string): DiscoveredMcpTool | undefined {
    return this.tools.find((t) => t.name === name);
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.authHeaderValue) {
      const headerName = this.customHeaderName?.trim() || 'Authorization';
      headers[headerName] = this.authHeaderValue;
    }
    return headers;
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        await this.client.close();
      } catch {
        // Ignore transport close errors
      }
      this.client = null;
    }
    this.status = 'disconnected';
    this.activeTransport = null;
    this.serverInfo = undefined;
    this.connectedAt = null;
    this.tools = [];
    this.authRequired = false;
  }

  private async tryConnectWithTransport(
    url: URL,
    transportKind: 'streamable-http' | 'sse',
    headers: Record<string, string>
  ): Promise<Client> {
    const client = new Client(
      {
        name: 'paws-and-care-platform',
        version: '1.0.0',
      },
      {
        capabilities: {},
      }
    );

    const requestInit: RequestInit = Object.keys(headers).length > 0 ? { headers } : {};

    if (transportKind === 'streamable-http') {
      const transport = new StreamableHTTPClientTransport(url, {
        requestInit,
      });
      await Promise.race([
        client.connect(transport),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Streamable HTTP connection timed out after 15 seconds.')), 15000)
        ),
      ]);
      return client;
    } else {
      const transport = new SSEClientTransport(url, {
        requestInit,
        eventSourceInit: {
          fetch: (input: string | URL | Request, init?: RequestInit) =>
            fetch(input, {
              ...init,
              headers: {
                ...(init?.headers instanceof Headers
                  ? Object.fromEntries(init.headers.entries())
                  : (init?.headers as Record<string, string> | undefined)),
                ...headers,
              },
            }),
        },
      });
      await Promise.race([
        client.connect(transport),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('SSE connection timed out after 15 seconds.')), 15000)
        ),
      ]);
      return client;
    }
  }

  async connect(options: {
    serverUrl: string;
    transport?: McpTransportType;
    authToken?: string;
    headerName?: string;
    rawHeaderValue?: string;
  }): Promise<McpStatusResponse> {
    const validation = await validateMcpServerUrl(options.serverUrl);
    if (!validation.ok) {
      this.status = 'error';
      this.lastError = validation.error;
      this.serverUrl = options.serverUrl.trim();
      this.authRequired = false;
      throw new Error(validation.error);
    }

    await this.disconnect();

    this.status = 'connecting';
    this.serverUrl = validation.url.toString();
    this.requestedTransport = options.transport ?? 'auto';
    this.lastError = null;
    this.authRequired = false;

    if (options.rawHeaderValue?.trim()) {
      this.customHeaderName = options.headerName?.trim() || 'Authorization';
      this.authHeaderValue = options.rawHeaderValue.trim();
    } else if (options.authToken?.trim()) {
      const token = options.authToken.trim();
      this.customHeaderName = options.headerName?.trim() || 'Authorization';
      this.authHeaderValue =
        this.customHeaderName.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(token)
          ? `Bearer ${token}`
          : token;
    } else {
      this.authHeaderValue = null;
      this.customHeaderName = null;
    }

    const headers = this.buildHeaders();
    const order: Array<'streamable-http' | 'sse'> =
      this.requestedTransport === 'streamable-http'
        ? ['streamable-http']
        : this.requestedTransport === 'sse'
          ? ['sse']
          : ['streamable-http', 'sse'];

    const errors: string[] = [];

    for (const kind of order) {
      try {
        const client = await this.tryConnectWithTransport(validation.url, kind, headers);
        this.client = client;
        this.activeTransport = kind;
        const info = client.getServerVersion();
        this.serverInfo = info ? { name: info.name, version: info.version } : undefined;
        await this.discoverTools();
        this.status = 'connected';
        this.connectedAt = new Date().toISOString();
        this.lastError = null;
        return this.getStatus();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${kind}: ${message}`);
        if (/\b(401|403|unauthorized|forbidden|authentication required)\b/i.test(message)) {
          this.authRequired = true;
        }
      }
    }

    this.status = 'error';
    const combined = errors.join(' | ');
    this.lastError = this.authRequired
      ? `The MCP server rejected the request due to authentication (401/403). Please provide the required Bearer token or API header. Details: ${combined}`
      : `Could not connect to the MCP server using ${order.join(' or ')}. Verify the URL, path (e.g., /mcp or /sse), and that the server is running. Details: ${combined}`;
    throw new Error(this.lastError);
  }

  async discoverTools(): Promise<DiscoveredMcpTool[]> {
    if (!this.client) {
      throw new Error('Not connected to an MCP server.');
    }
    const response = await this.client.listTools();
    const discovered: DiscoveredMcpTool[] = (response.tools ?? []).map((tool) => {
      const description = tool.description ?? '';
      const category = categorizeTool(tool.name, description);
      const sensitivity = detectSensitivity(tool.name, description, category);
      return {
        name: tool.name,
        description,
        inputSchema: (tool.inputSchema ?? { type: 'object', properties: {} }) as JsonSchemaObject,
        category,
        isSensitive: sensitivity.isSensitive,
        sensitiveReason: sensitivity.reason,
      };
    });

    this.tools = discovered;
    return discovered;
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    source: 'assistant' | 'workspace' | 'manual'
  ): Promise<{ ok: true; result: unknown; durationMs: number; logId: string } | { ok: false; error: string; durationMs: number; logId: string }> {
    if (!this.client || this.status !== 'connected') {
      throw new Error('No MCP server is currently connected. Connect your MCP Server URL first.');
    }

    const tool = this.getToolByName(name);
    const category: ToolCategory = tool?.category ?? categorizeTool(name, '');
    const start = Date.now();

    try {
      const raw = await this.client.callTool({
        name,
        arguments: args ?? {},
      });
      const durationMs = Date.now() - start;

      if (raw.isError) {
        const errorText = extractTextFromToolResult(raw) || 'Tool returned an error response.';
        const log = appStore.addLog({
          toolName: name,
          category,
          source,
          args: args ?? {},
          status: 'error',
          durationMs,
          error: errorText,
          result: raw,
        });
        return { ok: false, error: errorText, durationMs, logId: log.id };
      }

      const log = appStore.addLog({
        toolName: name,
        category,
        source,
        args: args ?? {},
        status: 'success',
        durationMs,
        result: raw,
      });

      this.tryUpdateMetricsFromResult(name, category, raw);

      return { ok: true, result: raw, durationMs, logId: log.id };
    } catch (err) {
      const durationMs = Date.now() - start;
      const errorMsg = err instanceof Error ? err.message : String(err);
      const log = appStore.addLog({
        toolName: name,
        category,
        source,
        args: args ?? {},
        status: 'error',
        durationMs,
        error: errorMsg,
      });
      return { ok: false, error: errorMsg, durationMs, logId: log.id };
    }
  }

  private tryUpdateMetricsFromResult(name: string, category: ToolCategory, raw: unknown): void {
    const text = extractTextFromToolResult(raw);
    if (!text) return;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return;
    }

    if (category === 'sheets') {
      const rows = extractArrayFromPayload(parsed, ['rows', 'values', 'records', 'data', 'customers']);
      if (rows) {
        const lower = name.toLowerCase();
        if (lower.includes('read') || lower.includes('list') || lower.includes('get') || lower.includes('fetch') || lower.includes('search')) {
          const hasHeader = rows.length > 0 && Array.isArray(rows[0]);
          appStore.metrics.totalCustomers = hasHeader ? Math.max(0, rows.length - 1) : rows.length;
        }
      }
    }

    if (category === 'calendar') {
      const events = extractArrayFromPayload(parsed, ['events', 'items', 'appointments', 'data']);
      if (events) {
        appStore.metrics.totalAppointments = events.length;
        const now = Date.now();
        const upcoming = events.filter((ev) => {
          if (!ev || typeof ev !== 'object') return false;
          const obj = ev as Record<string, unknown>;
          const startObj = obj.start as Record<string, unknown> | string | undefined;
          const dateStr =
            typeof startObj === 'string'
              ? startObj
              : startObj?.dateTime || startObj?.date || (obj.date as string | undefined) || (obj.startTime as string | undefined);
          if (!dateStr || typeof dateStr !== 'string') return false;
          const t = Date.parse(dateStr);
          return !Number.isNaN(t) && t >= now;
        });
        appStore.metrics.upcomingAppointments = upcoming.length;
      }
    }
  }
}

export function extractTextFromToolResult(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object') {
    const obj = raw as { content?: Array<{ type?: string; text?: string }>; structuredContent?: unknown };
    if (Array.isArray(obj.content)) {
      const texts = obj.content
        .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string);
      if (texts.length > 0) return texts.join('\n');
    }
    if (obj.structuredContent !== undefined) {
      return JSON.stringify(obj.structuredContent, null, 2);
    }
  }
  return JSON.stringify(raw, null, 2);
}

function extractArrayFromPayload(payload: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as unknown[];
    }
  }
  return null;
}

export const mcpManager = new McpManager();
