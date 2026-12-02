export const SPOKEN_BATCHES = ['Reading', 'Spoken', 'Advance'];
export const NORMAL_BATCH = 'Normal Tuition';
export const ALL_BATCHES = [...SPOKEN_BATCHES, NORMAL_BATCH];

export const STANDARDS = [
  'Pre-KG', 'LKG', 'UKG',
  '1st Std', '2nd Std', '3rd Std', '4th Std', '5th Std', '6th Std',
  '7th Std', '8th Std', '9th Std', '10th Std', '11th Std', '12th Std',
];

export function normalizeStandard(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const compact = cleaned.toLowerCase().replace(/[\s.-]+/g, '');
  if (compact === 'prekg') return 'Pre-KG';
  if (compact === 'lkg') return 'LKG';
  if (compact === 'ukg') return 'UKG';
  const match = /^(?:std|standard|class)?(\d{1,2})(?:st|nd|rd|th)?(?:std|standard)?$/i.exec(
    compact
  );
  if (match) {
    const num = Number(match[1]);
    if (num >= 1 && num <= 12) {
      const suffix = num === 1 ? 'st' : num === 2 ? 'nd' : num === 3 ? 'rd' : 'th';
      return `${num}${suffix} Std`;
    }
  }
  return cleaned;
}

export const GENDERS = ['Male', 'Female', 'Other'];
export const PAYMENT_MODES = ['Cash', 'UPI', 'Other'];
export const ATTENDANCE_STATUSES = ['P', 'A', 'L'];

export function isSpokenBatch(batch) {
  return SPOKEN_BATCHES.includes(batch);
}

export function isValidBatch(batch) {
  return ALL_BATCHES.includes(batch);
}

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatUtcDateStr(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayDateStr(date = new Date()) {
  return IST_DATE_FORMATTER.format(date);
}

export function isValidDateStr(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function calculateAge(dobStr) {
  if (!isValidDateStr(dobStr)) return null;
  const [y, m, d] = dobStr.split('-').map(Number);
  const todayStr = todayDateStr();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) {
    age -= 1;
  }
  return age >= 0 && age < 120 ? age : null;
}

export function normalizePhone(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidPhone(raw) {
  const normalized = normalizePhone(raw);
  return /^[6-9]\d{9}$/.test(normalized) || /^\d{10}$/.test(normalized);
}

export function formatStudentId(isSpoken, seq) {
  const prefix = isSpoken ? 'KAL-S' : 'KAL-N';
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

export function formatReceiptNo(seq) {
  return `KAL-REC-${String(seq).padStart(4, '0')}`;
}

export function formatTestId(seq) {
  return `KAL-TST-${String(seq).padStart(4, '0')}`;
}

export function computeSpokenFeeSummary(referenceTotalFeeRaw, payments = []) {
  const referenceTotalFee = Math.max(0, Number(referenceTotalFeeRaw) || 0);
  const paidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const status = paidAmount > 0 ? 'Collected' : 'Not Collected';
  return {
    mode: 'spoken',
    paymentType: 'one_time',
    referenceTotalFee,
    totalFee: referenceTotalFee,
    paidAmount,
    balance: 0,
    dueAmount: 0,
    status,
  };
}

export function computeNormalDueFeeSummary(
  monthlyFeeRaw,
  joiningDateStr,
  payments = [],
  countingMode = 'calendar',
  refDateStr = todayDateStr()
) {
  const monthlyFee = Math.max(0, Number(monthlyFeeRaw) || 0);
  const paidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  let monthsElapsed = 1;
  if (isValidDateStr(joiningDateStr) && isValidDateStr(refDateStr)) {
    const [jy, jm, jd] = joiningDateStr.split('-').map(Number);
    const [ry, rm, rd] = refDateStr.split('-').map(Number);
    if (countingMode === 'every30days') {
      const jDt = Date.UTC(jy, jm - 1, jd);
      const rDt = Date.UTC(ry, rm - 1, rd);
      const diffDays = Math.max(0, Math.floor((rDt - jDt) / (1000 * 60 * 60 * 24)));
      monthsElapsed = Math.floor(diffDays / 30) + 1;
    } else {
      monthsElapsed = Math.max(1, (ry - jy) * 12 + (rm - jm) + 1);
    }
  }

  const expectedTotal = monthlyFee * monthsElapsed;
  const dueAmount = Math.max(0, expectedTotal - paidAmount);
  let status = 'Not Paid';
  if (monthlyFee === 0 || dueAmount === 0) {
    status = 'Paid';
  } else if (paidAmount > 0) {
    status = 'Partial';
  }

  return {
    mode: 'normal_due',
    paymentType: 'monthly',
    monthlyFee,
    monthsElapsed,
    expectedTotal,
    totalFee: expectedTotal,
    paidAmount,
    dueAmount,
    balance: dueAmount,
    status,
  };
}

export function computeStudentFeeSummary(student, payments = [], settings = {}) {
  const isSpoken =
    student.isSpoken !== undefined
      ? Boolean(student.isSpoken)
      : isSpokenBatch(student.batch);
  if (isSpoken) {
    return computeSpokenFeeSummary(student.totalFee, payments);
  }
  return computeNormalDueFeeSummary(
    student.monthlyFee,
    student.joiningDate,
    payments,
    settings.normalFeeCountingMode || 'calendar'
  );
}

export function computeFeeSummary(totalFeeRaw, payments = []) {
  return computeSpokenFeeSummary(totalFeeRaw, payments);
}

export function getWeekRange(refDateStr = todayDateStr()) {
  const safeDate = isValidDateStr(refDateStr) ? refDateStr : todayDateStr();
  const [y, m, d] = safeDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(Date.UTC(y, m - 1, d + diffToMon));
  const end = new Date(Date.UTC(y, m - 1, d + diffToMon + 6));
  return {
    start: formatUtcDateStr(start),
    end: formatUtcDateStr(end),
  };
}

export function getMonthPrefix(refDateStr = todayDateStr()) {
  return refDateStr.slice(0, 7);
}

export function getLeaveRecord(holidays = [], date, batch) {
  if (!date) return null;
  const specific = holidays.find((h) => h.date === date && h.batch === batch);
  if (specific) return specific;
  return holidays.find((h) => h.date === date && h.batch === 'ALL') || null;
}

export function isLeaveDay(holidays = [], date, batch) {
  return Boolean(getLeaveRecord(holidays, date, batch));
}

export function filterCountedAttendance(records = [], holidays = [], fallbackBatch = '') {
  if (!holidays || holidays.length === 0) return records;
  return records.filter(
    (rec) => !isLeaveDay(holidays, rec.date, rec.batch || fallbackBatch)
  );
}

export function computeAttendanceStats(records = [], holidays = [], fallbackBatch = '') {
  const counted = filterCountedAttendance(records, holidays, fallbackBatch);
  const present = counted.filter((r) => r.status === 'P').length;
  const late = counted.filter((r) => r.status === 'L').length;
  const absent = counted.filter((r) => r.status === 'A').length;
  const total = counted.length;
  const percentage = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
  return { present, late, absent, total, percentage };
}
