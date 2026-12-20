import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  ChatSourceLink,
  ChatToolCallRecord,
  DiscoveredMcpTool,
  JsonSchemaProperty,
  PendingConfirmation,
} from '../shared/types.js';
import { mcpManager, extractTextFromToolResult } from './mcpClient.js';
import { appStore } from './store.js';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable the AI Assistant.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeSchemaProperty(prop: JsonSchemaProperty): Record<string, unknown> {
  const rawType = Array.isArray(prop.type) ? prop.type.find((t) => t !== 'null') || 'string' : prop.type;
  const allowedTypes = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object']);
  const type = rawType && allowedTypes.has(rawType) ? rawType : 'string';

  const result: Record<string, unknown> = { type };
  if (prop.description) result.description = prop.description;
  if (Array.isArray(prop.enum) && prop.enum.length > 0) result.enum = prop.enum;
  if (type === 'array' && prop.items) {
    result.items = sanitizeSchemaProperty(prop.items);
  }
  if (type === 'object' && prop.properties && Object.keys(prop.properties).length > 0) {
    const nested: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(prop.properties)) {
      nested[k] = sanitizeSchemaProperty(v);
    }
    result.properties = nested;
    if (Array.isArray(prop.required) && prop.required.length > 0) {
      result.required = prop.required;
    }
  }
  return result;
}

function mapMcpToolsToGeminiTools(tools: DiscoveredMcpTool[]) {
  return tools.map((tool) => {
    const properties: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tool.inputSchema?.properties ?? {})) {
      properties[k] = sanitizeSchemaProperty(v);
    }
    const parameters: Record<string, unknown> = {
      type: 'object',
      properties,
    };
    if (Array.isArray(tool.inputSchema?.required) && tool.inputSchema.required.length > 0) {
      parameters.required = tool.inputSchema.required.filter((r) => r in properties);
    }
    return {
      type: 'function' as const,
      name: tool.name,
      description: tool.description || `Execute MCP tool "${tool.name}"`,
      parameters,
    };
  });
}

function buildSystemInstruction(): string {
  const mcpStatus = mcpManager.getStatus();
  const knowledgeText = appStore.getCombinedKnowledgeText();

  const toolSummary =
    mcpStatus.status === 'connected' && mcpStatus.tools.length > 0
      ? mcpStatus.tools
          .map((t) => `- ${t.name} (${t.category}): ${t.description || 'No description provided.'}`)
          .join('\n')
      : 'No MCP server is currently connected. Do not pretend you executed any tool or checked live calendars, sheets, or emails.';

  const knowledgeBlock = knowledgeText
    ? `\n\nAUTHORITATIVE PAWS & CARE CLINIC KNOWLEDGE:\n${knowledgeText}\n\nSTRICT ACCURACY RULE: Only quote clinic prices, doctors, operating hours, policies, vaccination schedules, grooming packages, or boarding terms that appear in the authoritative knowledge above (or are returned directly by an MCP tool). If a specific detail is not present, say clearly that it has not been added to the clinic document yet.`
    : `\n\nCLINIC KNOWLEDGE STATUS: The Paws & Care authoritative business information document has not been uploaded or entered yet. Do NOT invent clinic prices, doctor names, street addresses, phone numbers, vaccination costs, grooming prices, or operating hours. You may answer general veterinary wellness questions clearly (noting when something is general guidance and recommending verification with the clinic team), and let the user know they can add the official Paws & Care document in Clinic Information.`;

  return `You are the AI Operations & Care Assistant for Paws & Care Veterinary Clinic & Pet Store.

You speak warmly, clearly, and professionally—like a calm, knowledgeable veterinary care coordinator. Keep responses structured and easy to scan with short paragraphs or clean markdown lists when helpful.

CONNECTED MCP TOOLS (${mcpStatus.status}):
${toolSummary}

TOOL EXECUTION RULES:
- When a connected MCP tool can help answer the user's request (for example: calculator for treatment totals, Tavily for live web research, Wikipedia for educational topics, reading Google Calendar or Google Sheets), call it directly.
- You may call multiple tools in sequence if a task requires it.
- Sensitive actions (sending emails, creating/updating/deleting calendar events, appending/editing Google Sheets rows) are automatically routed through an approval step for the user before executing. Do not claim a sensitive action is completed until the user approves and the execution result is returned.
- Never fabricate tool outputs, customer records, appointment availability, or prices.${knowledgeBlock}`;
}

function extractSourcesFromResult(result: unknown, toolName: string): ChatSourceLink[] {
  const sources: ChatSourceLink[] = [];
  const seen = new Set<string>();

  const pushUrl = (url: string, title?: string, kind: ChatSourceLink['kind'] = 'web') => {
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    sources.push({ url, title: title || url, kind });
  };

  const lowerName = toolName.toLowerCase();
  const kind: ChatSourceLink['kind'] = lowerName.includes('tavily')
    ? 'tavily'
    : lowerName.includes('wiki')
      ? 'wikipedia'
      : 'mcp';

  const text = extractTextFromToolResult(result);
  try {
    const parsed = JSON.parse(text);
    const visit = (node: unknown, depth = 0) => {
      if (!node || depth > 5) return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item, depth + 1);
        return;
      }
      if (typeof node === 'object') {
        const obj = node as Record<string, unknown>;
        if (typeof obj.url === 'string') {
          pushUrl(obj.url, typeof obj.title === 'string' ? obj.title : undefined, kind);
        }
        if (typeof obj.link === 'string') {
          pushUrl(obj.link, typeof obj.title === 'string' ? obj.title : undefined, kind);
        }
        if (typeof obj.content_urls === 'object' && obj.content_urls !== null) {
          const desktop = (obj.content_urls as Record<string, unknown>).desktop as Record<string, unknown> | undefined;
          if (desktop && typeof desktop.page === 'string') {
            pushUrl(desktop.page, typeof obj.title === 'string' ? obj.title : 'Wikipedia article', 'wikipedia');
          }
        }
        for (const v of Object.values(obj)) {
          if (typeof v === 'object') visit(v, depth + 1);
        }
      }
    };
    visit(parsed);
  } catch {
    // Regex fallback for raw markdown/text URLs
    const matches = text.match(/https?:\/\/[^\s)>"']+/g) ?? [];
    for (const m of matches.slice(0, 6)) {
      pushUrl(m, undefined, kind);
    }
  }

  return sources.slice(0, 8);
}

function buildConversationInput(messages: ChatMessage[]) {
  return messages.map((msg) => ({
    type: 'user_input' as const,
    role: msg.role === 'assistant' ? 'model' : 'user',
    content: [
      {
        type: 'text' as const,
        text: msg.content,
      },
    ],
  }));
}

export async function runAssistantTurn(options: {
  conversationId?: string;
  userMessage: string;
}): Promise<{ conversationId: string; assistantMessage: ChatMessage }> {
  const ai = getAiClient();
  const conv = appStore.ensureConversation(options.conversationId);
  const userMsg: ChatMessage = {
    id: crypto.randomUUID(),
    role: 'user',
    content: options.userMessage.trim(),
    createdAt: new Date().toISOString(),
  };

  if (conv.messages.length === 0) {
    conv.title = userMsg.content.slice(0, 52) + (userMsg.content.length > 52 ? '…' : '');
  }
  conv.messages.push(userMsg);
  conv.updatedAt = userMsg.createdAt;

  const discoveredTools = mcpManager.getStatus().status === 'connected' ? mcpManager.getTools() : [];
  const geminiTools = discoveredTools.length > 0 ? mapMcpToolsToGeminiTools(discoveredTools) : undefined;
  const systemInstruction = buildSystemInstruction();

  // Keep prior text context compact and accurate (stateless turn replay with store: false)
  const historyBlocks = conv.messages.slice(-12).map((m) => {
    const label = m.role === 'user' ? 'User' : 'Assistant';
    let body = m.content;
    if (m.toolCalls && m.toolCalls.length > 0) {
      const summaries = m.toolCalls
        .map((tc) => `[Tool ${tc.name} -> ${tc.status}]`)
        .join(' ');
      body = `${body}\n${summaries}`;
    }
    return `${label}: ${body}`;
  });

  const initialPrompt =
    historyBlocks.length > 1
      ? `Conversation history:\n${historyBlocks.slice(0, -1).join('\n\n')}\n\nLatest user message:\n${userMsg.content}`
      : userMsg.content;

  const recordedCalls: ChatToolCallRecord[] = [];
  const sources: ChatSourceLink[] = [];
  const pendingConfirmations: PendingConfirmation[] = [];

  type StepLike = { type: string; id?: string; name?: string; arguments?: Record<string, unknown> };
  let stepInput: unknown = [{ type: 'user_input', content: [{ type: 'text', text: initialPrompt }] }];
  let finalText = '';
  const MAX_TOOL_ROUNDS = 5;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const interaction = await ai.interactions.create({
      model: appStore.assistantModel,
      input: stepInput as never,
      system_instruction: systemInstruction,
      ...(geminiTools ? { tools: geminiTools } : {}),
      store: false,
    });

    const steps = (interaction.steps ?? []) as StepLike[];
    const functionCalls = steps.filter((s) => s.type === 'function_call' && s.name);

    if (functionCalls.length === 0) {
      finalText = interaction.output_text?.trim() || '';
      break;
    }

    const resultSteps: Array<{
      type: 'function_result';
      call_id: string;
      name: string;
      result: string;
    }> = [];

    for (const call of functionCalls) {
      const toolName = call.name!;
      const callId = call.id || crypto.randomUUID();
      const args = (call.arguments ?? {}) as Record<string, unknown>;
      const meta = mcpManager.getToolByName(toolName);

      if (meta?.isSensitive && appStore.requireConfirmForSensitive) {
        const confirmation: PendingConfirmation = {
          id: crypto.randomUUID(),
          toolName,
          category: meta.category,
          reason: meta.sensitiveReason || 'This action requires confirmation before execution.',
          args,
          createdAt: new Date().toISOString(),
          conversationId: conv.id,
        };
        appStore.pendingConfirmations.set(confirmation.id, confirmation);
        pendingConfirmations.push(confirmation);

        appStore.addLog({
          toolName,
          category: meta.category,
          source: 'assistant',
          args,
          status: 'awaiting_confirmation',
          durationMs: 0,
        });

        recordedCalls.push({
          id: callId,
          name: toolName,
          args,
          status: 'awaiting_confirmation',
        });

        resultSteps.push({
          type: 'function_result',
          call_id: callId,
          name: toolName,
          result: JSON.stringify({
            status: 'awaiting_user_confirmation',
            message:
              'This sensitive action has been queued for the user to review and confirm in the UI. Do NOT say it has been sent or saved yet; briefly summarize the details for the user to approve.',
          }),
        });
        continue;
      }

      const exec = await mcpManager.callTool(toolName, args, 'assistant');
      if (exec.ok) {
        const foundSources = extractSourcesFromResult(exec.result, toolName);
        for (const s of foundSources) {
          if (!sources.some((x) => x.url === s.url)) sources.push(s);
        }
        recordedCalls.push({
          id: callId,
          name: toolName,
          args,
          status: 'completed',
          result: exec.result,
          durationMs: exec.durationMs,
        });
        resultSteps.push({
          type: 'function_result',
          call_id: callId,
          name: toolName,
          result: extractTextFromToolResult(exec.result).slice(0, 12000),
        });
      } else {
        recordedCalls.push({
          id: callId,
          name: toolName,
          args,
          status: 'error',
          error: exec.error,
          durationMs: exec.durationMs,
        });
        resultSteps.push({
          type: 'function_result',
          call_id: callId,
          name: toolName,
          result: JSON.stringify({ error: exec.error }),
        });
      }
    }

    const priorInputArray = Array.isArray(stepInput) ? stepInput : [];
    stepInput = [...priorInputArray, ...steps, ...resultSteps];

    if (round === MAX_TOOL_ROUNDS - 1) {
      finalText = interaction.output_text?.trim() || 'Completed tool executions. Please review the results above.';
    }
  }

  // Silence unused helper check while keeping clean typing
  void buildConversationInput;

  const assistantMessage: ChatMessage = {
    id: crypto.randomUUID(),
    role: 'assistant',
    content:
      finalText ||
      (pendingConfirmations.length > 0
        ? 'I have prepared the requested action below. Please review the details and confirm before I execute it.'
        : 'I received an empty response from the AI model. Please try rephrasing your question.'),
    createdAt: new Date().toISOString(),
    toolCalls: recordedCalls.length > 0 ? recordedCalls : undefined,
    sources: sources.length > 0 ? sources : undefined,
    pendingConfirmations: pendingConfirmations.length > 0 ? pendingConfirmations : undefined,
  };

  conv.messages.push(assistantMessage);
  conv.updatedAt = assistantMessage.createdAt;

  return {
    conversationId: conv.id,
    assistantMessage,
  };
}
