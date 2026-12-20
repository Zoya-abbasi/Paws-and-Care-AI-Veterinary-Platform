import { motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarDays,
  FileText,
  Mail,
  MessageSquareText,
  Plug,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardMetrics, McpStatusResponse, NavPage, ToolExecutionLog } from '../../shared/types';
import { ASSETS } from '../lib/assets';
import { categoryLabel, formatRelativeTime } from '../lib/toolUtils';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { SafeImage } from '../components/SafeImage';

interface DashboardPageProps {
  metrics: DashboardMetrics | null;
  mcpStatus: McpStatusResponse;
  recentLogs: ToolExecutionLog[];
  clinicKnowledgeReady: boolean;
  onNavigate: (page: NavPage) => void;
  onOpenConnect: () => void;
}

const CHART_COLORS = ['#163327', '#295743', '#4F6F5C', '#6F8E7A', '#B89452', '#8FA496', '#C8A86B'];

export function DashboardPage({
  metrics,
  mcpStatus,
  recentLogs,
  clinicKnowledgeReady,
  onNavigate,
  onOpenConnect,
}: DashboardPageProps) {
  const isConnected = mcpStatus.status === 'connected';
  const totalLogs = metrics?.recentExecutionsCount ?? 0;
  const distribution = (metrics?.toolCategoryDistribution ?? []).filter((d) => d.tools > 0 || d.count > 0);

  const kpis: Array<{
    label: string;
    value: number | null;
    hint: string;
    icon: typeof Users;
    action?: () => void;
  }> = [
    {
      label: 'Total Customers',
      value: metrics?.totalCustomers ?? null,
      hint: isConnected ? 'Sync via Google Sheets' : 'Connect MCP server',
      icon: Users,
      action: () => onNavigate('customers'),
    },
    {
      label: 'Total Appointments',
      value: metrics?.totalAppointments ?? null,
      hint: isConnected ? 'Sync via Google Calendar' : 'Connect MCP server',
      icon: CalendarDays,
      action: () => onNavigate('appointments'),
    },
    {
      label: 'Upcoming Visits',
      value: metrics?.upcomingAppointments ?? null,
      hint: isConnected ? 'From calendar events' : 'Connect MCP server',
      icon: CalendarDays,
      action: () => onNavigate('appointments'),
    },
    {
      label: 'Emails Sent',
      value: metrics?.emailsSent ?? 0,
      hint: 'Verified tool dispatches',
      icon: Mail,
      action: () => onNavigate('email-center'),
    },
    {
      label: 'MCP Tools Available',
      value: metrics?.mcpToolsAvailable ?? 0,
      hint: isConnected ? `${mcpStatus.activeTransport === 'sse' ? 'SSE' : 'Streamable HTTP'}` : 'Awaiting server URL',
      icon: Wrench,
      action: () => onNavigate('mcp-tools'),
    },
    {
      label: 'Recent Tool Runs',
      value: totalLogs,
      hint: totalLogs === 0 ? 'No executions yet' : 'Recorded this session',
      icon: MessageSquareText,
      action: () => onNavigate('activity-logs'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Editorial Hero Anchor */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-2xl overflow-hidden bg-forest-900 min-h-[300px] lg:min-h-[340px] flex items-stretch"
      >
        <div className="absolute inset-0">
          <SafeImage
            src={ASSETS.heroLobby}
            alt="Paws & Care sunlit veterinary reception lounge with golden retriever"
            className="w-full h-full object-cover object-[72%_58%]"
            fallbackTitle="Paws & Care"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-forest-950/95 via-forest-900/80 to-forest-900/15" />
        </div>

        <div className="relative z-10 flex flex-col justify-between p-7 sm:p-10 lg:p-12 max-w-2xl">
          <div>
            <p className="text-xs font-medium text-gold-400 tracking-wide mb-3">
              Veterinary Clinic &amp; Pet Store Platform
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-medium text-ivory-50 leading-[1.12] tracking-tight">
              Calm, intelligent care for every companion that walks through your door.
            </h1>
            <p className="text-sm sm:text-base text-ivory-100/80 mt-4 leading-relaxed max-w-xl">
              Manage appointments, customer records, clinic correspondence, and pet care inquiries from one serene workspace powered by your MCP tools and live AI assistant.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-7">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ivory-50 text-forest-900 hover:bg-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-forest-700" />
              Open AI Assistant
            </button>
            <button
              type="button"
              onClick={isConnected ? () => onNavigate('mcp-tools') : onOpenConnect}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest-800/85 hover:bg-forest-800 border border-ivory-100/20 text-ivory-50 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plug className="w-4 h-4 text-gold-400" />
              {isConnected ? `Manage ${mcpStatus.toolCount} MCP Tools` : 'Connect MCP Server'}
            </button>
          </div>
        </div>
      </motion.section>

      {/* Setup readiness strip (only shown if MCP disconnected or Clinic Document missing) */}
      {(!isConnected || !clinicKnowledgeReady) && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.06 }}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {!isConnected && (
            <div className="rounded-2xl bg-white border border-ivory-300 p-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-gold-600 mb-1">Step 01 · MCP Integration</p>
                <h2 className="font-display text-lg font-medium text-forest-900">
                  Ready for your MCP Server URL
                </h2>
                <p className="text-sm text-charcoal-500 mt-1.5 leading-relaxed">
                  Provide your server URL to discover Email, Google Calendar, Google Sheets, Tavily Search, Wikipedia, Calculator, and any extra tools automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenConnect}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-forest-900 text-ivory-50 hover:bg-forest-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Connect
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!clinicKnowledgeReady && (
            <div className="rounded-2xl bg-white border border-ivory-300 p-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-sage-600 mb-1">Step 02 · Clinic Knowledge</p>
                <h2 className="font-display text-lg font-medium text-forest-900">
                  Add your Paws &amp; Care document
                </h2>
                <p className="text-sm text-charcoal-500 mt-1.5 leading-relaxed">
                  Upload or paste your authoritative business details, pricing, doctors, and clinic hours so the assistant answers strictly from your real clinic information.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('clinic-info')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-ivory-200 text-forest-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                Add Info
              </button>
            </div>
          )}
        </motion.section>
      )}

      {/* KPI Metrics Grid */}
      <section aria-label="Clinic metrics">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-2xl font-medium text-forest-900">Overview</h2>
          <span className="text-xs text-charcoal-500">
            {isConnected ? 'Live session & MCP state' : 'Real figures populate once MCP connects'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {kpis.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.button
                key={item.label}
                type="button"
                onClick={item.action}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: idx * 0.04 }}
                className="text-left rounded-2xl bg-white border border-ivory-300 hover:border-sage-300 p-5 transition-colors group"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-charcoal-500">{item.label}</span>
                  <Icon className="w-4 h-4 text-sage-500 group-hover:text-forest-800 transition-colors" />
                </div>
                <div className="mt-3 font-display text-3xl font-medium text-forest-900 tabular-nums">
                  {item.value === null ? (
                    <span className="text-charcoal-400 text-2xl">—</span>
                  ) : (
                    <AnimatedNumber value={item.value} />
                  )}
                </div>
                <p className="mt-1.5 text-xs text-charcoal-500">{item.hint}</p>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Analytics & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-ivory-300 p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-xl font-medium text-forest-900">
                Tool Distribution &amp; Activity
              </h3>
              <p className="text-xs text-charcoal-500 mt-1">
                Discovered MCP capabilities and executed calls by integration category
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mcp-tools')}
              className="text-xs font-medium text-sage-600 hover:text-forest-900 whitespace-nowrap"
            >
              Inspect tools
            </button>
          </div>

          {distribution.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center rounded-xl bg-ivory-50 border border-dashed border-ivory-300 px-6 py-10">
              <Wrench className="w-7 h-7 text-sage-500 mb-3" />
              <p className="font-display text-lg text-forest-900">No tool activity yet</p>
              <p className="text-sm text-charcoal-500 mt-1 max-w-sm leading-relaxed">
                Connect your MCP Server URL to discover available tools and view live execution analytics here.
              </p>
              <button
                type="button"
                onClick={onOpenConnect}
                className="mt-4 px-4 py-2 text-xs font-medium rounded-xl bg-forest-900 text-ivory-50 hover:bg-forest-800 transition-colors"
              >
                Connect MCP Server
              </button>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distribution} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: '#5E6761', fontSize: 12 }}
                    axisLine={{ stroke: '#E6E0D4' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#5E6761', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E6E0D4',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="tools" name="Discovered Tools" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {distribution.map((entry, idx) => (
                      <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                  <Bar dataKey="count" name="Executions" fill="#B89452" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-ivory-300 p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-xl font-medium text-forest-900">Recent Executions</h3>
              <p className="text-xs text-charcoal-500 mt-1">Verified backend MCP calls</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activity-logs')}
              className="text-xs font-medium text-sage-600 hover:text-forest-900 whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {recentLogs.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center rounded-xl bg-ivory-50 border border-dashed border-ivory-300 px-6 py-10">
              <p className="font-display text-lg text-forest-900">Quiet clinic log</p>
              <p className="text-sm text-charcoal-500 mt-1 max-w-xs leading-relaxed">
                Every verified tool run from the AI Assistant or MCP Workspaces will be recorded here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-ivory-200 flex-1 overflow-y-auto max-h-[260px]">
              {recentLogs.map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-charcoal-900 truncate">{log.toolName}</p>
                    <p className="text-xs text-charcoal-500 mt-0.5">
                      {categoryLabel(log.category)} · {log.source} · {formatRelativeTime(log.timestamp)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-medium ${
                        log.status === 'success'
                          ? 'text-emerald-700'
                          : log.status === 'error'
                            ? 'text-red-700'
                            : 'text-gold-600'
                      }`}
                    >
                      {log.status === 'awaiting_confirmation' ? 'Pending' : log.status}
                    </span>
                    {log.durationMs > 0 && (
                      <p className="text-[11px] font-mono text-charcoal-400 tabular-nums mt-0.5">
                        {log.durationMs}ms
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Care Verticals Editorial Strip */}
      <section>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-2xl font-medium text-forest-900">Care Departments</h2>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="text-xs font-medium text-sage-600 hover:text-forest-900 inline-flex items-center gap-1"
          >
            Explore all services
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: 'Veterinary Care',
              subtitle: 'Consultations · Vaccinations · Diagnostics',
              image: ASSETS.vetCare,
            },
            {
              title: 'Grooming Spa',
              subtitle: 'Bathing · Coat care · Hygiene',
              image: ASSETS.groomingSpa,
            },
            {
              title: 'Boarding & Daycare',
              subtitle: 'Calm suites · Supervised stays',
              image: ASSETS.boardingLounge,
            },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate('services')}
              className="group text-left rounded-2xl overflow-hidden bg-white border border-ivory-300 hover:border-sage-300 transition-colors flex flex-col"
            >
              <div className="aspect-[4/3] overflow-hidden bg-ivory-200">
                <SafeImage
                  src={card.image}
                  alt={card.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                  fallbackTitle={card.title}
                />
              </div>
              <div className="p-5">
                <h3 className="font-display text-xl font-medium text-forest-900">{card.title}</h3>
                <p className="text-xs text-charcoal-500 mt-1">{card.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
