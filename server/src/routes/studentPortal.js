import express from 'express';
import {
  calculateAge,
  computeAttendanceStats,
  computeStudentFeeSummary,
  filterCountedAttendance,
  getLeaveRecord,
  getMonthPrefix,
  getWeekRange,
  todayDateStr,
} from '../utils/validation.js';

const STUDENT_CACHE_TTL_MS = 60_000;

function buildStudentPayload(store, studentId, monthOverride) {
  const spoken = store.Students_Spoken.find((s) => s.studentId === studentId);
  const normal = store.Students_Normal.find((s) => s.studentId === studentId);

  const raw = spoken || (normal ? { ...normal, batch: 'Normal Tuition' } : null);
  if (!raw || raw.status === 'Removed') {
    return null;
  }

  const isSpoken = Boolean(spoken);
  const { passwordHash: _ph, phone: _phone, ...safeStudent } = raw;

  if (raw.status === 'Suspended') {
    return {
      suspended: true,
      student: {
        studentId: safeStudent.studentId,
        fullName: safeStudent.fullName,
        batch: safeStudent.batch,
        isSpoken,
        status: 'Suspended',
        photoUrl: safeStudent.photoUrl || '',
      },
      stopMessage:
        'Your access has been stopped due to discipline rules. Please contact Kalai Tuition Center.',
      centerContactPhone: store.Settings.centerContactPhone || '',
    };
  }

  const today = todayDateStr();
  const week = getWeekRange(today);
  const month =
    monthOverride && /^\d{4}-\d{2}$/.test(monthOverride)
      ? monthOverride
      : getMonthPrefix(today);

  // Attendance (Leave / Holiday days excluded from total & %)
  const holidays = store.Holidays || [];
  const todayLeave = getLeaveRecord(holidays, today, safeStudent.batch);
  const rawAttRecords = store.Attendance.filter((a) => a.studentId === studentId).sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const attRecords = filterCountedAttendance(rawAttRecords, holidays, safeStudent.batch);
  const todayRec = todayLeave ? null : attRecords.find((a) => a.date === today);
  const monthRecs = attRecords.filter((a) => a.date.startsWith(month));

  const allStats = computeAttendanceStats(attRecords, holidays, safeStudent.batch);
  const monthStats = computeAttendanceStats(monthRecs, holidays, safeStudent.batch);
  const monthLeaveDays = holidays
    .filter(
      (h) =>
        h.date.startsWith(month) &&
        (h.batch === safeStudent.batch || h.batch === 'ALL')
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((h) => ({ date: h.date, reason: h.reason || 'Holiday / Leave' }));

  const attendanceSummary = {
    todayStatus: todayLeave ? 'LEAVE' : todayRec?.status || null,
    todayLeaveReason: todayLeave?.reason || '',
    present: allStats.present,
    late: allStats.late,
    absent: allStats.absent,
    total: allStats.total,
    percentage: allStats.percentage,
    month,
    monthPresent: monthStats.present,
    monthLate: monthStats.late,
    monthAbsent: monthStats.absent,
    monthTotal: monthStats.total,
    monthPercentage: monthStats.percentage,
    monthLeaveDays,
    monthDays: monthRecs
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((a) => ({ date: a.date, status: a.status })),
  };

  // Fees (Spoken = Collected/Not Collected, Normal = monthly due)
  const payments = store.Fees.filter((f) => f.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ receiptNo, amount, date, mode, note }) => ({
      receiptNo,
      amount,
      date,
      mode,
      note,
    }));
  const feeSummary = computeStudentFeeSummary(
    { ...safeStudent, isSpoken },
    payments,
    store.Settings
  );

  // Points & Own Weekly Batch Rank (Spoken only — never exposes other students!)
  let pointsSummary = null;
  if (isSpoken) {
    const stuPoints = store.Points.filter((p) => p.studentId === studentId).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const sumPts = (type, pred) =>
      stuPoints
        .filter((p) => p.type === type && pred(p))
        .reduce((acc, p) => acc + Number(p.value || 0), 0);

    const batchStudents = store.Students_Spoken.filter(
      (s) => s.status === 'Active' && s.batch === safeStudent.batch
    );
    const batchScores = batchStudents
      .map((bs) => {
        const weekPts = store.Points.filter(
          (p) =>
            p.studentId === bs.studentId &&
            p.date >= week.start &&
            p.date <= week.end
        );
        const performance = weekPts
          .filter((p) => p.type === 'performance')
          .reduce((acc, p) => acc + Number(p.value || 0), 0);
        const total = weekPts.reduce((acc, p) => acc + Number(p.value || 0), 0);
        return { studentId: bs.studentId, performance, total };
      })
      .sort((a, b) => b.total - a.total || b.performance - a.performance);
    const myRankIdx = batchScores.findIndex((b) => b.studentId === studentId);
    const weeklyBatchRank = myRankIdx !== -1 ? myRankIdx + 1 : null;

    pointsSummary = {
      weeklyBatchRank,
      batchSize: batchScores.length,
      performance: {
        today: sumPts('performance', (p) => p.date === today),
        week: sumPts(
          'performance',
          (p) => p.date >= week.start && p.date <= week.end
        ),
        month: sumPts('performance', (p) => p.date.startsWith(month)),
        overall: sumPts('performance', () => true),
      },
      discipline: {
        today: sumPts('discipline', (p) => p.date === today),
        week: sumPts(
          'discipline',
          (p) => p.date >= week.start && p.date <= week.end
        ),
        month: sumPts('discipline', (p) => p.date.startsWith(month)),
        overall: sumPts('discipline', () => true),
      },
      entries: stuPoints.slice(0, 20).map(({ id, date, type, value, reason }) => ({
        id,
        date,
        type,
        value,
        reason,
      })),
    };
  }

  // Black Marks (respects Super Admin visibility toggle)
  const showBlackMarks = store.Settings.showBlackMarksToStudents !== false;
  const allBm = store.BlackMarks.filter((b) => b.studentId === studentId).sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const activeBlackMarksCount = allBm.filter((b) => !b.revoked).length;
  const blackMarks = showBlackMarks
    ? allBm.map(({ id, date, reason, revoked, revokeReason }) => ({
        id,
        date,
        reason,
        revoked,
        revokeReason,
      }))
    : [];

  // Weekly Tests (Spoken only — own marks, rank, and class average)
  const testMap = new Map(store.Tests.map((t) => [t.testId, t]));
  const activeBatchIds = new Map();
  for (const s of store.Students_Spoken) {
    if (s.status !== 'Removed') {
      if (!activeBatchIds.has(s.batch)) activeBatchIds.set(s.batch, new Set());
      activeBatchIds.get(s.batch).add(s.studentId);
    }
  }
  const weeklyTests = isSpoken
    ? store.TestMarks.filter((m) => m.studentId === studentId)
        .map((m) => {
          const test = testMap.get(m.testId);
          if (!test || test.batch !== safeStudent.batch) return null;
          const validIds = activeBatchIds.get(test.batch) || new Set();
          const allMarksForTest = store.TestMarks.filter(
            (x) => x.testId === test.testId && validIds.has(x.studentId)
          );
          const numericAll = allMarksForTest
            .filter((x) => x.marks !== 'AB' && x.marks !== null && x.marks !== '')
            .map((x) => Number(x.marks))
            .filter((n) => Number.isFinite(n))
            .sort((a, b) => b - a);
          const classAverage =
            numericAll.length > 0
              ? Math.round(
                  (numericAll.reduce((a, b) => a + b, 0) / numericAll.length) * 10
                ) / 10
              : 0;
          const isAbsent = m.marks === 'AB';
          const parsedScore =
            !isAbsent && m.marks !== null && m.marks !== '' ? Number(m.marks) : null;
          const score = Number.isFinite(parsedScore) ? parsedScore : null;
          const rank = score !== null ? numericAll.indexOf(score) + 1 : null;
          return {
            testId: test.testId,
            name: test.name,
            date: test.date,
            maxMarks: test.maxMarks,
            marks: m.marks,
            percentage:
              score !== null && test.maxMarks > 0
                ? Math.round((score / test.maxMarks) * 1000) / 10
                : null,
            rank: rank && rank > 0 ? rank : null,
            classAverage,
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  // Clean Tuition Notices (Holidays / Upcoming Tests / Leave Today)
  const notices = [];
  if (todayLeave) {
    notices.push({
      id: `leave-${today}`,
      title: `Holiday Today: ${todayLeave.reason || 'Center Leave'}`,
      date: today,
      body: 'Not counted in attendance total days or percentage.',
    });
  }
  for (const hol of holidays
    .filter((h) => h.date > today && (h.batch === safeStudent.batch || h.batch === 'ALL'))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 2)) {
    notices.push({
      id: `hol-${hol.id || hol.date}`,
      title: `Upcoming Holiday: ${hol.reason || 'Leave'}`,
      date: hol.date,
      body: 'Scheduled leave (excluded from attendance %).',
    });
  }

  return {
    suspended: false,
    student: {
      ...safeStudent,
      isSpoken,
      age: safeStudent.dob ? calculateAge(safeStudent.dob) : null,
    },
    todayAttendance: {
      date: today,
      status: todayLeave ? 'LEAVE' : todayRec?.status || null,
      leaveReason: todayLeave?.reason || '',
    },
    attendanceSummary,
    feeSummary,
    payments,
    pointsSummary,
    showBlackMarksToStudents: showBlackMarks,
    blackMarks,
    activeBlackMarks: showBlackMarks ? activeBlackMarksCount : 0,
    settings: {
      blackMarkWarnAt: store.Settings.blackMarkWarnAt,
      blackMarkAlertAt: store.Settings.blackMarkAlertAt,
      blackMarkSuspendAbove: store.Settings.blackMarkSuspendAbove,
      academicYear: store.Settings.academicYear,
      centerContactPhone: store.Settings.centerContactPhone || '',
    },
    weeklyTests,
    notices,
  };
}

export function createStudentPortalRouter({ db, requireAuth, requireStudent }) {
  const router = express.Router();
  router.use(requireAuth, requireStudent);

  // 60s per-student summary cache, automatically invalidated whenever db writes occur
  const summaryCache = new Map();

  async function getCachedSummary(studentId) {
    const now = Date.now();
    const today = todayDateStr();
    const lastWrite = db.getLastWriteAt ? db.getLastWriteAt() : 0;
    const hit = summaryCache.get(studentId);
    if (hit && now - hit.ts < STUDENT_CACHE_TTL_MS && hit.ts > lastWrite && hit.date === today) {
      return hit.payload;
    }
    const store = await db.read();
    const payload = buildStudentPayload(store, studentId);
    if (payload) {
      summaryCache.set(studentId, { ts: now, date: today, payload });
    }
    return payload;
  }

  const handleSummary = async (req, res, next) => {
    try {
      const payload = await getCachedSummary(req.user.id);
      if (!payload) {
        return res.status(404).json({ error: 'Student record not found' });
      }
      return res.json(payload);
    } catch (err) {
      next(err);
    }
  };

  router.get('/summary', handleSummary);
  router.get('/dashboard', handleSummary);

  router.get('/attendance', async (req, res, next) => {
    try {
      const studentId = req.user.id;
      const month = /^\d{4}-\d{2}$/.test(String(req.query.month || ''))
        ? String(req.query.month)
        : todayDateStr().slice(0, 7);

      const store = await db.read();
      const payload = buildStudentPayload(store, studentId, month);
      if (!payload) {
        return res.status(404).json({ error: 'Student record not found' });
      }
      if (payload.suspended) {
        return res.status(403).json({
          error: payload.stopMessage,
          suspended: true,
          centerContactPhone: payload.centerContactPhone,
        });
      }

      return res.json({
        month,
        days: payload.attendanceSummary.monthDays,
        leaveDays: payload.attendanceSummary.monthLeaveDays,
        summary: {
          present: payload.attendanceSummary.monthPresent,
          absent: payload.attendanceSummary.monthAbsent,
          late: payload.attendanceSummary.monthLate,
          total: payload.attendanceSummary.monthTotal,
          percentage: payload.attendanceSummary.monthPercentage,
        },
        overall: {
          present: payload.attendanceSummary.present,
          absent: payload.attendanceSummary.absent,
          late: payload.attendanceSummary.late,
          total: payload.attendanceSummary.total,
          percentage: payload.attendanceSummary.percentage,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/points', async (req, res, next) => {
    try {
      const payload = await getCachedSummary(req.user.id);
      if (!payload) return res.status(404).json({ error: 'Student record not found' });
      if (payload.suspended) {
        return res.status(403).json({ error: payload.stopMessage, suspended: true });
      }
      return res.json({
        pointsSummary: payload.pointsSummary,
        showBlackMarksToStudents: payload.showBlackMarksToStudents,
        blackMarks: payload.blackMarks,
        activeBlackMarks: payload.activeBlackMarks,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tests', async (req, res, next) => {
    try {
      const payload = await getCachedSummary(req.user.id);
      if (!payload) return res.status(404).json({ error: 'Student record not found' });
      if (payload.suspended) {
        return res.status(403).json({ error: payload.stopMessage, suspended: true });
      }
      return res.json({ weeklyTests: payload.weeklyTests });
    } catch (err) {
      next(err);
    }
  });

  router.get('/fees', async (req, res, next) => {
    try {
      const payload = await getCachedSummary(req.user.id);
      if (!payload) return res.status(404).json({ error: 'Student record not found' });
      if (payload.suspended) {
        return res.status(403).json({ error: payload.stopMessage, suspended: true });
      }
      return res.json({
        feeSummary: payload.feeSummary,
        payments: payload.payments,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', (_req, res) => {
    return res.status(403).json({
      error: 'Only Super Admin can change passwords. Contact Kalai Tuition Center.',
    });
  });

  return router;
}
