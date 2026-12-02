import fs from 'fs/promises';
import path from 'path';

export const DEFAULT_SETTINGS = {
  spokenIdCounter: 0,
  normalIdCounter: 0,
  receiptCounter: 0,
  testCounter: 0,
  blackMarkWarnAt: 3,
  blackMarkAlertAt: 5,
  blackMarkSuspendAbove: 5,
  allowNormalAdminPastAttendance: false,
  showBlackMarksToStudents: true,
  normalFeeCountingMode: 'calendar',
  centerContactPhone: '9840112233',
  academicYear: '2026-2027',
  autoLogoutMinutes: 30,
};

export function createEmptyStore() {
  return {
    Students_Spoken: [],
    Students_Normal: [],
    Users: [],
    Attendance: [],
    Holidays: [],
    Points: [],
    BlackMarks: [],
    Tests: [],
    TestMarks: [],
    Fees: [],
    AuditLog: [],
    Settings: { ...DEFAULT_SETTINGS },
  };
}

export class LocalJsonAdapter {
  constructor(dbPath) {
    this.dbPath = dbPath;
  }

  async ensureFile() {
    await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
    try {
      await fs.access(this.dbPath);
    } catch {
      const initial = createEmptyStore();
      await fs.writeFile(this.dbPath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  async readAll() {
    await this.ensureFile();
    const raw = await fs.readFile(this.dbPath, 'utf8');
    const parsed = JSON.parse(raw || '{}');
    const base = createEmptyStore();
    return {
      ...base,
      ...parsed,
      Settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.Settings || {}),
      },
    };
  }

  async writeAll(data) {
    await this.ensureFile();
    const tmpPath = `${this.dbPath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpPath, this.dbPath);
  }
}
