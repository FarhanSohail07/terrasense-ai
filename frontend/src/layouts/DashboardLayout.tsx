import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { api } from '../services/api';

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

  return (
    <div className="relative min-h-screen bg-[#F4FBF4] text-[#161D19] flex flex-col">
      {/* Top Floating Command Bar */}
      <header
        className={`${
          isMapHome ? 'fixed top-0 left-0 right-0 z-[1000]' : 'sticky top-0 z-30'
        } px-4 sm:px-6 pt-4 pb-2 pointer-events-none`}
      >
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
          {/* Brand Identity Pill */}
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-full bg-white/90 backdrop-blur-md border border-[#BBCABF]/80 pl-2 pr-4 py-1.5 shadow-sm hover:border-[#006C49]/50 transition-colors"
          >
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="TerraSense AI"
              className="h-7 w-7 rounded-full object-cover border border-[#D7E6DB]"
            />
            <span className="font-headline text-[15px] font-semibold tracking-tight text-[#161D19]">
              TerraSense <span className="text-[#006C49]">AI</span>
            </span>
          </NavLink>

          {/* Primary Navigation Pills */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 rounded-full bg-white/90 backdrop-blur-md border border-[#BBCABF]/80 p-1 shadow-sm overflow-x-auto max-w-full"
          >
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-full px-4 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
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

          {/* Status Pill & Primary Action */}
          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 rounded-full bg-white/90 backdrop-blur-md border border-[#BBCABF]/80 px-3.5 py-2 shadow-sm">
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

      {/* Main Content */}
      <main className={isMapHome ? 'flex-1 relative' : 'flex-1 px-4 sm:px-6 py-5 max-w-[1600px] w-full mx-auto'}>
        <Outlet />
      </main>
    </div>
  );
};
