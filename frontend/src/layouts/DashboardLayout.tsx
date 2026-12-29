import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Download, FileUp, X } from 'lucide-react';
import { api } from '../services/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Geospatial Map', end: true },
  { to: '/analytics', label: 'Analytics' },
  { to: '/detections', label: 'Detections' },
  { to: '/datasets', label: 'Datasets' },
  { to: '/settings', label: 'Settings' },
];

export const DashboardLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMapHome = location.pathname === '/';

  const [health, setHealth] = useState<{
    status: string;
    database?: string;
    observations_count?: number;
  } | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [showIosGuide, setShowIosGuide] = useState<boolean>(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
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
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <div className="relative min-h-screen bg-[#F4FBF4] text-[#161D19] flex flex-col overflow-x-hidden">
      {/* Top Floating Command Bar */}
      <header
        className={`${
          isMapHome ? 'sticky lg:fixed top-0 left-0 right-0 z-[1000]' : 'sticky top-0 z-30'
        } px-3 sm:px-6 pt-3 sm:pt-4 pb-2 pointer-events-none`}
      >
        <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 pointer-events-auto">
          {/* Row 1 on mobile: Brand + Actions */}
          <div className="flex items-center justify-between gap-2">
            <NavLink
              to="/"
              className="flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 pl-1.5 pr-3.5 py-1.5 shadow-sm hover:border-[#006C49]/50 transition-colors shrink-0"
            >
              <img
                src={`${import.meta.env.BASE_URL}logo.png`}
                alt="TerraSense AI"
                className="h-7 w-7 rounded-full object-cover border border-[#D7E6DB]"
              />
              <span className="font-headline text-sm sm:text-[15px] font-semibold tracking-tight text-[#161D19]">
                TerraSense <span className="text-[#006C49]">AI</span>
              </span>
            </NavLink>

            {/* Mobile-only compact action buttons */}
            <div className="flex lg:hidden items-center gap-1.5">
              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#006C49]/40 bg-white/95 text-[#006C49] px-3 py-1.5 text-xs font-medium shadow-sm cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Install</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/datasets')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#006C49] text-white px-3 py-1.5 text-xs font-medium shadow-sm cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Ingest</span>
              </button>
            </div>
          </div>

          {/* Primary Navigation Pills (horizontally scrollable on small phones) */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-1 shadow-sm overflow-x-auto no-scrollbar max-w-full"
          >
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-colors shrink-0 ${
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

          {/* Desktop Right Utilities */}
          <div className="hidden lg:flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-white/90 backdrop-blur-md border border-[#BBCABF]/80 px-3.5 py-2 shadow-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === 'healthy' ? 'bg-[#10B981]' : 'bg-amber-500'
                }`}
              />
              <span className="font-mono text-xs text-[#3C4A42]">
                {health?.status === 'healthy'
                  ? `${health.database === 'browser-demo' ? 'Web Demo' : 'SQLite'} • ${health.observations_count ?? 0} obs`
                  : 'Backend Offline'}
              </span>
            </div>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#006C49]/40 bg-white/90 hover:bg-[#EEF6EE] text-[#006C49] px-3.5 py-2 text-[13px] font-medium shadow-sm transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/datasets')}
              className="inline-flex items-center gap-2 rounded-full bg-[#006C49] hover:bg-[#005538] text-white px-4 py-2 text-[13px] font-medium shadow-sm transition-colors cursor-pointer"
            >
              <FileUp className="h-4 w-4" />
              <span>Ingest Dataset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Install Guide Banner (for browsers like iOS Safari or when prompt isn't triggered yet) */}
      {showIosGuide && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-[2500] rounded-2xl border border-[#006C49]/40 bg-white p-4 shadow-xl text-xs text-[#161D19]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-sm text-[#006C49]">Install TerraSense AI</p>
              <p className="mt-1 text-[#3C4A42] leading-relaxed">
                <strong>Android / Chrome / Edge:</strong> Open browser menu (⋮) and tap{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                <br />
                <strong>iPhone / Safari:</strong> Tap <strong>Share</strong> and select{' '}
                <strong>Add to Home Screen</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="rounded-full p-1 text-[#6C7A71] hover:bg-[#EEF6EE]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        className={
          isMapHome
            ? 'flex-1 relative'
            : 'flex-1 px-3 sm:px-6 py-4 sm:py-5 max-w-[1600px] w-full mx-auto'
        }
      >
        <Outlet />
      </main>
    </div>
  );
};
