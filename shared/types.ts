export type NavPage =
  | 'dashboard'
  | 'assistant'
  | 'mcp-tools'
  | 'appointments'
  | 'customers'
  | 'email-center'
  | 'services'
  | 'clinic-info'
  | 'activity-logs'
  | 'settings';

export type McpTransportType = 'auto' | 'streamable-http' | 'sse';

export type McpConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type ToolCategory =
  | 'email'
  | 'calendar'
  | 'sheets'
  | 'tavily'
  | 'wikipedia'
  | 'calculator'
  | 'other';

export interface JsonSchemaProperty {
  type?: string | string[];
  description?: string;
  enum?: Array<string | number | boolean>;
  default?: unknown;
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  minimum?: number;
  maximum?: number;
}

export interface JsonSchemaObject {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean | JsonSchemaProperty;
}

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  inputSchema: JsonSchemaObject;
  category: ToolCategory;
  isSensitive: boolean;
  sensitiveReason?: string;
}

export interface McpStatusResponse {
  status: McpConnectionStatus;
  serverUrl: string | null;
  transport: McpTransportType | null;
  activeTransport: 'streamable-http' | 'sse' | null;
  serverInfo?: {
    name?: string;
    version?: string;
  };
  connectedAt: string | null;
  lastError: string | null;
  authRequired: boolean;
  hasAuthHeader: boolean;
  toolCount: number;
  tools: DiscoveredMcpTool[];
}

export interface ToolExecutionLog {
  id: string;
  timestamp: string;
  toolName: string;
  category: ToolCategory;
  source: 'assistant' | 'workspace' | 'manual';
  args: Record<string, unknown>;
  status: 'success' | 'error' | 'awaiting_confirmation' | 'cancelled';
  durationMs: number;
  result?: unknown;
  error?: string;
}

export interface ChatToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'completed' | 'error' | 'awaiting_confirmation' | 'cancelled';
  result?: unknown;
  error?: string;
  durationMs?: number;
}

export interface PendingConfirmation {
  id: string;
  toolName: string;
  category: ToolCategory;
  reason: string;
  args: Record<string, unknown>;
  createdAt: string;
  conversationId: string;
}

export interface ChatSourceLink {
  title: string;
  url: string;
  kind?: 'tavily' | 'wikipedia' | 'mcp' | 'web';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  toolCalls?: ChatToolCallRecord[];
  sources?: ChatSourceLink[];
  pendingConfirmations?: PendingConfirmation[];
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ClinicKnowledgeSection {
  id: string;
  key:
    | 'consultations'
    | 'vaccinations'
    | 'diagnostics'
    | 'surgery_dental'
    | 'grooming'
    | 'boarding'
    | 'pet_food'
    | 'accessories'
    | 'preventive'
    | 'emergency'
    | 'team'
    | 'hours_contact';
  title: string;
  content: string;
  updatedAt: string | null;
}

export interface ClinicKnowledgeState {
  documentName: string | null;
  rawDocument: string;
  updatedAt: string | null;
  sections: ClinicKnowledgeSection[];
}

export interface DashboardMetrics {
  totalCustomers: number | null;
  totalAppointments: number | null;
  upcomingAppointments: number | null;
  emailsSent: number;
  mcpToolsAvailable: number;
  recentExecutionsCount: number;
  toolCategoryDistribution: Array<{ category: string; count: number; tools: number }>;
  executionTimeline: Array<{ label: string; executions: number; errors: number }>;
}

export interface ExpectedToolSlot {
  category: ToolCategory;
  label: string;
  description: string;
  matchedTools: DiscoveredMcpTool[];
}
