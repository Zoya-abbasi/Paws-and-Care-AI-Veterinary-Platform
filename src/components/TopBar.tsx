import { Menu, MessageSquareText, Plug } from 'lucide-react';
import type { McpStatusResponse, NavPage } from '../../shared/types';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  activePage: NavPage;
  onOpenMobileMenu: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenConnect: () => void;
  mcpStatus: McpStatusResponse;
}

export function TopBar({ activePage, onOpenMobileMenu, onNavigate, onOpenConnect, mcpStatus }: TopBarProps) {
  const currentItem = NAV_ITEMS.find((i) => i.id === activePage);

  return (
    <header className="sticky top-0 z-30 h-16 bg-ivory-100/90 backdrop-blur-md border-b border-ivory-300 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-charcoal-700 hover:bg-ivory-200 hover:text-forest-900 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-charcoal-500 whitespace-nowrap shrink-0">Paws &amp; Care</span>
          <span className="hidden sm:inline text-ivory-300" aria-hidden="true">/</span>
          <span className="font-medium text-forest-900 truncate whitespace-nowrap">
            {currentItem?.label ?? 'Dashboard'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {mcpStatus.status === 'connected' ? (
          <button
            type="button"
            onClick={() => onNavigate('mcp-tools')}
            className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-forest-800 hover:text-forest-950 transition-colors whitespace-nowrap shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span>{mcpStatus.toolCount} MCP tool{mcpStatus.toolCount === 1 ? '' : 's'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-forest-900 border border-ivory-300 bg-white hover:bg-ivory-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plug className="w-3.5 h-3.5 text-gold-600" />
            <span>Connect MCP</span>
          </button>
        )}

        {activePage !== 'assistant' && (
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-ivory-50 bg-forest-900 hover:bg-forest-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquareText className="w-3.5 h-3.5 text-gold-400" />
            <span>Ask Assistant</span>
          </button>
        )}
      </div>
    </header>
  );
}
