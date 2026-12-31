import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Database,
  Download,
  FileUp,
  Flame,
  Globe2,
  LogOut,
  Settings,
  Smartphone,
} from 'lucide-react';
import { api } from '../services/api';
import { InstallModal } from '../components/InstallModal';
import { useAuth } from '../contexts/AuthContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Geospatial Map', shortLabel: 'Map', icon: Globe2, end: true },
  { to: '/analytics', label: 'Analytics', shortLabel: 'Analytics', icon: BarChart3 },
  { to: '/detections', label: 'Detections', shortLabel: 'Detections', icon: Flame },
  { to: '/datasets', label: 'Datasets', shortLabel: 'Datasets', icon: Database },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export const DashboardLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMapHome = location.pathname === '/';
  const { user, signOut } = useAuth();

  const [health, setHealth] = useState<{
    status: string;
    database?: string;
    observations_count?: number;
  } | null>(null);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setShowInstallModal(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    api
      .getHealth()
      .then((res) => {
        if (mounted) setHealth(res);
      })
      .catch(() => {
        if (mounted) setHealth({ status: 'offline' });
      });
    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
      return;
    }
    setShowInstallModal(true);
  };

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#F4FBF4] text-[#161D19] flex flex-col overflow-x-hidden">
      {/* Top Single-Row Floating Header (Clean on both Phone & Laptop) */}
      <header
        className={`${
          isMapHome ? 'sticky lg:fixed top-0 inset-x-0 z-[1000]' : 'sticky top-0 z-30'
        } px-3 sm:px-6 pt-2.5 sm:pt-3.5 pb-2 pointer-events-none`}
      >
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2 sm:gap-3 pointer-events-auto">
          {/* Brand Pill */}
          <NavLink
            to="/"
            className="flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 pl-1.5 pr-3 sm:pr-4 py-1 sm:py-1.5 shadow-sm hover:border-[#006C49]/50 transition-colors shrink-0"
          >
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="TerraSense AI"
              className="h-7 w-7 rounded-full object-cover border border-[#D7E6DB]"
            />
            <span className="font-headline text-[14px] sm:text-[15px] font-semibold tracking-tight text-[#161D19] whitespace-nowrap">
              TerraSense <span className="text-[#006C49]">AI</span>
            </span>
          </NavLink>

          {/* Desktop Navigation Pills */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-1 shadow-sm"
          >
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-full px-3.5 lg:px-4 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[#006C49] text-white shadow-xs'
                      : 'text-[#3C4A42] hover:text-[#161D19] hover:bg-[#EEF6EE]'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right Actions: Status + Mobile/Install Icon + Ingest */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 px-3.5 py-2 shadow-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === 'healthy' ? 'bg-[#10B981]' : 'bg-amber-500'
                }`}
              />
              <span className="font-mono text-xs text-[#3C4A42] whitespace-nowrap">
                {health?.status === 'healthy'
                  ? `${health.database === 'browser-demo' ? 'Web Demo' : 'SQLite'} • ${health.observations_count ?? 0} obs`
                  : 'Offline'}
              </span>
            </div>

            {/* Mobile / Install App Icon Button (Always visible like FinSage AI) */}
            <button
              type="button"
              onClick={handleInstallClick}
              title="Install TerraSense AI on Phone or Desktop"
              aria-label="Install TerraSense AI App"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#BBCABF]/90 bg-white/95 hover:bg-[#EEF6EE] text-[#006C49] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {installPrompt ? (
                <Download className="h-4 w-4 shrink-0" />
              ) : (
                <Smartphone className="h-4 w-4 shrink-0" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">Install App</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/datasets')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#006C49] hover:bg-[#005538] text-white px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-[13px] font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="sm:hidden">Ingest</span>
              <span className="hidden sm:inline">Ingest Dataset</span>
            </button>

            {user && (
              <div className="flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 pl-1.5 pr-2 py-1 shadow-sm">
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 rounded-full object-cover border border-[#D7E6DB]"
                  />
                ) : (
                  <span className="h-6 w-6 rounded-full bg-[#006C49] text-white text-[11px] font-semibold flex items-center justify-center">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden xl:inline text-xs font-medium text-[#161D19] max-w-[110px] truncate">
                  {user.name.split(' ')[0]}
                </span>
                <button
                  type="button"
                  onClick={() => signOut()}
                  title={`Sign out (${user.email})`}
                  aria-label="Sign out"
                  className="rounded-full p-1 text-[#3C4A42] hover:text-[#A43A3A] hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          isMapHome
            ? 'flex-1 w-full min-w-0 relative pb-20 md:pb-4'
            : 'flex-1 w-full min-w-0 px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-8 max-w-[1600px] mx-auto'
        }
      >
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar (Same like FinSage AI / Native Phone App) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[1100] bg-white/95 backdrop-blur-md border-t border-[#BBCABF] flex items-center justify-around px-1 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(22,29,25,0.06)]"
      >
        {NAV_ITEMS.map(({ to, shortLabel, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10.5px] leading-tight transition-colors min-w-[56px] ${
                isActive
                  ? 'text-[#006C49] font-semibold bg-[#EEF6EE]'
                  : 'text-[#3C4A42] font-medium'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>

      {showInstallModal && (
        <InstallModal
          canPromptInstall={Boolean(installPrompt)}
          onTriggerPrompt={handleInstallClick}
          onClose={() => setShowInstallModal(false)}
        />
      )}
    </div>
  );
};
