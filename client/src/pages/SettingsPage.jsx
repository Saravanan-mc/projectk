import { useCallback, useEffect, useState } from 'react';
import {
  Save,
  Download,
  Database,
  ShieldAlert,
  RefreshCw,
  ExternalLink,
  UploadCloud,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { todayStr } from '../utils/format';

export function SettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState(null);
  const [system, setSystem] = useState(null);
  const [auditLog, setAuditLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [sheetsStatusMsg, setSheetsStatusMsg] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/api/settings');
      setSettings(res.settings);
      setSystem(res.system);
      setAuditLog(res.auditLog || []);
    } catch (err) {
      setLoadError(err.message || 'Could not load settings');
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/api/settings', settings);
      setSettings(res.settings);
      showToast('Settings saved');
      await loadSettings();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSheets = async () => {
    setTestingSheets(true);
    try {
      const res = await api.post('/api/settings/sheets/test', {});
      if (res.system) setSystem(res.system);
      if (res.ok) {
        const msg = `Connected to "${res.spreadsheetName || res.spreadsheetId}" (${(res.tabs || []).length} tabs)`;
        setSheetsStatusMsg(msg);
        showToast(msg);
      } else {
        setSheetsStatusMsg(res.error || 'Not ready');
        showToast(res.error || 'Apps Script not ready', 'error');
      }
    } catch (err) {
      setSheetsStatusMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setTestingSheets(false);
    }
  };

  const handleSyncSheets = async () => {
    setSyncingSheets(true);
    try {
      const res = await api.post('/api/settings/sheets/sync', {});
      if (res.system) setSystem(res.system);
      const msg = `Synced to Google Sheets (${res.counts?.spokenStudents || 0} Spoken, ${res.counts?.normalStudents || 0} Normal students)`;
      setSheetsStatusMsg(msg);
      showToast(msg);
    } catch (err) {
      setSheetsStatusMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setSyncingSheets(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Settings & Backup" backTo="/">
        <ListSkeleton rows={4} />
      </AppShell>
    );
  }

  if (loadError || !settings) {
    return (
      <AppShell title="Settings & Backup" backTo="/">
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sm font-semibold text-rose-600">
            {loadError || 'Settings could not be loaded'}
          </p>
          <button
            type="button"
            onClick={loadSettings}
            className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const appsScriptState = system?.integration?.appsScript;
  const driverLabel =
    system?.storageDriver === 'apps_script'
      ? 'Google Sheets (Apps Script)'
      : system?.storageDriver === 'sheets'
        ? 'Google Sheets API v4'
        : 'Local Persistent DB';

  return (
    <AppShell title="Settings & Backup" backTo="/">
      <div className="space-y-4">
        {/* Adapter Status */}
        <div className="card space-y-2.5 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Database className="h-4 w-4 text-indigo-600" />
              Storage &amp; Media Integrations
            </div>
            {system?.integration?.spreadsheetUrl && (
              <a
                href={system.integration.spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Open Sheet <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Active Storage Driver</span>
            <span className="font-bold uppercase text-emerald-700 dark:text-emerald-300">
              {driverLabel}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Apps Script Bridge</span>
            <span className="font-semibold text-right">
              {appsScriptState?.connected
                ? `Connected ✅ (${appsScriptState.spreadsheetName || 'Google Sheet'})`
                : appsScriptState?.configured
                  ? 'Configured · Waiting for Code.gs deploy'
                  : 'Not set in .env'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Cloudinary Photos</span>
            <span className="font-semibold">
              {system?.cloudinaryMode === 'unsigned'
                ? `Active ✅ (${system.cloudinaryCloudName} / preset ${system.cloudinaryUploadPreset})`
                : system?.cloudinaryMode === 'signed'
                  ? `Signed ✅ (${system.cloudinaryCloudName})`
                  : 'Local /uploads fallback'}
            </span>
          </div>

          {appsScriptState?.configured && !appsScriptState?.connected && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              Paste <code>server/google-apps-script/Code.gs</code> into Extensions &rarr; Apps
              Script on your Google Sheet and click <strong>Deploy &rarr; Manage deployments &rarr; New version</strong>. Until then, data saves safely to the local JSON database.
            </div>
          )}

          {sheetsStatusMsg && (
            <div className="rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {sheetsStatusMsg}
            </div>
          )}

          {system?.appsScriptConfigured && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={testingSheets}
                onClick={handleTestSheets}
                className="btn-touch border border-indigo-200 bg-indigo-50 px-3 text-xs text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <RefreshCw className={`h-4 w-4 ${testingSheets ? 'animate-spin' : ''}`} />
                {testingSheets ? 'Testing...' : 'Test Sheets'}
              </button>
              <button
                type="button"
                disabled={syncingSheets}
                onClick={handleSyncSheets}
                className="btn-touch bg-emerald-600 px-3 text-xs text-white hover:bg-emerald-700"
              >
                <UploadCloud className="h-4 w-4" />
                {syncingSheets ? 'Syncing...' : 'Sync Local to Sheet'}
              </button>
            </div>
          )}
        </div>

        {/* Rules Form */}
        <form onSubmit={handleSave} className="card space-y-4 p-4">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Center Rules &amp; Configuration
          </h2>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="field-label text-xs">Warn At (Yellow)</label>
              <input
                type="number"
                min="1"
                value={settings.blackMarkWarnAt}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, blackMarkWarnAt: Number(e.target.value) }))
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label text-xs">Alert At (Red)</label>
              <input
                type="number"
                min="1"
                value={settings.blackMarkAlertAt}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, blackMarkAlertAt: Number(e.target.value) }))
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label text-xs">Suspend &gt;</label>
              <input
                type="number"
                min="1"
                value={settings.blackMarkSuspendAbove}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, blackMarkSuspendAbove: Number(e.target.value) }))
                }
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Academic Year</label>
              <input
                type="text"
                value={settings.academicYear}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, academicYear: e.target.value }))
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Auto-Logout (Minutes)</label>
              <input
                type="number"
                min="5"
                max="240"
                value={settings.autoLogoutMinutes}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    autoLogoutMinutes: Number(e.target.value),
                  }))
                }
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Center Contact Phone (Shown if Stopped)</label>
              <input
                type="tel"
                value={settings.centerContactPhone || ''}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, centerContactPhone: e.target.value }))
                }
                placeholder="9840112233"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Normal Tuition Month Counting</label>
              <select
                value={settings.normalFeeCountingMode || 'calendar'}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, normalFeeCountingMode: e.target.value }))
                }
                className="input-field"
              >
                <option value="calendar">Calendar Months (Joined month onward)</option>
                <option value="every30days">Every 30 Days from Joining Date</option>
              </select>
            </div>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Show black marks on Student Dashboard
              </div>
              <div className="text-xs text-slate-500">
                Students see their black mark count &amp; reasons when enabled.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showBlackMarksToStudents !== false}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  showBlackMarksToStudents: e.target.checked,
                }))
              }
              className="h-5 w-5 shrink-0 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Allow Normal Admin to edit past attendance
              </div>
              <div className="text-xs text-slate-500">
                Off by default: Normal Admin can edit today&apos;s date only.
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.allowNormalAdminPastAttendance)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  allowNormalAdminPastAttendance: e.target.checked,
                }))
              }
              className="h-5 w-5 shrink-0 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Save className="h-5 w-5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>

        {/* Full Data Backup */}
        <button
          type="button"
          onClick={() =>
            api
              .download('/api/settings/backup', `kalai-backup-${todayStr()}.json`)
              .then(() => showToast('Backup downloaded'))
              .catch((err) => showToast(err.message, 'error'))
          }
          className="btn-touch w-full bg-emerald-600 text-white hover:bg-emerald-700"
        >
          <Download className="h-5 w-5" />
          Download Full Data Backup (JSON)
        </button>

        {/* Audit Log */}
        <div className="card space-y-2.5 p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-indigo-600" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Recent Audit Log
            </h3>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {auditLog.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
              >
                <div className="font-bold">
                  {entry.action} · {entry.target}
                </div>
                <div className="text-slate-500">
                  by @{entry.user} · {entry.details}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
