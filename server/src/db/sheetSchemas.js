import { DEFAULT_SETTINGS, createEmptyStore } from './localAdapter.js';

export const TAB_SCHEMAS = {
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
  Users: ['id', 'username', 'name', 'phone', 'role', 'passwordHash', 'active', 'createdAt', 'updatedAt'],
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

const NUMERIC_COLS = new Set(['totalFee', 'monthlyFee', 'amount', 'value', 'maxMarks']);
const BOOLEAN_COLS = new Set(['active', 'revoked']);

export function castCell(tab, col, val) {
  if (tab === 'TestMarks' && col === 'marks') {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const raw = String(val).trim();
    if (raw.toUpperCase() === 'AB') return 'AB';
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }
  if (val === undefined || val === null || val === '') {
    if (NUMERIC_COLS.has(col)) return 0;
    if (col === 'active') return true;
    if (col === 'revoked') return false;
    return '';
  }
  if (NUMERIC_COLS.has(col)) {
    const num = Number(val);
    return Number.isFinite(num) ? num : 0;
  }
  if (BOOLEAN_COLS.has(col)) return val === true || val === 'true' || val === 'TRUE';
  return String(val);
}

/**
 * Converts a map/array of sheet 2D value grids ({ [tab]: [[headers], ...rows] })
 * into the canonical Kalai store object.
 */
export function rowsToStore(tabRowsMap) {
  const store = createEmptyStore();

  for (const tab of Object.keys(TAB_SCHEMAS)) {
    const rows = tabRowsMap?.[tab] || [];
    if (rows.length <= 1) continue;

    const headers = rows[0].map((h) => String(h || '').trim());
    const dataRows = rows.slice(1);

    if (tab === 'Settings') {
      const settings = { ...DEFAULT_SETTINGS };
      for (const r of dataRows) {
        const [rawKey, v] = r;
        const k = String(rawKey || '').trim();
        if (!k) continue;
        if (v === true || v === 'true' || v === 'TRUE') settings[k] = true;
        else if (v === false || v === 'false' || v === 'FALSE') settings[k] = false;
        else if (typeof v === 'number') settings[k] = v;
        else if (v !== '' && v !== undefined && v !== null && !Number.isNaN(Number(v))) {
          settings[k] = Number(v);
        } else {
          settings[k] = v === undefined || v === null ? '' : String(v);
        }
      }
      store.Settings = settings;
      continue;
    }

    store[tab] = dataRows
      .filter((r) => Array.isArray(r) && r.some((cell) => cell !== '' && cell !== undefined && cell !== null))
      .map((r) => {
        const obj = {};
        headers.forEach((h, cIdx) => {
          if (!h) return;
          obj[h] = castCell(tab, h, r[cIdx]);
        });
        return obj;
      });
  }

  return store;
}

/**
 * Serializes the canonical Kalai store into header+row arrays per sheet tab.
 */
export function storeToTabRows(data) {
  const tabRows = {};
  for (const [tab, cols] of Object.entries(TAB_SCHEMAS)) {
    if (tab === 'Settings') {
      tabRows[tab] = [
        cols,
        ...Object.entries(data.Settings || DEFAULT_SETTINGS).map(([k, v]) => [k, String(v)]),
      ];
    } else {
      const items = data[tab] || [];
      tabRows[tab] = [
        cols,
        ...items.map((item) =>
          cols.map((c) => (item[c] === undefined || item[c] === null ? '' : String(item[c])))
        ),
      ];
    }
  }
  return tabRows;
}
