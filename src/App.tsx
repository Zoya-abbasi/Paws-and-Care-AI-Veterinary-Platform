import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type {
  ClinicKnowledgeState,
  DashboardMetrics,
  McpStatusResponse,
  NavPage,
  ToolExecutionLog,
} from '../shared/types';
import { api } from './lib/api';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { McpConnectModal } from './components/McpConnectModal';
import { DashboardPage } from './pages/DashboardPage';
import { AssistantPage } from './pages/AssistantPage';
import { McpToolsPage } from './pages/McpToolsPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { CustomersPage } from './pages/CustomersPage';
import { EmailCenterPage } from './pages/EmailCenterPage';
import { ServicesPage } from './pages/ServicesPage';
import { ClinicInfoPage } from './pages/ClinicInfoPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { SettingsPage } from './pages/SettingsPage';

const INITIAL_MCP: McpStatusResponse = {
  status: 'disconnected',
  serverUrl: null,
  transport: null,
  activeTransport: null,
  connectedAt: null,
  lastError: null,
  authRequired: false,
  hasAuthHeader: false,
  toolCount: 0,
  tools: [],
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  const [mcpStatus, setMcpStatus] = useState<McpStatusResponse>(INITIAL_MCP);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [logs, setLogs] = useState<ToolExecutionLog[]>([]);
  const [knowledge, setKnowledge] = useState<ClinicKnowledgeState | null>(null);
  const [clinicKnowledgeReady, setClinicKnowledgeReady] = useState(false);

  const refreshAll = useCallback(async () => {
    try {
      const [dash, logRes, know] = await Promise.all([
        api.getDashboard(),
        api.getLogs(),
        api.getClinicKnowledge(),
      ]);
      setMetrics(dash.metrics);
      setMcpStatus(dash.mcp);
      setClinicKnowledgeReady(dash.clinicKnowledgeReady);
      setLogs(logRes.logs);
      setKnowledge(know);
    } catch {
      // Keep UI responsive even if backend is restarting
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleMcpStatusChange = (status: McpStatusResponse) => {
    setMcpStatus(status);
    refreshAll();
  };

  const handleKnowledgeUpdated = (state: ClinicKnowledgeState) => {
    setKnowledge(state);
    const hasDoc = state.rawDocument.trim().length > 0;
    const hasSection = state.sections.some((s) => s.content.trim().length > 0);
    setClinicKnowledgeReady(hasDoc || hasSection);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return (
          <DashboardPage
            metrics={metrics}
            mcpStatus={mcpStatus}
            recentLogs={logs.slice(0, 8)}
            clinicKnowledgeReady={clinicKnowledgeReady}
            onNavigate={setActivePage}
            onOpenConnect={() => setConnectModalOpen(true)}
          />
        );
      case 'assistant':
        return (
          <AssistantPage
            mcpStatus={mcpStatus}
            onOpenConnect={() => setConnectModalOpen(true)}
            onNavigate={setActivePage}
            onActivityChanged={refreshAll}
          />
        );
      case 'mcp-tools':
        return (
          <McpToolsPage
            mcpStatus={mcpStatus}
            logs={logs}
            onStatusChange={handleMcpStatusChange}
            onOpenConnect={() => setConnectModalOpen(true)}
            onActivityChanged={refreshAll}
          />
        );
      case 'appointments':
        return (
          <AppointmentsPage
            mcpStatus={mcpStatus}
            onOpenConnect={() => setConnectModalOpen(true)}
            onActivityChanged={refreshAll}
          />
        );
      case 'customers':
        return (
          <CustomersPage
            mcpStatus={mcpStatus}
            onOpenConnect={() => setConnectModalOpen(true)}
            onActivityChanged={refreshAll}
          />
        );
      case 'email-center':
        return (
          <EmailCenterPage
            mcpStatus={mcpStatus}
            logs={logs}
            onOpenConnect={() => setConnectModalOpen(true)}
            onActivityChanged={refreshAll}
          />
        );
      case 'services':
        return <ServicesPage knowledge={knowledge} onNavigate={setActivePage} />;
      case 'clinic-info':
        return <ClinicInfoPage knowledge={knowledge} onUpdated={handleKnowledgeUpdated} />;
      case 'activity-logs':
        return <ActivityLogsPage logs={logs} onRefresh={refreshAll} />;
      case 'settings':
        return (
          <SettingsPage
            mcpStatus={mcpStatus}
            onStatusChange={handleMcpStatusChange}
            onOpenConnect={() => setConnectModalOpen(true)}
          />
        );
      default:
        return null;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-ivory-100 text-charcoal-900">
        <Sidebar
          activePage={activePage}
          onNavigate={setActivePage}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          mcpStatus={mcpStatus}
          onOpenConnect={() => setConnectModalOpen(true)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <TopBar
            activePage={activePage}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNavigate={setActivePage}
            onOpenConnect={() => setConnectModalOpen(true)}
            mcpStatus={mcpStatus}
          />

          <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activePage}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {renderPage()}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <McpConnectModal
          open={connectModalOpen}
          onClose={() => setConnectModalOpen(false)}
          mcpStatus={mcpStatus}
          onConnected={handleMcpStatusChange}
        />
      </div>
    </MotionConfig>
  );
}
