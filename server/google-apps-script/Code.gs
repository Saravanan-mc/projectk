/**
 * Kalai Tuition Center — Google Apps Script Web App Bridge (v2.0)
 *
 * Setup / Update steps:
 * 1. Open your Google Spreadsheet:
 *    https://docs.google.com/spreadsheets/d/15zNFz95SXRIGBY_iosCTp1PwSrepxp1nVZuxdeLhesU/edit
 * 2. Click Extensions -> Apps Script.
 * 3. Replace the entire Code.gs contents with this file and Save.
 * 4. Optional security: In Apps Script -> Project Settings -> Script Properties,
 *    add `KALAI_SECRET` matching `GOOGLE_APPS_SCRIPT_SECRET` in `.env`
 *    (or set `SHARED_SECRET` below).
 * 5. Click Deploy -> Manage deployments -> Edit (pencil icon) ->
 *    Version: "New version" -> Deploy (Execute as: Me | Who has access: Anyone).
 * 6. Keep the `/exec` URL in `.env` (`GOOGLE_APPS_SCRIPT_URL`) and run `npm run sync:sheets`.
 */

const BRIDGE_VERSION = '2.0.0';
const BRIDGE_SERVICE = 'kalai-sheets-bridge';
const SPREADSHEET_ID = '15zNFz95SXRIGBY_iosCTp1PwSrepxp1nVZuxdeLhesU';
const SHARED_SECRET = ''; // Optional: match GOOGLE_APPS_SCRIPT_SECRET in .env (or set Script Property KALAI_SECRET)
const MAX_AUDIT_ROWS = 2000;

const TAB_SCHEMAS = {
  Students_Spoken: [
    'studentId', 'fullName', 'gender', 'dob', 'batch', 'educationType', 'standard',
    'degreeName', 'joiningDate', 'fatherName', 'fatherOccupation', 'motherName',
    'motherOccupation', 'phone', 'address', 'totalFee', 'notes', 'photoUrl',
    'passwordHash', 'status', 'createdBy', 'createdAt', 'updatedAt',
  ],
  Students_Normal: [
    'studentId', 'fullName', 'standard', 'joiningDate', 'gender', 'phone',
    'address', 'monthlyFee', 'passwordHash', 'status', 'createdBy', 'createdAt', 'updatedAt',
  ],
  Users: [
    'id', 'username', 'name', 'phone', 'role', 'passwordHash', 'active', 'createdAt', 'updatedAt',
  ],
  Attendance: ['date', 'batch', 'studentId', 'status', 'markedBy', 'markedAt'],
  Holidays: ['id', 'date', 'batch', 'reason', 'markedBy', 'createdAt'],
  Points: ['id', 'date', 'studentId', 'type', 'value', 'reason', 'enteredBy', 'createdAt', 'updatedAt'],
  BlackMarks: [
    'id', 'date', 'studentId', 'reason', 'enteredBy', 'revoked',
    'revokedBy', 'revokedAt', 'revokeReason', 'createdAt', 'updatedAt',
  ],
  Tests: ['testId', 'batch', 'name', 'date', 'maxMarks', 'createdBy', 'createdAt', 'updatedAt'],
  TestMarks: ['testId', 'studentId', 'marks', 'enteredBy', 'updatedAt'],
  Fees: ['receiptNo', 'studentId', 'amount', 'date', 'mode', 'note', 'enteredBy', 'createdAt', 'updatedAt'],
  AuditLog: ['id', 'timestamp', 'user', 'action', 'target', 'details'],
  Settings: ['key', 'value'],
};

const DEFAULT_SETTINGS = {
  spokenIdCounter: '0',
  normalIdCounter: '0',
  receiptCounter: '0',
  testCounter: '0',
  blackMarkWarnAt: '3',
  blackMarkAlertAt: '5',
  blackMarkSuspendAbove: '5',
  allowNormalAdminPastAttendance: 'false',
  showBlackMarksToStudents: 'true',
  normalFeeCountingMode: 'calendar',
  centerContactPhone: '9840112233',
  academicYear: '2026-2027',
  autoLogoutMinutes: '30',
};

const LEGACY_LMS_TABS = [
  'Courses',
  'CourseProgress',
  'Assignments',
  'AssignmentSubmissions',
  'StudyMaterials',
  'MaterialProgress',
  'Timetable',
  'Announcements',
  'NotificationReads',
];

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getScriptProperty_(key) {
  try {
    return PropertiesService.getScriptProperties().getProperty(key) || '';
  } catch (_) {
    return '';
  }
}

function getConfiguredSecret_() {
  return String(SHARED_SECRET || getScriptProperty_('KALAI_SECRET') || '').trim();
}

function safeEqual_(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function authorize_(secret) {
  const expected = getConfiguredSecret_();
  if (expected && !safeEqual_(secret, expected)) {
    throw new Error('Unauthorized: invalid shared secret');
  }
}

function getSpreadsheet_(requestedId) {
  const id = String(
    requestedId || SPREADSHEET_ID || getScriptProperty_('KALAI_SPREADSHEET_ID') || ''
  ).trim();
  if (id) return SpreadsheetApp.openById(id);
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('No spreadsheet found. Set SPREADSHEET_ID in Code.gs.');
  }
  return active;
}

function styleHeaderRow_(sheet, colCount) {
  const headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange.setBackground('#312E81');
  headerRange.setFontColor('#FFFFFF');
  headerRange.setFontWeight('bold');
  headerRange.setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
}

function hideSensitiveColumns_(sheet, headers) {
  const idx = headers.indexOf('passwordHash');
  if (idx !== -1) {
    try {
      sheet.hideColumns(idx + 1);
    } catch (_) {}
  }
}

function rowHasContent_(row) {
  if (!Array.isArray(row)) return false;
  for (let i = 0; i < row.length; i++) {
    if (String(row[i] === undefined || row[i] === null ? '' : row[i]).trim() !== '') {
      return true;
    }
  }
  return false;
}

function trimTrailingEmptyRows_(rows) {
  let end = rows.length;
  while (end > 1 && !rowHasContent_(rows[end - 1])) {
    end -= 1;
  }
  return rows.slice(0, end);
}

/**
 * Ensures all 12 core Kalai tabs exist, have up-to-date headers (including newly added
 * columns such as `updatedAt`), and initialize default settings when Settings is empty.
 */
function ensureTabs_(ss) {
  const existing = {};
  ss.getSheets().forEach(function (s) {
    existing[s.getName()] = s;
  });

  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    const schema = TAB_SCHEMAS[tab];
    let sheet = existing[tab];
    if (!sheet) {
      sheet = ss.insertSheet(tab);
      existing[tab] = sheet;
    }

    const lastRow = sheet.getLastRow();
    if (lastRow === 0) {
      if (tab === 'Settings') {
        const settingRows = [schema].concat(
          Object.keys(DEFAULT_SETTINGS).map(function (k) {
            return [k, DEFAULT_SETTINGS[k]];
          })
        );
        const range = sheet.getRange(1, 1, settingRows.length, schema.length);
        range.setNumberFormat('@');
        range.setValues(settingRows);
      } else {
        const range = sheet.getRange(1, 1, 1, schema.length);
        range.setNumberFormat('@');
        range.setValues([schema]);
      }
      styleHeaderRow_(sheet, schema.length);
      hideSensitiveColumns_(sheet, schema);
      return;
    }

    // Repair missing trailing schema columns on existing sheets without disturbing rows
    const currentLastCol = Math.max(sheet.getLastColumn(), 1);
    const currentHeaders = sheet.getRange(1, 1, 1, currentLastCol).getDisplayValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    const missingCols = schema.filter(function (col) {
      return currentHeaders.indexOf(col) === -1;
    });

    if (!rowHasContent_(currentHeaders)) {
      const hdrRange = sheet.getRange(1, 1, 1, schema.length);
      hdrRange.setNumberFormat('@');
      hdrRange.setValues([schema]);
      styleHeaderRow_(sheet, schema.length);
      hideSensitiveColumns_(sheet, schema);
    } else if (missingCols.length > 0) {
      const mergedHeaders = currentHeaders.filter(Boolean).concat(missingCols);
      const hdrRange = sheet.getRange(1, 1, 1, mergedHeaders.length);
      hdrRange.setNumberFormat('@');
      hdrRange.setValues([mergedHeaders]);
      styleHeaderRow_(sheet, mergedHeaders.length);
      hideSensitiveColumns_(sheet, mergedHeaders);
    }
  });

  return existing;
}

function getRowCounts_(ss, sheets) {
  const counts = {};
  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    const sheet = sheets[tab] || ss.getSheetByName(tab);
    if (!sheet) {
      counts[tab] = 0;
      return;
    }
    const lastRow = sheet.getLastRow();
    counts[tab] = lastRow > 1 ? lastRow - 1 : 0;
  });
  return counts;
}

function buildPingPayload_(ss, sheets) {
  return {
    ok: true,
    service: BRIDGE_SERVICE,
    version: BRIDGE_VERSION,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    timezone: ss.getSpreadsheetTimeZone(),
    tabs: Object.keys(TAB_SCHEMAS),
    rowCounts: getRowCounts_(ss, sheets),
  };
}

function readSingleTabRows_(sheet, tab) {
  const schema = TAB_SCHEMAS[tab];
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), schema.length);
  if (lastRow === 0) {
    return [schema];
  }
  const raw = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  return trimTrailingEmptyRows_(raw);
}

function handleReadAll_(ss) {
  const sheets = ensureTabs_(ss);
  const tabs = {};
  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    tabs[tab] = readSingleTabRows_(sheets[tab], tab);
  });
  return {
    ok: true,
    service: BRIDGE_SERVICE,
    version: BRIDGE_VERSION,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    tabs: tabs,
  };
}

function handleReadTab_(ss, tabName) {
  const tab = String(tabName || '').trim();
  if (!TAB_SCHEMAS[tab]) {
    throw new Error('Invalid tab name: ' + tab);
  }
  const sheets = ensureTabs_(ss);
  return {
    ok: true,
    service: BRIDGE_SERVICE,
    version: BRIDGE_VERSION,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    tab: tab,
    rows: readSingleTabRows_(sheets[tab], tab),
  };
}

function normalizeWriteRows_(tab, rawRows) {
  const defaultHeaders = TAB_SCHEMAS[tab];
  let rows = Array.isArray(rawRows) && rawRows.length > 0 ? rawRows.slice() : [defaultHeaders];
  if (tab === 'AuditLog' && rows.length > MAX_AUDIT_ROWS + 1) {
    rows = [rows[0]].concat(rows.slice(1, MAX_AUDIT_ROWS + 1));
  }

  const colCount = Math.max(
    Array.isArray(rows[0]) ? rows[0].length : 0,
    defaultHeaders.length
  );

  const normalized = rows.map(function (r) {
    const out = [];
    for (let i = 0; i < colCount; i++) {
      const cell = Array.isArray(r) ? r[i] : undefined;
      out.push(cell === undefined || cell === null ? '' : String(cell));
    }
    return out;
  });

  // Pad header cells with schema names if payload had fewer headers
  for (let c = 0; c < defaultHeaders.length; c++) {
    if (!normalized[0][c]) {
      normalized[0][c] = defaultHeaders[c];
    }
  }

  return { normalized: normalized, colCount: colCount };
}

function handleWriteAll_(ss, incomingTabs) {
  if (!incomingTabs || typeof incomingTabs !== 'object' || Array.isArray(incomingTabs)) {
    throw new Error('Invalid writeAll payload: tabs object is required');
  }

  const sheets = ensureTabs_(ss);
  const rowCounts = {};

  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    const sheet = sheets[tab];
    const prepared = normalizeWriteRows_(tab, incomingTabs[tab]);
    const normalized = prepared.normalized;
    const colCount = prepared.colCount;

    const prevLastRow = sheet.getLastRow();
    const prevLastCol = sheet.getLastColumn();

    const range = sheet.getRange(1, 1, normalized.length, colCount);
    range.setNumberFormat('@');
    range.setValues(normalized);

    if (prevLastRow > normalized.length) {
      sheet
        .getRange(
          normalized.length + 1,
          1,
          prevLastRow - normalized.length,
          Math.max(prevLastCol, colCount)
        )
        .clearContent();
    }
    if (prevLastCol > colCount) {
      sheet
        .getRange(1, colCount + 1, normalized.length, prevLastCol - colCount)
        .clearContent();
    }

    styleHeaderRow_(sheet, colCount);
    hideSensitiveColumns_(sheet, normalized[0]);
    rowCounts[tab] = normalized.length > 1 ? normalized.length - 1 : 0;
  });

  SpreadsheetApp.flush();
  return {
    ok: true,
    service: BRIDGE_SERVICE,
    version: BRIDGE_VERSION,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    updatedTabs: Object.keys(TAB_SCHEMAS).length,
    rowCounts: rowCounts,
  };
}

function normalizeStdGs_(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const compact = cleaned.toLowerCase().replace(/[\s.-]+/g, '');
  if (compact === 'prekg') return 'Pre-KG';
  if (compact === 'lkg') return 'LKG';
  if (compact === 'ukg') return 'UKG';
  const match = /^(?:std|standard|class)?(\d{1,2})(?:st|nd|rd|th)?(?:std|standard)?$/i.exec(compact);
  if (match) {
    const num = Number(match[1]);
    if (num >= 1 && num <= 12) {
      const suffix = num === 1 ? 'st' : num === 2 ? 'nd' : num === 3 ? 'rd' : 'th';
      return num + suffix + ' Std';
    }
  }
  return cleaned;
}

function nextStudentIdForTab_(sheets, isSpoken) {
  const prefix = isSpoken ? 'KAL-S-' : 'KAL-N-';
  const counterKey = isSpoken ? 'spokenIdCounter' : 'normalIdCounter';
  const settingsSheet = sheets.Settings;
  let seq = 0;

  if (settingsSheet && settingsSheet.getLastRow() > 1) {
    const sVals = settingsSheet.getRange(1, 1, settingsSheet.getLastRow(), 2).getDisplayValues();
    for (let i = 1; i < sVals.length; i++) {
      if (String(sVals[i][0] || '').trim() === counterKey) {
        seq = Math.max(0, Number(sVals[i][1]) || 0);
      }
    }
  }

  ['Students_Spoken', 'Students_Normal'].forEach(function (tabName) {
    const sh = sheets[tabName];
    if (!sh || sh.getLastRow() <= 1) return;
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] || '').trim().toUpperCase();
      if (id.indexOf(prefix) === 0) {
        const num = Number(id.slice(prefix.length));
        if (num > seq) seq = num;
      }
    }
  });

  seq += 1;
  if (settingsSheet) {
    const sLast = Math.max(settingsSheet.getLastRow(), 1);
    const sRows = settingsSheet.getRange(1, 1, sLast, 2).getDisplayValues();
    let updated = false;
    for (let i = 1; i < sRows.length; i++) {
      if (String(sRows[i][0] || '').trim() === counterKey) {
        const cell = settingsSheet.getRange(i + 1, 2, 1, 1);
        cell.setNumberFormat('@');
        cell.setValues([[String(seq)]]);
        updated = true;
        break;
      }
    }
    if (!updated) {
      const targetRow = sLast + 1;
      const r = settingsSheet.getRange(targetRow, 1, 1, 2);
      r.setNumberFormat('@');
      r.setValues([[counterKey, String(seq)]]);
    }
  }

  const padded = String(seq);
  return prefix + ('0000' + padded).slice(-4);
}

function findStudentInSheet_(sheet, tabName, studentId) {
  if (!sheet || sheet.getLastRow() <= 1) return null;
  const grid = readSingleTabRows_(sheet, tabName);
  const hdr = grid[0];
  for (let r = 1; r < grid.length; r++) {
    if (String(grid[r][0] || '').trim().toUpperCase() === studentId) {
      const obj = {};
      for (let c = 0; c < hdr.length; c++) {
        if (hdr[c]) obj[hdr[c]] = grid[r][c];
      }
      return { rowIdx: r + 1, obj: obj };
    }
  }
  return null;
}

function handleUpsertStudent_(ss, studentPayload) {
  if (!studentPayload || typeof studentPayload !== 'object' || Array.isArray(studentPayload)) {
    throw new Error('student object is required');
  }

  const sheets = ensureTabs_(ss);
  const spokenBatches = ['Reading', 'Spoken', 'Advance'];
  const requestedId = String(studentPayload.studentId || '').trim().toUpperCase();

  const foundSpoken = requestedId
    ? findStudentInSheet_(sheets.Students_Spoken, 'Students_Spoken', requestedId)
    : null;
  const foundNormal =
    requestedId && !foundSpoken
      ? findStudentInSheet_(sheets.Students_Normal, 'Students_Normal', requestedId)
      : null;

  const existingMatch = foundSpoken || foundNormal;
  const existingObj = existingMatch ? existingMatch.obj : {};
  const fallbackBatch = foundSpoken
    ? existingObj.batch || 'Reading'
    : 'Normal Tuition';

  const batch = String(studentPayload.batch || fallbackBatch).trim();
  const isSpoken = spokenBatches.indexOf(batch) !== -1;
  if (!isSpoken && batch !== 'Normal Tuition') {
    throw new Error('Valid batch is required: Reading, Spoken, Advance, or Normal Tuition');
  }

  const targetTab = isSpoken ? 'Students_Spoken' : 'Students_Normal';
  const schema = TAB_SCHEMAS[targetTab];
  const targetSheet = sheets[targetTab];

  let studentId = requestedId;
  if (!studentId) {
    studentId = nextStudentIdForTab_(sheets, isSpoken);
  }

  let existingRowIdx = -1;
  if (existingMatch) {
    if ((isSpoken && foundSpoken) || (!isSpoken && foundNormal)) {
      existingRowIdx = existingMatch.rowIdx;
    } else {
      const oldSheet = foundSpoken ? sheets.Students_Spoken : sheets.Students_Normal;
      oldSheet.deleteRow(existingMatch.rowIdx);
    }
  }

  const fullName = String(studentPayload.fullName || '').trim();
  if (!fullName && !existingObj.fullName) {
    throw new Error('fullName is required for a new student entry');
  }

  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const cleanedStd =
    studentPayload.standard !== undefined
      ? normalizeStdGs_(studentPayload.standard)
      : normalizeStdGs_(existingObj.standard);

  const merged = {};
  schema.forEach(function (col) {
    if (studentPayload[col] !== undefined && studentPayload[col] !== null) {
      merged[col] = String(studentPayload[col]).trim();
    } else if (existingObj[col] !== undefined) {
      merged[col] = String(existingObj[col]);
    } else {
      merged[col] = '';
    }
  });

  merged.studentId = studentId;
  merged.fullName = fullName || existingObj.fullName || '';
  if (isSpoken) merged.batch = batch;
  merged.standard = cleanedStd;
  if (!merged.joiningDate) merged.joiningDate = todayIso;
  if (!merged.status) merged.status = 'Active';
  if (!merged.createdBy) merged.createdBy = 'apps_script_api';
  if (!merged.createdAt) merged.createdAt = nowIso;
  merged.updatedAt = nowIso;

  const rowValues = schema.map(function (col) {
    return merged[col] === undefined || merged[col] === null ? '' : String(merged[col]);
  });

  const writeRow = existingRowIdx !== -1 ? existingRowIdx : Math.max(targetSheet.getLastRow(), 1) + 1;
  const range = targetSheet.getRange(writeRow, 1, 1, schema.length);
  range.setNumberFormat('@');
  range.setValues([rowValues]);
  hideSensitiveColumns_(targetSheet, schema);
  SpreadsheetApp.flush();

  return {
    ok: true,
    service: BRIDGE_SERVICE,
    version: BRIDGE_VERSION,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    tab: targetTab,
    actionType: existingRowIdx !== -1 ? 'updated' : 'created',
    studentId: studentId,
    standard: cleanedStd,
  };
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    authorize_(params.secret);
    const ss = getSpreadsheet_(params.spreadsheetId);
    const action = params.action || 'ping';

    if (action === 'readAll') {
      return jsonOut_(handleReadAll_(ss));
    }
    if (action === 'readTab') {
      return jsonOut_(handleReadTab_(ss, params.tab));
    }

    const sheets = ensureTabs_(ss);
    return jsonOut_(buildPingPayload_(ss, sheets));
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    authorize_(body.secret);

    const ss = getSpreadsheet_(body.spreadsheetId);
    const action = body.action || 'ping';

    if (action === 'ping' || action === 'test' || action === 'setup' || action === 'bootstrap') {
      const sheets = ensureTabs_(ss);
      if (action !== 'ping' && action !== 'test') {
        SpreadsheetApp.flush();
      }
      return jsonOut_(buildPingPayload_(ss, sheets));
    }

    if (action === 'readAll') {
      return jsonOut_(handleReadAll_(ss));
    }

    if (action === 'readTab') {
      return jsonOut_(handleReadTab_(ss, body.tab));
    }

    if (action === 'writeAll') {
      return jsonOut_(handleWriteAll_(ss, body.tabs));
    }

    if (action === 'upsertStudent' || action === 'addStudent' || action === 'updateStudent') {
      return jsonOut_(handleUpsertStudent_(ss, body.student || body));
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

/* ================= Google Sheets UI Menu Helpers ================= */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Kalai Tuition')
      .addItem('Setup / Verify All 12 Tabs', 'menuSetupTabs_')
      .addItem('Refresh Indigo Header Styling', 'menuStyleSheets_')
      .addItem('Show Live Row Counts', 'menuShowSummary_')
      .addSeparator()
      .addItem('Remove Old Unused LMS Tabs', 'menuCleanLegacyTabs_')
      .addToUi();
  } catch (_) {}
}

function menuSetupTabs_() {
  const ss = getSpreadsheet_();
  ensureTabs_(ss);
  SpreadsheetApp.flush();
  ss.toast('All 12 Kalai Tuition tabs and headers are verified.', 'Kalai Tuition', 5);
}

function menuStyleSheets_() {
  const ss = getSpreadsheet_();
  const sheets = ensureTabs_(ss);
  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    const sheet = sheets[tab];
    const colCount = Math.max(sheet.getLastColumn(), TAB_SCHEMAS[tab].length);
    const lastRow = Math.max(sheet.getLastRow(), 1);
    sheet.getRange(1, 1, lastRow, colCount).setNumberFormat('@');
    styleHeaderRow_(sheet, colCount);
    hideSensitiveColumns_(sheet, TAB_SCHEMAS[tab]);
  });
  SpreadsheetApp.flush();
  ss.toast('Header styling & plain-text formatting refreshed.', 'Kalai Tuition', 5);
}

function menuShowSummary_() {
  const ss = getSpreadsheet_();
  const sheets = ensureTabs_(ss);
  const counts = getRowCounts_(ss, sheets);
  const lines = Object.keys(counts).map(function (tab) {
    return tab + ': ' + counts[tab];
  });
  SpreadsheetApp.getUi().alert('Kalai Tuition — Live Tab Counts', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function menuCleanLegacyTabs_() {
  const ss = getSpreadsheet_();
  const ui = SpreadsheetApp.getUi();
  const found = LEGACY_LMS_TABS.filter(function (name) {
    return Boolean(ss.getSheetByName(name));
  });
  if (found.length === 0) {
    ui.alert('No unused legacy LMS tabs found. Your spreadsheet is clean!');
    return;
  }
  const resp = ui.alert(
    'Remove Old Unused LMS Tabs?',
    'Delete these obsolete tabs?\n\n' + found.join(', '),
    ui.ButtonSet.YES_NO
  );
  if (resp !== ui.Button.YES) return;

  found.forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
    }
  });
  SpreadsheetApp.flush();
  ss.toast('Removed ' + found.length + ' unused legacy tab(s).', 'Kalai Tuition', 5);
}


/* ================= Google Sheets UI Menu Helpers ================= */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Kalai Tuition')
      .addItem('Setup / Verify All 12 Tabs', 'menuSetupTabs_')
      .addItem('Refresh Indigo Header Styling', 'menuStyleSheets_')
      .addItem('Show Live Row Counts', 'menuShowSummary_')
      .addSeparator()
      .addItem('Remove Old Unused LMS Tabs', 'menuCleanLegacyTabs_')
      .addToUi();
  } catch (_) {}
}

function menuSetupTabs_() {
  const ss = getSpreadsheet_();
  ensureTabs_(ss);
  SpreadsheetApp.flush();
  ss.toast('All 12 Kalai Tuition tabs and headers are verified.', 'Kalai Tuition', 5);
}

function menuStyleSheets_() {
  const ss = getSpreadsheet_();
  const sheets = ensureTabs_(ss);
  Object.keys(TAB_SCHEMAS).forEach(function (tab) {
    const sheet = sheets[tab];
    const colCount = Math.max(sheet.getLastColumn(), TAB_SCHEMAS[tab].length);
    const lastRow = Math.max(sheet.getLastRow(), 1);
    sheet.getRange(1, 1, lastRow, colCount).setNumberFormat('@');
    styleHeaderRow_(sheet, colCount);
    hideSensitiveColumns_(sheet, TAB_SCHEMAS[tab]);
  });
  SpreadsheetApp.flush();
  ss.toast('Header styling & plain-text formatting refreshed.', 'Kalai Tuition', 5);
}

function menuShowSummary_() {
  const ss = getSpreadsheet_();
  const sheets = ensureTabs_(ss);
  const counts = getRowCounts_(ss, sheets);
  const lines = Object.keys(counts).map(function (tab) {
    return tab + ': ' + counts[tab];
  });
  SpreadsheetApp.getUi().alert('Kalai Tuition — Live Tab Counts', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function menuCleanLegacyTabs_() {
  const ss = getSpreadsheet_();
  const ui = SpreadsheetApp.getUi();
  const found = LEGACY_LMS_TABS.filter(function (name) {
    return Boolean(ss.getSheetByName(name));
  });
  if (found.length === 0) {
    ui.alert('No unused legacy LMS tabs found. Your spreadsheet is clean!');
    return;
  }
  const resp = ui.alert(
    'Remove Old Unused LMS Tabs?',
    'Delete these obsolete tabs?\n\n' + found.join(', '),
    ui.ButtonSet.YES_NO
  );
  if (resp !== ui.Button.YES) return;

  found.forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
    }
  });
  SpreadsheetApp.flush();
  ss.toast('Removed ' + found.length + ' unused legacy tab(s).', 'Kalai Tuition', 5);
}