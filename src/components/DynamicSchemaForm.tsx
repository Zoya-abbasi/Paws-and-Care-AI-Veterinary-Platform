import { useEffect, useState } from 'react';
import { Loader2, Play, ShieldAlert } from 'lucide-react';
import type { DiscoveredMcpTool, JsonSchemaProperty } from '../../shared/types';
import { buildDefaultArgsFromSchema } from '../lib/toolUtils';

interface DynamicSchemaFormProps {
  tool: DiscoveredMcpTool;
  onExecute: (args: Record<string, unknown>) => Promise<void>;
  executing: boolean;
  submitLabel?: string;
}

function getPrimaryType(prop: JsonSchemaProperty): string {
  if (Array.isArray(prop.type)) {
    return prop.type.find((t) => t !== 'null') || 'string';
  }
  return prop.type || 'string';
}

export function DynamicSchemaForm({
  tool,
  onExecute,
  executing,
  submitLabel = 'Execute Tool',
}: DynamicSchemaFormProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => buildDefaultArgsFromSchema(tool));
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [rawJson, setRawJson] = useState('{}');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const defaults = buildDefaultArgsFromSchema(tool);
    setValues(defaults);
    setRawJson(JSON.stringify(defaults, null, 2));
    setValidationError(null);
    setRawJsonMode(false);
  }, [tool.name]);

  const props = tool.inputSchema?.properties ?? {};
  const entries = Object.entries(props);
  const requiredSet = new Set(tool.inputSchema?.required ?? []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (rawJsonMode) {
      try {
        const parsed = JSON.parse(rawJson || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setValidationError('Arguments must be a JSON object.');
          return;
        }
        await onExecute(parsed as Record<string, unknown>);
      } catch {
        setValidationError('Invalid JSON syntax in arguments.');
      }
      return;
    }

    const args: Record<string, unknown> = {};
    for (const [key, prop] of entries) {
      const val = values[key];
      const type = getPrimaryType(prop);

      if (type === 'boolean') {
        args[key] = Boolean(val);
        continue;
      }

      if (val === '' || val === undefined || val === null) {
        if (requiredSet.has(key)) {
          setValidationError(`"${key}" is required.`);
          return;
        }
        continue;
      }

      if (type === 'number' || type === 'integer') {
        const num = Number(val);
        if (Number.isNaN(num)) {
          setValidationError(`"${key}" must be a valid number.`);
          return;
        }
        args[key] = type === 'integer' ? Math.trunc(num) : num;
      } else if (type === 'array' || type === 'object') {
        if (typeof val === 'string') {
          try {
            args[key] = JSON.parse(val);
          } catch {
            if (type === 'array') {
              args[key] = val.split(',').map((s) => s.trim()).filter(Boolean);
            } else {
              setValidationError(`"${key}" must be valid JSON.`);
              return;
            }
          }
        } else {
          args[key] = val;
        }
      } else {
        args[key] = String(val);
      }
    }

    await onExecute(args);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-charcoal-500">
          {entries.length === 0
            ? 'This tool accepts no structured input parameters.'
            : `${entries.length} parameter${entries.length === 1 ? '' : 's'} discovered from schema`}
        </p>
        <button
          type="button"
          onClick={() => {
            if (!rawJsonMode) {
              setRawJson(JSON.stringify(values, null, 2));
            }
            setRawJsonMode((v) => !v);
            setValidationError(null);
          }}
          className="text-xs font-medium text-sage-600 hover:text-forest-900 transition-colors whitespace-nowrap"
        >
          {rawJsonMode ? 'Use form fields' : 'Edit raw JSON'}
        </button>
      </div>

      {rawJsonMode ? (
        <textarea
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          rows={7}
          className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-xs font-mono text-charcoal-900 focus:bg-white focus:border-forest-700 transition-colors"
        />
      ) : entries.length > 0 ? (
        <div className="grid grid-cols-1 gap-4">
          {entries.map(([key, prop]) => {
            const type = getPrimaryType(prop);
            const isRequired = requiredSet.has(key);
            const val = values[key];
            const isLong = /(body|message|content|html|text|notes|description|summary|query|prompt)/i.test(key);

            return (
              <div key={key}>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label htmlFor={`field-${tool.name}-${key}`} className="text-sm font-medium text-charcoal-900">
                    {key}
                    {isRequired && <span className="text-red-600 ml-1">*</span>}
                  </label>
                  <span className="text-[11px] font-mono text-charcoal-400">{type}</span>
                </div>
                {prop.description && (
                  <p className="text-xs text-charcoal-500 mb-1.5 leading-relaxed">{prop.description}</p>
                )}

                {Array.isArray(prop.enum) && prop.enum.length > 0 ? (
                  <select
                    id={`field-${tool.name}-${key}`}
                    value={String(val ?? '')}
                    onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700 transition-colors"
                  >
                    <option value="">Select value…</option>
                    {prop.enum.map((opt) => (
                      <option key={String(opt)} value={String(opt)}>
                        {String(opt)}
                      </option>
                    ))}
                  </select>
                ) : type === 'boolean' ? (
                  <label className="inline-flex items-center gap-2.5 text-sm text-charcoal-700 cursor-pointer">
                    <input
                      id={`field-${tool.name}-${key}`}
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.checked }))}
                      className="w-4 h-4 rounded accent-forest-900"
                    />
                    <span>{val ? 'True' : 'False'}</span>
                  </label>
                ) : type === 'array' || type === 'object' ? (
                  <textarea
                    id={`field-${tool.name}-${key}`}
                    rows={3}
                    value={typeof val === 'string' ? val : JSON.stringify(val ?? '', null, 2)}
                    onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder={type === 'array' ? 'JSON array or comma-separated values' : '{"key": "value"}'}
                    className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-xs font-mono text-charcoal-900 focus:bg-white focus:border-forest-700 transition-colors"
                  />
                ) : isLong ? (
                  <textarea
                    id={`field-${tool.name}-${key}`}
                    rows={3}
                    value={String(val ?? '')}
                    onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder={`Enter ${key}`}
                    className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700 transition-colors"
                  />
                ) : (
                  <input
                    id={`field-${tool.name}-${key}`}
                    type={type === 'number' || type === 'integer' ? 'number' : 'text'}
                    step={type === 'integer' ? '1' : 'any'}
                    value={String(val ?? '')}
                    onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder={`Enter ${key}`}
                    className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700 transition-colors"
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      {tool.isSensitive && (
        <div className="flex items-start gap-2 rounded-xl bg-gold-100/70 border border-gold-400/40 px-3.5 py-2.5 text-xs text-charcoal-900">
          <ShieldAlert className="w-4 h-4 text-gold-600 shrink-0 mt-0.5" />
          <span>{tool.sensitiveReason || 'Confirmation will be requested before this action executes.'}</span>
        </div>
      )}

      {validationError && (
        <p className="text-xs font-medium text-red-700">{validationError}</p>
      )}

      <div className="pt-1">
        <button
          type="submit"
          disabled={executing}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-ivory-50 bg-forest-900 hover:bg-forest-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
        >
          {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {executing ? 'Executing…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
