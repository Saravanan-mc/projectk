import { google } from 'googleapis';
import { TAB_SCHEMAS, rowsToStore, storeToTabRows } from './sheetSchemas.js';

export class GoogleSheetsAdapter {
  constructor(sheetsConfig) {
    this.spreadsheetId = sheetsConfig.spreadsheetId;
    const auth = new google.auth.JWT({
      email: sheetsConfig.clientEmail,
      key: sheetsConfig.privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    this.sheets = google.sheets({ version: 'v4', auth });
    this.initialized = false;
  }

  async ensureTabs() {
    if (this.initialized) return;
    const meta = await this.sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId });
    const existing = new Set((meta.data.sheets || []).map((s) => s.properties.title));
    const missing = Object.keys(TAB_SCHEMAS).filter((t) => !existing.has(t));

    if (missing.length > 0) {
      await this.sheets.spreadsheets.batchUpdate({
        spreadsheetId: this.spreadsheetId,
        requestBody: {
          requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
        },
      });
    }

    // Ensure headers exist for newly added or 0-row pre-existing tabs
    const allTabs = Object.keys(TAB_SCHEMAS);
    const headerRes = await this.sheets.spreadsheets.values.batchGet({
      spreadsheetId: this.spreadsheetId,
      ranges: allTabs.map((t) => `${t}!1:1`),
    });
    const headerMissing = allTabs.filter(
      (_t, idx) => !(headerRes.data.valueRanges?.[idx]?.values?.[0]?.length)
    );
    if (headerMissing.length > 0) {
      await this.sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: this.spreadsheetId,
        requestBody: {
          valueInputOption: 'RAW',
          data: headerMissing.map((tab) => ({
            range: `${tab}!A1`,
            values: [TAB_SCHEMAS[tab]],
          })),
        },
      });
    }
    this.initialized = true;
  }

  async readAll() {
    await this.ensureTabs();
    const ranges = Object.keys(TAB_SCHEMAS).map((tab) => `${tab}!A:Z`);
    const res = await this.sheets.spreadsheets.values.batchGet({
      spreadsheetId: this.spreadsheetId,
      ranges,
    });
    const valueRanges = res.data.valueRanges || [];
    const tabRowsMap = {};
    Object.keys(TAB_SCHEMAS).forEach((tab, idx) => {
      tabRowsMap[tab] = valueRanges[idx]?.values || [];
    });
    return rowsToStore(tabRowsMap);
  }

  async writeAll(data) {
    await this.ensureTabs();
    const tabRows = storeToTabRows(data);
    const entries = Object.entries(tabRows);
    const dataToWrite = entries.map(([tab, values]) => ({
      range: `${tab}!A1`,
      values,
    }));

    // Overwrite data first so a failed write never leaves empty tabs behind, then clear trailing rows
    await this.sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: this.spreadsheetId,
      requestBody: {
        valueInputOption: 'RAW',
        data: dataToWrite,
      },
    });

    await this.sheets.spreadsheets.values.batchClear({
      spreadsheetId: this.spreadsheetId,
      requestBody: {
        ranges: entries.map(([tab, values]) => `${tab}!A${values.length + 1}:Z`),
      },
    });
  }
}
