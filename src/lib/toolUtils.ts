import type { DiscoveredMcpTool, ToolCategory } from '../../shared/types';

export const EXPECTED_TOOL_CATEGORIES: Array<{
  category: ToolCategory;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    category: 'email',
    label: 'Email',
    shortLabel: 'Email',
    description: 'Compose and dispatch clinic correspondence with confirmation safeguards.',
  },
  {
    category: 'calendar',
    label: 'Google Calendar',
    shortLabel: 'Calendar',
    description: 'Read schedules, inspect appointment details, and book visits.',
  },
  {
    category: 'sheets',
    label: 'Google Sheets',
    shortLabel: 'Sheets',
    description: 'Browse, filter, and append customer and pet records.',
  },
  {
    category: 'tavily',
    label: 'Tavily Search',
    shortLabel: 'Tavily',
    description: 'Search live veterinary and pet care information with source links.',
  },
  {
    category: 'wikipedia',
    label: 'Wikipedia',
    shortLabel: 'Wikipedia',
    description: 'Look up breed guides, medical summaries, and reference articles.',
  },
  {
    category: 'calculator',
    label: 'Calculator',
    shortLabel: 'Calculator',
    description: 'Run exact cost estimates and dosage or treatment calculations.',
  },
];

export function extractResultText(raw: unknown): string {
  if (raw == null) return '';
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

export function tryParseJson(raw: unknown): unknown {
  const text = extractResultText(raw);
  if (!text) return raw;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function findToolsByCategory(tools: DiscoveredMcpTool[], category: ToolCategory): DiscoveredMcpTool[] {
  return tools.filter((t) => t.category === category);
}

export function buildDefaultArgsFromSchema(tool: DiscoveredMcpTool): Record<string, unknown> {
  const props = tool.inputSchema?.properties ?? {};
  const defaults: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(props)) {
    if (prop.default !== undefined) {
      defaults[key] = prop.default;
      continue;
    }
    const type = Array.isArray(prop.type) ? prop.type.find((t) => t !== 'null') : prop.type;
    if (type === 'boolean') defaults[key] = false;
    else if (type === 'number' || type === 'integer') defaults[key] = '';
    else if (type === 'array' || type === 'object') defaults[key] = '';
    else defaults[key] = '';
  }
  return defaults;
}

export function extractArrayRecords(parsed: unknown): Array<Record<string, unknown>> {
  if (!parsed) return [];
  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    for (const key of ['rows', 'values', 'records', 'items', 'events', 'appointments', 'results', 'data', 'customers']) {
      if (Array.isArray(obj[key])) {
        list = obj[key] as unknown[];
        break;
      }
    }
  }
  if (!list || list.length === 0) return [];

  // Handle Google Sheets 2D array format (first row = headers)
  if (Array.isArray(list[0])) {
    const headers = (list[0] as unknown[]).map((h, i) => String(h ?? `Column ${i + 1}`).trim() || `Column ${i + 1}`);
    return list.slice(1).map((row) => {
      const arr = Array.isArray(row) ? row : [];
      const rec: Record<string, unknown> = {};
      headers.forEach((h, i) => {
        rec[h] = arr[i] ?? '';
      });
      return rec;
    });
  }

  return list.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)));
}

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (Number.isNaN(diff)) return iso;
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function categoryLabel(cat: ToolCategory): string {
  const found = EXPECTED_TOOL_CATEGORIES.find((c) => c.category === cat);
  return found?.label ?? 'Additional Tool';
}
