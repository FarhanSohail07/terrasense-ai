import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GoogleSignInGate } from './components/GoogleSignInGate';
import { DashboardLayout } from './layouts/DashboardLayout';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { SatelliteFireDetection } from './pages/SatelliteFireDetection';
import { GeospatialExplorer } from './pages/GeospatialExplorer';
import { DatasetManagement } from './pages/DatasetManagement';
import { SettingsPage } from './pages/SettingsPage';

const isGitHubPages =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<DashboardLayout />}>
      <Route index element={<GeospatialExplorer />} />
      <Route path="analytics" element={<OverviewDashboard />} />
      <Route path="detections" element={<SatelliteFireDetection />} />
      <Route path="datasets" element={<DatasetManagement />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
);

const AuthGate: React.FC = () => {
  const { user, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#F4FBF4] flex flex-col items-center justify-center gap-3">
        <img
          src={`${import.meta.env.BASE_URL}icon-192.png`}
          alt="TerraSense AI"
          className="h-12 w-12 rounded-2xl border border-[#D7E6DB] animate-pulse"
        />
        <p className="text-sm font-medium text-[#3C4A42]">Checking Google session...</p>
      </div>
    );
  }

  if (!user) {
    return <GoogleSignInGate />;
  }

  return isGitHubPages ? (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  ) : (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
};

export default App;
