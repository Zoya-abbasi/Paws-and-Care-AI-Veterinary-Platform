import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Mail,
  MessageSquareText,
  PawPrint,
  Settings,
  Stethoscope,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { McpStatusResponse, NavPage } from '../../shared/types';

export const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'Workspace' | 'Operations' | 'Clinic';
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace' },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquareText, group: 'Workspace' },
  { id: 'mcp-tools', label: 'MCP Tools', icon: Wrench, group: 'Workspace' },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays, group: 'Operations' },
  { id: 'customers', label: 'Customers', icon: Users, group: 'Operations' },
  { id: 'email-center', label: 'Email Center', icon: Mail, group: 'Operations' },
  { id: 'services', label: 'Clinic Services', icon: Stethoscope, group: 'Clinic' },
  { id: 'clinic-info', label: 'Clinic Information', icon: Building2, group: 'Clinic' },
  { id: 'activity-logs', label: 'Activity Logs', icon: Activity, group: 'Clinic' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Clinic' },
];

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  mcpStatus: McpStatusResponse;
  onOpenConnect: () => void;
}

export function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  mcpStatus,
  onOpenConnect,
}: SidebarProps) {
  const groups: Array<'Workspace' | 'Operations' | 'Clinic'> = ['Workspace', 'Operations', 'Clinic'];

  const renderContent = (isMobile: boolean) => {
    const isNarrow = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-forest-900 text-ivory-100 select-none">
        {/* Brand */}
        <div
          className={`flex items-center ${isNarrow ? 'justify-center px-3' : 'justify-between px-5'} h-16 border-b border-ivory-100/10 shrink-0`}
        >
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              if (isMobile) onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left group min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-forest-800 border border-gold-400/35 flex items-center justify-center shrink-0">
              <PawPrint className="w-4 h-4 text-gold-400" />
            </div>
            {!isNarrow && (
              <span className="font-display text-lg font-medium tracking-tight text-ivory-50 whitespace-nowrap truncate">
                Paws &amp; Care
              </span>
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-ivory-100/70 hover:text-white hover:bg-forest-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !isNarrow && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                className="p-1.5 rounded-lg text-ivory-100/55 hover:text-ivory-50 hover:bg-forest-800 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
          {groups.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group);
            return (
              <div key={group}>
                {!isNarrow && (
                  <p className="px-3 mb-2 text-[11px] font-medium text-sage-300/75 tracking-wide">
                    {group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.id);
                          if (isMobile) onCloseMobile();
                        }}
                        title={isNarrow ? item.label : undefined}
                        className={`relative w-full flex items-center ${isNarrow ? 'justify-center px-2' : 'px-3'} py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap ${
                          active
                            ? 'text-ivory-50 font-medium'
                            : 'text-ivory-100/70 hover:text-ivory-50 hover:bg-forest-800/60'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={isMobile ? 'sidebar-active-mobile' : 'sidebar-active-desktop'}
                            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                            className="absolute inset-0 rounded-xl bg-forest-800 border border-ivory-100/10"
                          />
                        )}
                        <Icon
                          className={`relative z-10 w-[18px] h-[18px] shrink-0 ${
                            active ? 'text-gold-400' : 'text-sage-300/85'
                          }`}
                        />
                        {!isNarrow && (
                          <span className="relative z-10 ml-3 truncate">{item.label}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom MCP connection anchor */}
        <div className="p-3 border-t border-ivory-100/10 shrink-0">
          {isNarrow ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onOpenConnect}
                title={
                  mcpStatus.status === 'connected'
                    ? `MCP connected (${mcpStatus.toolCount} tools)`
                    : 'Connect MCP Server'
                }
                className="w-10 h-10 rounded-xl bg-forest-800 hover:bg-forest-700 flex items-center justify-center transition-colors"
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    mcpStatus.status === 'connected'
                      ? 'bg-emerald-400'
                      : mcpStatus.status === 'error'
                        ? 'bg-red-400'
                        : 'bg-gold-400/75'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                className="p-1.5 rounded-lg text-ivory-100/55 hover:text-ivory-50 hover:bg-forest-800 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="w-full text-left rounded-xl bg-forest-800/80 hover:bg-forest-800 border border-ivory-100/10 px-3.5 py-3 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ivory-50">
                  {mcpStatus.status === 'connected'
                    ? 'MCP Server Connected'
                    : mcpStatus.status === 'error'
                      ? 'MCP Connection Error'
                      : 'MCP Server'}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    mcpStatus.status === 'connected'
                      ? 'bg-emerald-400'
                      : mcpStatus.status === 'error'
                        ? 'bg-red-400'
                        : 'bg-gold-400/70'
                  }`}
                />
              </div>
              <p className="text-[11px] text-sage-300/85 mt-1 truncate">
                {mcpStatus.status === 'connected'
                  ? `${mcpStatus.toolCount} discovered tool${mcpStatus.toolCount === 1 ? '' : 's'} · ${mcpStatus.activeTransport === 'sse' ? 'SSE' : 'HTTP'}`
                  : 'Add URL to discover tools'}
              </p>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out border-r border-forest-950/15 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile slide-over sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-forest-950/50 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-[264px] max-w-[82vw] h-full shadow-2xl"
            >
              {renderContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
