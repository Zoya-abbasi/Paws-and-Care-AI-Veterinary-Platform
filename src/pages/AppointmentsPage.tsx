import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type { DiscoveredMcpTool, McpStatusResponse } from '../../shared/types';
import { api } from '../lib/api';
import { extractArrayRecords, findToolsByCategory, tryParseJson } from '../lib/toolUtils';
import { DynamicSchemaForm } from '../components/DynamicSchemaForm';
import { ConfirmModal } from '../components/ConfirmModal';

interface CalendarEventRecord {
  id: string;
  title: string;
  startIso: string;
  endIso?: string;
  description?: string;
  attendees?: string;
  raw: Record<string, unknown>;
}

interface AppointmentsPageProps {
  mcpStatus: McpStatusResponse;
  onOpenConnect: () => void;
  onActivityChanged: () => void;
}

function normalizeEvents(raw: unknown): CalendarEventRecord[] {
  const parsed = tryParseJson(raw);
  const recs = extractArrayRecords(parsed);
  return recs.map((r, idx) => {
    const startVal = r.start;
    const endVal = r.end;
    const startIso =
      typeof startVal === 'string'
        ? startVal
        : startVal && typeof startVal === 'object'
          ? String((startVal as Record<string, unknown>).dateTime || (startVal as Record<string, unknown>).date || '')
          : String(r.date || r.startTime || r.when || '');
    const endIso =
      typeof endVal === 'string'
        ? endVal
        : endVal && typeof endVal === 'object'
          ? String((endVal as Record<string, unknown>).dateTime || (endVal as Record<string, unknown>).date || '')
          : undefined;
    const attendeesRaw = r.attendees;
    const attendees = Array.isArray(attendeesRaw)
      ? attendeesRaw
          .map((a) => (typeof a === 'string' ? a : (a as Record<string, unknown>)?.email || ''))
          .filter(Boolean)
          .join(', ')
      : typeof attendeesRaw === 'string'
        ? attendeesRaw
        : undefined;
    return {
      id: String(r.id || `evt-${idx}`),
      title: String(r.summary || r.title || r.name || 'Appointment'),
      startIso,
      endIso,
      description: typeof r.description === 'string' ? r.description : undefined,
      attendees,
      raw: r,
    };
  });
}

export function AppointmentsPage({ mcpStatus, onOpenConnect, onActivityChanged }: AppointmentsPageProps) {
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventRecord | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ tool: DiscoveredMcpTool; args: Record<string, unknown> } | null>(null);

  const calendarTools = useMemo(() => findToolsByCategory(mcpStatus.tools, 'calendar'), [mcpStatus.tools]);
  const readTool = calendarTools.find((t) => /(list|get|read|fetch|search|find)/i.test(t.name)) ?? calendarTools[0] ?? null;
  const createTool = calendarTools.find((t) => /(create|add|book|schedule|insert|new)/i.test(t.name)) ?? calendarTools[0] ?? null;

  const isConnected = mcpStatus.status === 'connected' && calendarTools.length > 0;

  const handleSync = async () => {
    if (!readTool) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.executeTool({
        toolName: readTool.name,
        args: {},
        source: 'workspace',
      });
      setEvents(normalizeEvents(res.result));
      setHasLoaded(true);
      onActivityChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch calendar events.');
      onActivityChanged();
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (tool: DiscoveredMcpTool, args: Record<string, unknown>, confirmed = false) => {
    if (tool.isSensitive && !confirmed) {
      setPendingConfirm({ tool, args });
      return;
    }
    setCreating(true);
    setPendingConfirm(null);
    setError(null);
    try {
      await api.executeTool({
        toolName: tool.name,
        args,
        source: 'workspace',
        confirmed,
      });
      setShowCreate(false);
      onActivityChanged();
      if (readTool) await handleSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create appointment.');
    } finally {
      setCreating(false);
    }
  };

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (viewMode === 'month') next.setMonth(next.getMonth() + dir);
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
  };

  const eventsByDayKey = useMemo(() => {
    const map = new Map<string, CalendarEventRecord[]>();
    for (const ev of events) {
      if (!ev.startIso) continue;
      const d = new Date(ev.startIso);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);

  const weekDays = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - cursor.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const upcomingEvents = useMemo(() => {
    const now = Date.now();
    return events
      .filter((ev) => {
        const t = Date.parse(ev.startIso);
        return !Number.isNaN(t) && t >= now;
      })
      .sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));
  }, [events]);

  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Google Calendar via MCP</p>
          <h1 className="font-display text-3xl font-medium text-forest-900">Appointments</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isConnected ? (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-ivory-300 bg-white hover:bg-ivory-50 text-xs font-medium text-forest-900 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Sync Calendar
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Appointment
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium transition-colors"
            >
              <Plug className="w-3.5 h-3.5 text-gold-400" />
              Connect Google Calendar MCP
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

      {!isConnected && (
        <div className="rounded-2xl bg-white border border-ivory-300 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-medium text-forest-900">Calendar awaits MCP connection</h2>
            <p className="text-sm text-charcoal-500 mt-1">
              Connect your MCP Server URL to load live appointments from Google Calendar and create visits directly.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenConnect}
            className="px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-ivory-200 text-xs font-medium text-forest-900 whitespace-nowrap shrink-0"
          >
            Connect Server
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 rounded-2xl bg-white border border-ivory-300 overflow-hidden">
          {/* Calendar Toolbar */}
          <div className="px-5 py-4 border-b border-ivory-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                className="p-2 rounded-lg hover:bg-ivory-200 text-charcoal-700"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="font-display text-xl font-medium text-forest-900 min-w-[160px] text-center">
                {viewMode === 'day'
                  ? cursor.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
                  : cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </h2>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                className="p-2 rounded-lg hover:bg-ivory-200 text-charcoal-700"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCursor(new Date())}
                className="ml-1 px-3 py-1.5 rounded-lg text-xs font-medium text-sage-600 hover:bg-ivory-100"
              >
                Today
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ivory-200">
              {(['month', 'week', 'day'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                    viewMode === m ? 'bg-white text-forest-900 shadow-xs' : 'text-charcoal-500 hover:text-forest-900'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'month' && (
            <div>
              <div className="grid grid-cols-7 border-b border-ivory-200 bg-ivory-50">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="px-3 py-2 text-[11px] font-medium text-charcoal-500 text-center">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthCells.map((cell, i) => {
                  const key = cell ? `${cell.getFullYear()}-${cell.getMonth()}-${cell.getDate()}` : `empty-${i}`;
                  const dayEvents = cell ? eventsByDayKey.get(key) ?? [] : [];
                  const isToday = cell ? isSameDay(cell, today) : false;
                  return (
                    <div
                      key={key}
                      className={`min-h-[96px] p-2 border-b border-r border-ivory-200/80 ${
                        cell ? 'bg-white' : 'bg-ivory-50/70'
                      }`}
                    >
                      {cell && (
                        <>
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs tabular-nums ${
                              isToday ? 'bg-forest-900 text-ivory-50 font-medium' : 'text-charcoal-700'
                            }`}
                          >
                            {cell.getDate()}
                          </div>
                          <div className="mt-1 space-y-1">
                            {dayEvents.slice(0, 2).map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setSelectedEvent(ev)}
                                className="w-full text-left px-2 py-1 rounded-md bg-sage-50 hover:bg-sage-100 text-[11px] text-forest-900 truncate block"
                              >
                                {ev.title}
                              </button>
                            ))}
                            {dayEvents.length > 2 && (
                              <p className="text-[10px] text-charcoal-500 px-1">+{dayEvents.length - 2} more</p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-ivory-200 min-h-[360px]">
              {weekDays.map((d) => {
                const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
                const dayEvents = eventsByDayKey.get(key) ?? [];
                return (
                  <div key={key} className="p-3 space-y-2">
                    <div className="text-center pb-2 border-b border-ivory-200">
                      <p className="text-[11px] text-charcoal-500">
                        {d.toLocaleDateString(undefined, { weekday: 'short' })}
                      </p>
                      <p
                        className={`mt-1 inline-flex w-7 h-7 items-center justify-center rounded-full text-sm tabular-nums ${
                          isSameDay(d, today) ? 'bg-forest-900 text-ivory-50 font-medium' : 'text-forest-900'
                        }`}
                      >
                        {d.getDate()}
                      </p>
                    </div>
                    {dayEvents.length === 0 ? (
                      <p className="text-[11px] text-charcoal-400 text-center pt-4">No visits</p>
                    ) : (
                      dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="w-full text-left p-2 rounded-lg bg-sage-50 hover:bg-sage-100 text-xs text-forest-900"
                        >
                          <p className="font-medium truncate">{ev.title}</p>
                        </button>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="p-6 min-h-[320px]">
              {(() => {
                const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
                const dayEvents = eventsByDayKey.get(key) ?? [];
                if (dayEvents.length === 0) {
                  return (
                    <div className="py-14 text-center">
                      <CalendarDays className="w-7 h-7 text-sage-500 mx-auto mb-2" />
                      <p className="font-display text-lg text-forest-900">No appointments scheduled</p>
                      <p className="text-xs text-charcoal-500 mt-1">
                        {hasLoaded ? 'Nothing found on Google Calendar for this day.' : 'Sync your Google Calendar MCP tool to view events.'}
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="space-y-3">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="w-full text-left rounded-xl border border-ivory-200 bg-ivory-50 hover:bg-sage-50 p-4 transition-colors"
                      >
                        <p className="font-medium text-forest-900">{ev.title}</p>
                        <p className="text-xs font-mono text-charcoal-500 mt-1">{ev.startIso}</p>
                        {ev.description && (
                          <p className="text-xs text-charcoal-600 mt-1.5 line-clamp-2">{ev.description}</p>
                        )}
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Upcoming sidebar */}
        <aside className="xl:col-span-3 rounded-2xl bg-white border border-ivory-300 p-5 space-y-4">
          <h3 className="font-display text-xl font-medium text-forest-900">Upcoming</h3>
          {loading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-forest-700" />
            </div>
          ) : upcomingEvents.length === 0 ? (
            <p className="text-xs text-charcoal-500 leading-relaxed">
              {hasLoaded
                ? 'No upcoming appointments were returned by Google Calendar.'
                : 'Connect and sync Google Calendar to list upcoming visits.'}
            </p>
          ) : (
            <div className="divide-y divide-ivory-200">
              {upcomingEvents.slice(0, 8).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className="w-full text-left py-3 hover:text-forest-900 transition-colors"
                >
                  <p className="text-sm font-medium text-forest-900 truncate">{ev.title}</p>
                  <p className="text-xs font-mono text-charcoal-500 mt-0.5 truncate">
                    {new Date(ev.startIso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/45 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-ivory-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-sage-600 font-medium">Appointment Details</p>
                <h3 className="font-display text-2xl font-medium text-forest-900 mt-0.5">
                  {selectedEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-lg hover:bg-ivory-200 text-charcoal-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-charcoal-700">
              <p><span className="font-medium text-forest-900">Start:</span> <span className="font-mono text-xs">{selectedEvent.startIso || '—'}</span></p>
              {selectedEvent.endIso && (
                <p><span className="font-medium text-forest-900">End:</span> <span className="font-mono text-xs">{selectedEvent.endIso}</span></p>
              )}
              {selectedEvent.attendees && (
                <p><span className="font-medium text-forest-900">Attendees:</span> {selectedEvent.attendees}</p>
              )}
              {selectedEvent.description && (
                <p className="pt-2 border-t border-ivory-200 text-charcoal-600 leading-relaxed whitespace-pre-wrap">
                  {selectedEvent.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Appointment Modal using live discovered schema */}
      {showCreate && createTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/45 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-ivory-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-sage-600">{createTool.name}</p>
                <h3 className="font-display text-2xl font-medium text-forest-900">Create Appointment</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg hover:bg-ivory-200 text-charcoal-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <DynamicSchemaForm
              tool={createTool}
              executing={creating}
              submitLabel="Review & Create"
              onExecute={(args) => handleCreate(createTool, args)}
            />
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title="Confirm Calendar Event"
        description="This will create or modify a real appointment in Google Calendar."
        toolName={pendingConfirm?.tool.name}
        payloadPreview={pendingConfirm?.args}
        busy={creating}
        onConfirm={() => {
          if (pendingConfirm) handleCreate(pendingConfirm.tool, pendingConfirm.args, true);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
