import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { mcpManager } from './server/mcpClient.js';
import { runAssistantTurn } from './server/geminiService.js';
import { appStore } from './server/store.js';
import type { ClinicKnowledgeSection, DashboardMetrics, ToolCategory } from './shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '4mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    mcpStatus: mcpManager.getStatus().status,
  });
});

// Dashboard summary metrics (real state only, null for unavailable MCP data)
app.get('/api/dashboard', (_req, res) => {
  const mcp = mcpManager.getStatus();
  const categories: ToolCategory[] = ['email', 'calendar', 'sheets', 'tavily', 'wikipedia', 'calculator', 'other'];
  const labels: Record<ToolCategory, string> = {
    email: 'Email',
    calendar: 'Calendar',
    sheets: 'Sheets',
    tavily: 'Tavily',
    wikipedia: 'Wikipedia',
    calculator: 'Calculator',
    other: 'Other',
  };

  const distribution = categories.map((cat) => ({
    category: labels[cat],
    count: appStore.logs.filter((l) => l.category === cat).length,
    tools: mcp.tools.filter((t) => t.category === cat).length,
  }));

  // Group real executions by hour bucket (last 6 buckets with data or empty timeline)
  const bucketMap = new Map<string, { label: string; executions: number; errors: number }>();
  for (const log of [...appStore.logs].reverse()) {
    const dt = new Date(log.timestamp);
    const label = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const existing = bucketMap.get(label) ?? { label, executions: 0, errors: 0 };
    existing.executions += 1;
    if (log.status === 'error') existing.errors += 1;
    bucketMap.set(label, existing);
  }

  const metrics: DashboardMetrics = {
    totalCustomers: appStore.metrics.totalCustomers,
    totalAppointments: appStore.metrics.totalAppointments,
    upcomingAppointments: appStore.metrics.upcomingAppointments,
    emailsSent: appStore.metrics.emailsSent,
    mcpToolsAvailable: mcp.toolCount,
    recentExecutionsCount: appStore.logs.length,
    toolCategoryDistribution: distribution,
    executionTimeline: Array.from(bucketMap.values()).slice(-10),
  };

  res.json({
    metrics,
    mcp,
    recentLogs: appStore.logs.slice(0, 12),
    clinicKnowledgeReady: appStore.getCombinedKnowledgeText().length > 0,
  });
});

// MCP status & connection
app.get('/api/mcp/status', (_req, res) => {
  res.json(mcpManager.getStatus());
});

const connectSchema = z.object({
  serverUrl: z.string().min(1, 'MCP Server URL is required').max(1000),
  transport: z.enum(['auto', 'streamable-http', 'sse']).optional().default('auto'),
  authToken: z.string().max(4000).optional(),
  headerName: z.string().max(120).optional(),
  rawHeaderValue: z.string().max(4000).optional(),
});

app.post('/api/mcp/connect', async (req, res) => {
  const parsed = connectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid connection request.' });
    return;
  }

  try {
    const status = await mcpManager.connect(parsed.data);
    res.json(status);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(400).json({
      error: message,
      status: mcpManager.getStatus(),
    });
  }
});

app.post('/api/mcp/disconnect', async (_req, res) => {
  await mcpManager.disconnect();
  res.json(mcpManager.getStatus());
});

app.post('/api/mcp/refresh', async (_req, res) => {
  try {
    await mcpManager.discoverTools();
    res.json(mcpManager.getStatus());
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to refresh tools.',
      status: mcpManager.getStatus(),
    });
  }
});

const executeSchema = z.object({
  toolName: z.string().min(1).max(200),
  args: z.record(z.string(), z.unknown()).optional().default({}),
  source: z.enum(['workspace', 'manual', 'assistant']).optional().default('manual'),
  confirmed: z.boolean().optional().default(false),
});

app.post('/api/mcp/execute', async (req, res) => {
  const parsed = executeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tool execution payload.' });
    return;
  }

  const { toolName, args, source, confirmed } = parsed.data;
  const tool = mcpManager.getToolByName(toolName);

  if (mcpManager.getStatus().status !== 'connected') {
    res.status(400).json({ error: 'No MCP server is connected. Connect your MCP Server URL first.' });
    return;
  }

  if (tool?.isSensitive && appStore.requireConfirmForSensitive && !confirmed) {
    res.status(409).json({
      requiresConfirmation: true,
      toolName,
      reason: tool.sensitiveReason || 'This action requires confirmation before execution.',
      args,
    });
    return;
  }

  try {
    const result = await mcpManager.callTool(toolName, args, source);
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Tool execution failed.',
    });
  }
});

// Pending confirmation approval / rejection from AI Assistant
const confirmActionSchema = z.object({
  decision: z.enum(['approve', 'cancel']),
});

app.post('/api/assistant/confirm/:id', async (req, res) => {
  const parsed = confirmActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid decision.' });
    return;
  }

  const pending = appStore.pendingConfirmations.get(req.params.id);
  if (!pending) {
    res.status(404).json({ error: 'Confirmation request not found or already resolved.' });
    return;
  }

  appStore.pendingConfirmations.delete(pending.id);
  const conv = appStore.conversations.get(pending.conversationId);

  if (parsed.data.decision === 'cancel') {
    appStore.addLog({
      toolName: pending.toolName,
      category: pending.category,
      source: 'assistant',
      args: pending.args,
      status: 'cancelled',
      durationMs: 0,
    });
    if (conv) {
      for (const m of conv.messages) {
        if (m.pendingConfirmations) {
          m.pendingConfirmations = m.pendingConfirmations.filter((p) => p.id !== pending.id);
        }
        if (m.toolCalls) {
          const tc = m.toolCalls.find((c) => c.name === pending.toolName && c.status === 'awaiting_confirmation');
          if (tc) tc.status = 'cancelled';
        }
      }
      conv.messages.push({
        id: `cancel-${pending.id}`,
        role: 'assistant',
        content: `Cancelled **${pending.toolName}** as requested. No external action was taken.`,
        createdAt: new Date().toISOString(),
      });
      conv.updatedAt = new Date().toISOString();
    }
    res.json({ ok: true, status: 'cancelled', conversation: conv });
    return;
  }

  try {
    const exec = await mcpManager.callTool(pending.toolName, pending.args, 'assistant');
    if (conv) {
      for (const m of conv.messages) {
        if (m.pendingConfirmations) {
          m.pendingConfirmations = m.pendingConfirmations.filter((p) => p.id !== pending.id);
        }
        if (m.toolCalls) {
          const tc = m.toolCalls.find((c) => c.name === pending.toolName && c.status === 'awaiting_confirmation');
          if (tc) {
            tc.status = exec.ok ? 'completed' : 'error';
            tc.result = exec.ok ? exec.result : undefined;
            tc.error = exec.ok ? undefined : exec.error;
            tc.durationMs = exec.durationMs;
          }
        }
      }
      conv.messages.push({
        id: `exec-${pending.id}`,
        role: 'assistant',
        content: exec.ok
          ? `Approved and executed **${pending.toolName}** successfully (${exec.durationMs} ms).`
          : `Attempted **${pending.toolName}**, but the MCP server returned an error: ${exec.error}`,
        createdAt: new Date().toISOString(),
        toolCalls: [
          {
            id: pending.id,
            name: pending.toolName,
            args: pending.args,
            status: exec.ok ? 'completed' : 'error',
            result: exec.ok ? exec.result : undefined,
            error: exec.ok ? undefined : exec.error,
            durationMs: exec.durationMs,
          },
        ],
      });
      conv.updatedAt = new Date().toISOString();
    }
    res.json({ ok: exec.ok, result: exec, conversation: conv });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Execution failed.' });
  }
});

// AI Assistant endpoints
app.get('/api/assistant/conversations', (_req, res) => {
  res.json({
    conversations: appStore.getConversationsList(),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    model: appStore.assistantModel,
  });
});

app.delete('/api/assistant/conversations/:id', (req, res) => {
  const deleted = appStore.deleteConversation(req.params.id);
  res.json({ ok: deleted });
});

const chatSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1, 'Message cannot be empty').max(8000),
});

app.post('/api/assistant/chat', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat payload.' });
    return;
  }

  try {
    const result = await runAssistantTurn({
      conversationId: parsed.data.conversationId,
      userMessage: parsed.data.message,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI assistant error.';
    const statusCode = /GEMINI_API_KEY|PERMISSION_DENIED|API_KEY_INVALID/i.test(message) ? 503 : 500;
    res.status(statusCode).json({ error: message });
  }
});

// Clinic authoritative knowledge document endpoints
app.get('/api/clinic/knowledge', (_req, res) => {
  res.json(appStore.clinicKnowledge);
});

const docSchema = z.object({
  documentName: z.string().max(200).nullable().optional().default(null),
  rawDocument: z.string().max(200000),
});

app.put('/api/clinic/knowledge/document', (req, res) => {
  const parsed = docSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid clinic document payload.' });
    return;
  }
  const updated = appStore.updateClinicDocument(parsed.data.documentName ?? null, parsed.data.rawDocument);
  res.json(updated);
});

const sectionSchema = z.object({
  content: z.string().max(50000),
});

app.put('/api/clinic/knowledge/sections/:key', (req, res) => {
  const parsed = sectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid section payload.' });
    return;
  }
  const key = req.params.key as ClinicKnowledgeSection['key'];
  const validKeys = appStore.clinicKnowledge.sections.map((s) => s.key);
  if (!validKeys.includes(key)) {
    res.status(404).json({ error: 'Unknown clinic knowledge section.' });
    return;
  }
  const updated = appStore.updateClinicSection(key, parsed.data.content);
  res.json(updated);
});

// Activity Logs
app.get('/api/logs', (_req, res) => {
  res.json({ logs: appStore.logs });
});

app.delete('/api/logs', (_req, res) => {
  appStore.logs = [];
  res.json({ ok: true });
});

// Settings
app.get('/api/settings', (_req, res) => {
  res.json({
    requireConfirmForSensitive: appStore.requireConfirmForSensitive,
    assistantModel: appStore.assistantModel,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    mcp: mcpManager.getStatus(),
  });
});

const settingsSchema = z.object({
  requireConfirmForSensitive: z.boolean().optional(),
});

app.put('/api/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }
  if (typeof parsed.data.requireConfirmForSensitive === 'boolean') {
    appStore.requireConfirmForSensitive = parsed.data.requireConfirmForSensitive;
  }
  res.json({
    requireConfirmForSensitive: appStore.requireConfirmForSensitive,
    assistantModel: appStore.assistantModel,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Mount Vite in dev or static build in prod
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  // Automatically connect to MCP server using .env settings
  const mcpUrl = process.env.MCP_SERVER_URL?.trim();

  if (mcpUrl) {
    try {
      const transportValue = process.env.MCP_TRANSPORT;

      const transport =
        transportValue === 'streamable-http' || transportValue === 'sse'
          ? transportValue
          : 'auto';

      await mcpManager.connect({
        serverUrl: mcpUrl,
        transport,
        authToken: process.env.MCP_AUTH_TOKEN,
        headerName: process.env.MCP_HEADER_NAME,
      });

      console.log('MCP server connected automatically.');
    } catch (error) {
      console.error('Automatic MCP connection failed:', error);
    }
  }
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Paws & Care server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Paws & Care server:', err);
  process.exit(1);
});
