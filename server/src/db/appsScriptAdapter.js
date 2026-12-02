import { rowsToStore, storeToTabRows } from './sheetSchemas.js';

/**
 * Storage adapter that syncs all Kalai tabs through a deployed Google Apps Script
 * Web App bound to the target Google Spreadsheet (no Service Account key required).
 */
export class AppsScriptAdapter {
  constructor(sheetsConfig, { fetchImpl = globalThis.fetch } = {}) {
    this.scriptUrl = sheetsConfig.appsScriptUrl;
    this.spreadsheetId = sheetsConfig.spreadsheetId || '';
    this.secret = sheetsConfig.appsScriptSecret || '';
    this.fetchImpl = fetchImpl;
  }

  async callScript(payload) {
    if (!this.scriptUrl) {
      throw new Error('GOOGLE_APPS_SCRIPT_URL is not configured');
    }

    const res = await this.fetchImpl(this.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        spreadsheetId: this.spreadsheetId,
        ...(this.secret ? { secret: this.secret } : {}),
        ...payload,
      }),
      redirect: 'follow',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });

    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      if (text.includes('did not return anything')) {
        throw new Error(
          'Apps Script URL responded without Kalai JSON handlers ("The script completed but did not return anything"). Paste server/google-apps-script/Code.gs into Apps Script and deploy a New Version.'
        );
      }
      const snippet = text
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180);
      throw new Error(
        `Apps Script returned non-JSON response (HTTP ${res.status}): ${snippet || 'Empty response'}`
      );
    }

    if (!res.ok || parsed.ok === false || parsed.status === 'error') {
      throw new Error(
        parsed.error || parsed.message || `Apps Script error (HTTP ${res.status})`
      );
    }

    return parsed;
  }

  async ping() {
    try {
      const res = await this.callScript({ action: 'ping' });
      return {
        ok: true,
        spreadsheetId: res.spreadsheetId || this.spreadsheetId,
        spreadsheetName: res.spreadsheetName || '',
        tabs: res.tabs || [],
      };
    } catch (err) {
      return {
        ok: false,
        error: err.message,
      };
    }
  }

  async readAll() {
    const res = await this.callScript({ action: 'readAll' });
    return rowsToStore(res.tabs || {});
  }

  async writeAll(data) {
    const tabs = storeToTabRows(data);
    await this.callScript({ action: 'writeAll', tabs });
  }
}
