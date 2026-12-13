import {
  BellRing,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { UserWorkspaceSettings } from '../types/freelancer';

export type WorkspaceTab = 'overview' | 'clients' | 'invoices' | 'reminders' | 'portals' | 'profile';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  settings: UserWorkspaceSettings;
  authMode: 'local' | 'cloud';
  userEmail?: string | null;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  overdueCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Revenue Overview', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'reminders', label: 'Payment Reminders', icon: BellRing },
  { id: 'portals', label: 'Client Portals', icon: FolderKanban },
  { id: 'profile', label: 'Studio Profile', icon: UserCog },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  settings,
  authMode,
  userEmail,
  onSignInGoogle,
  onSignOut,
  overdueCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 w-64 shrink-0 border-r border-slate-800">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800">
        <span className="text-lg font-bold tracking-tight text-white font-display whitespace-nowrap">
          FreelancerHub
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'reminders' && overdueCount > 0 && (
                <span className="font-mono-num text-xs font-semibold text-amber-300 shrink-0">
                  {overdueCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <button
          type="button"
          onClick={() => {
            onSelectTab('profile');
            onCloseMobile();
          }}
          aria-label="Edit studio profile"
          className="w-full flex items-center gap-3 text-left p-1.5 -m-1.5 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <img
            src="/src/assets/images/avatar_freelancer_studio_1797142841794.jpg"
            alt={`${settings.ownerName} studio portrait`}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover bg-slate-800 shrink-0 border border-slate-700"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{settings.studioName}</p>
            <p className="text-xs text-slate-400 truncate">
              {authMode === 'cloud' && userEmail ? userEmail : settings.ownerName}
            </p>
          </div>
        </button>

        {authMode === 'local' ? (
          <button
            type="button"
            onClick={onSignInGoogle}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sync with Google Cloud
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex">{navContent}</div>
        </div>
      )}
    </>
  );
}
