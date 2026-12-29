import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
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

export const App: React.FC = () => {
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

export default App;
