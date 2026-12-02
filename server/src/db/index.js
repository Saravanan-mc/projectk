import {
  config,
  isAppsScriptConfigured,
  isSheetsConfigured,
} from '../config.js';
import { LocalJsonAdapter } from './localAdapter.js';
import { GoogleSheetsAdapter } from './sheetsAdapter.js';
import { AppsScriptAdapter } from './appsScriptAdapter.js';

const CACHE_TTL_MS = 30_000;

export function createDatabase(options = {}) {
  const configuredDriver = (options.driver || config.storageDriver || 'local').toLowerCase();
  const localPath = options.dbPath || config.localDbPath;
  const localAdapter = new LocalJsonAdapter(localPath);

  const sheetsCfg = options.sheetsConfig || config.googleSheets;
  const appsScriptAdapter =
    options.appsScriptConfig || isAppsScriptConfigured(sheetsCfg)
      ? new AppsScriptAdapter(options.appsScriptConfig || sheetsCfg, {
          fetchImpl: options.fetchImpl,
        })
      : null;
  const sheetsApiAdapter =
    options.sheetsApiConfig || isSheetsConfigured(sheetsCfg)
      ? new GoogleSheetsAdapter(options.sheetsApiConfig || sheetsCfg)
      : null;

  let adapter = localAdapter;
  let activeDriver = 'local';
  let appsScriptStatus = {
    configured: Boolean(appsScriptAdapter),
    connected: false,
    spreadsheetId: (options.appsScriptConfig || sheetsCfg).spreadsheetId || '',
    spreadsheetName: '',
    error: '',
  };

  if (configuredDriver === 'sheets') {
    if (!sheetsApiAdapter) {
      throw new Error('STORAGE_DRIVER=sheets requires Google Sheets Service Account credentials');
    }
    adapter = sheetsApiAdapter;
    activeDriver = 'sheets';
  } else if (configuredDriver === 'apps_script') {
    if (!appsScriptAdapter) {
      throw new Error('STORAGE_DRIVER=apps_script requires GOOGLE_APPS_SCRIPT_URL');
    }
    adapter = appsScriptAdapter;
    activeDriver = 'apps_script';
  }

  let writeChain = Promise.resolve();
  let cacheData = null;
  let cacheAt = 0;
  let lastWriteAt = 0;
  let readVersion = 0;

  async function init() {
    if (configuredDriver === 'auto') {
      if (sheetsApiAdapter) {
        adapter = sheetsApiAdapter;
        activeDriver = 'sheets';
        return activeDriver;
      }
      if (appsScriptAdapter) {
        const res = await appsScriptAdapter.ping();
        if (res.ok) {
          adapter = appsScriptAdapter;
          activeDriver = 'apps_script';
          appsScriptStatus = {
            configured: true,
            connected: true,
            spreadsheetId: res.spreadsheetId,
            spreadsheetName: res.spreadsheetName || '',
            error: '',
          };
          invalidateCache();
        } else {
          adapter = localAdapter;
          activeDriver = 'local';
          appsScriptStatus = {
            configured: true,
            connected: false,
            spreadsheetId: appsScriptAdapter.spreadsheetId,
            spreadsheetName: '',
            error: res.error || 'Apps Script endpoint is not ready yet',
          };
        }
      }
      return activeDriver;
    }

    if (activeDriver === 'apps_script' && appsScriptAdapter) {
      const res = await appsScriptAdapter.ping();
      appsScriptStatus = {
        configured: true,
        connected: res.ok,
        spreadsheetId: res.spreadsheetId || appsScriptAdapter.spreadsheetId,
        spreadsheetName: res.spreadsheetName || '',
        error: res.ok ? '' : res.error || '',
      };
    }

    return activeDriver;
  }

  async function read() {
    const now = Date.now();
    if (cacheData && now - cacheAt < CACHE_TTL_MS) {
      return structuredClone(cacheData);
    }
    const startVer = readVersion;
    const fresh = await adapter.readAll();
    if (readVersion === startVer) {
      cacheData = structuredClone(fresh);
      cacheAt = Date.now();
    }
    return fresh;
  }

  function invalidateCache() {
    readVersion += 1;
    cacheData = null;
    cacheAt = 0;
    lastWriteAt = Date.now();
  }

  /**
   * Serializes every mutation in a single promise queue so concurrent submissions
   * cannot create duplicate student IDs, receipt numbers, or attendance rows.
   */
  function transact(mutator) {
    const run = writeChain.then(async () => {
      const current = await adapter.readAll();
      const draft = structuredClone(current);
      const result = await mutator(draft);
      await adapter.writeAll(draft);
      const now = Date.now();
      readVersion += 1;
      cacheData = structuredClone(draft);
      cacheAt = now;
      lastWriteAt = now;
      return result;
    });

    // Keep queue alive even if a single transaction rejects
    writeChain = run.catch(() => {});
    return run;
  }

  function appendAudit(draft, { user, action, target, details = '' }) {
    draft.AuditLog.unshift({
      id: `AUD-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      user: user || 'system',
      action,
      target,
      details,
    });
    if (draft.AuditLog.length > 2000) {
      draft.AuditLog = draft.AuditLog.slice(0, 2000);
    }
  }

  async function testAppsScriptConnection() {
    if (!appsScriptAdapter) {
      return {
        ok: false,
        configured: false,
        error: 'GOOGLE_APPS_SCRIPT_URL is not configured in .env',
      };
    }
    const res = await appsScriptAdapter.ping();
    appsScriptStatus = {
      configured: true,
      connected: res.ok,
      spreadsheetId: res.spreadsheetId || appsScriptAdapter.spreadsheetId,
      spreadsheetName: res.spreadsheetName || '',
      error: res.ok ? '' : res.error || '',
    };
    const hasRemoteUsers = !res.rowCounts || Number(res.rowCounts.Users || 0) > 0;
    if (res.ok && configuredDriver === 'auto' && hasRemoteUsers) {
      adapter = appsScriptAdapter;
      activeDriver = 'apps_script';
      invalidateCache();
    }
    return {
      ...res,
      driver: activeDriver,
      needsInitialSync: Boolean(res.ok && !hasRemoteUsers),
    };
  }

  function syncLocalToAppsScript() {
    if (!appsScriptAdapter) {
      return Promise.reject(new Error('GOOGLE_APPS_SCRIPT_URL is not configured in .env'));
    }
    const run = writeChain.then(async () => {
      const ping = await appsScriptAdapter.ping();
      if (!ping.ok) {
        appsScriptStatus = {
          configured: true,
          connected: false,
          spreadsheetId: appsScriptAdapter.spreadsheetId,
          spreadsheetName: '',
          error: ping.error || 'Apps Script endpoint is not ready',
        };
        throw new Error(ping.error || 'Apps Script endpoint is not ready');
      }

      const localStore = await localAdapter.readAll();
      await appsScriptAdapter.writeAll(localStore);

      appsScriptStatus = {
        configured: true,
        connected: true,
        spreadsheetId: ping.spreadsheetId || appsScriptAdapter.spreadsheetId,
        spreadsheetName: ping.spreadsheetName || '',
        error: '',
      };

      const now = Date.now();
      readVersion += 1;
      lastWriteAt = now;
      if (configuredDriver === 'auto' || configuredDriver === 'apps_script') {
        adapter = appsScriptAdapter;
        activeDriver = 'apps_script';
        cacheData = structuredClone(localStore);
        cacheAt = now;
      }

      return {
        ok: true,
        driver: activeDriver,
        spreadsheetId: appsScriptStatus.spreadsheetId,
        spreadsheetName: appsScriptStatus.spreadsheetName,
        counts: {
          users: localStore.Users.length,
          spokenStudents: localStore.Students_Spoken.length,
          normalStudents: localStore.Students_Normal.length,
          attendance: localStore.Attendance.length,
          holidays: (localStore.Holidays || []).length,
          fees: localStore.Fees.length,
        },
      };
    });
    writeChain = run.catch(() => {});
    return run;
  }

  function getIntegrationStatus() {
    return {
      configuredDriver,
      activeDriver,
      spreadsheetId: sheetsCfg.spreadsheetId || '',
      spreadsheetUrl: sheetsCfg.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${sheetsCfg.spreadsheetId}/edit`
        : '',
      appsScript: appsScriptStatus,
      serviceAccountConfigured: Boolean(sheetsApiAdapter),
    };
  }

  return {
    get driver() {
      return activeDriver;
    },
    init,
    getLastWriteAt: () => lastWriteAt,
    getIntegrationStatus,
    testAppsScriptConnection,
    syncLocalToAppsScript,
    read,
    transact,
    invalidateCache,
    appendAudit,
  };
}

export const db = createDatabase();
