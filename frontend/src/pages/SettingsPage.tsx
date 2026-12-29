import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import type { SettingsStatus } from '../types/fire';

export const SettingsPage: React.FC = () => {
  const [status, setStatus] = useState<SettingsStatus | null>(null);
  const [firmsKeyInput, setFirmsKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = () => {
    api
      .getSettings()
      .then((res) => setStatus(res))
      .catch((err: Error) => setError(err.message));
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await api.updateSettings(firmsKeyInput);
      setStatus(updated);
      setFirmsKeyInput('');
      setMessage('NASA FIRMS API key configuration updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleReloadSample = async () => {
    setReloading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.reloadSampleDataset();
      setMessage(res.message);
      loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reload sample dataset');
    } finally {
      setReloading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-headline text-2xl font-bold tracking-tight text-[#161D19]">Settings</h2>
        <p className="text-sm text-[#3C4A42]">
          Local SQLite storage status, optional NASA FIRMS API key, and sample data management.
        </p>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-[#006C49]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* System Status */}
      <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-[#006C49]" />
          <h3 className="text-base font-semibold text-[#161D19]">Local Storage &amp; Environment</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-[#D7E6DB] bg-[#F4FBF4] p-3">
            <div className="text-xs text-[#6C7A71]">SQLite Database Path</div>
            <div className="mt-1 font-mono text-xs text-[#161D19] break-all">
              {status?.database_path ?? 'Loading...'}
            </div>
          </div>
          <div className="rounded-xl border border-[#D7E6DB] bg-[#F4FBF4] p-3">
            <div className="text-xs text-[#6C7A71]">Stored Records</div>
            <div className="mt-1 font-mono text-sm text-[#161D19]">
              {status
                ? `${status.total_observations} observations · ${status.total_imports} imports`
                : 'Loading...'}
            </div>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            disabled={reloading}
            onClick={handleReloadSample}
            className="inline-flex items-center gap-2 rounded-full border border-[#BBCABF] bg-[#EEF6EE] hover:bg-[#E3EAE3] px-4 py-2 text-sm font-medium text-[#161D19] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-[#006C49] ${reloading ? 'animate-spin' : ''}`} />
            {reloading ? 'Checking Sample Data...' : 'Verify / Reload Bundled Sample Dataset'}
          </button>
        </div>
      </div>

      {/* NASA FIRMS API Key */}
      <form
        onSubmit={handleSaveKey}
        className="rounded-2xl border border-[#BBCABF]/80 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#0284C7]" />
            <h3 className="text-base font-semibold text-[#161D19]">NASA FIRMS API Configuration</h3>
          </div>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-medium border ${
              status?.firms_api_configured
                ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                : 'bg-[#EEF6EE] text-[#3C4A42] border-[#D7E6DB]'
            }`}
          >
            {status?.firms_api_configured
              ? `Configured (${status.firms_api_key_masked})`
              : 'Not Configured (Offline Mode)'}
          </span>
        </div>

        <p className="text-xs text-[#3C4A42]">
          Optional: Obtain a free MAP_KEY from{' '}
          <a
            href="https://firms.modaps.eosdis.nasa.gov/api/area/"
            target="_blank"
            rel="noreferrer"
            className="text-[#006C49] font-medium underline"
          >
            NASA FIRMS Area API
          </a>
          . Leaving this blank keeps TerraSense AI in offline/bundled-dataset mode.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={firmsKeyInput}
              onChange={(e) => setFirmsKeyInput(e.target.value)}
              placeholder="Enter NASA FIRMS MAP_KEY (or blank to clear)"
              className="flex-1 min-w-0 rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] font-mono focus:border-[#006C49] focus:outline-none"
            />
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#006C49] hover:bg-[#005538] px-6 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Key'}
          </button>
        </div>
      </form>
    </div>
  );
};
