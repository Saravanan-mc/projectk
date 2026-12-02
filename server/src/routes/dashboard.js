import express from 'express';
import {
  ALL_BATCHES,
  computeAttendanceStats,
  computeNormalDueFeeSummary,
  computeStudentFeeSummary,
  getLeaveRecord,
  getMonthPrefix,
  getWeekRange,
  isSpokenBatch,
  isValidBatch,
  isValidDateStr,
  todayDateStr,
} from '../utils/validation.js';

const BATCH_META = {
  Reading: {
    type: 'Spoken English',
    focus: 'All essentials of reading',
  },
  Spoken: {
    type: 'Spoken English',
    focus: 'Grammar essentials, confidence & speaking',
  },
  Advance: {
    type: 'Spoken English',
    focus: 'Daily-life, activity-based spoken practice',
  },
  'Normal Tuition': {
    type: 'School subjects',
    focus: 'Regular tuition & attendance',
  },
};

export function createDashboardRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }) {
  const router = express.Router();

  router.get('/summary', requireAuth, requireAnyAdmin, async (req, res, next) => {
    try {
      const date = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();
      const store = await db.read();

      const allStudents = [
        ...store.Students_Spoken.map((s) => ({ ...s, isSpoken: true })),
        ...store.Students_Normal.map((s) => ({ ...s, batch: 'Normal Tuition', isSpoken: false })),
      ].filter((s) => s.status !== 'Removed');

      const todayRecords = store.Attendance.filter((a) => a.date === date);
      const attendanceByKey = new Map(
        todayRecords.map((a) => [`${a.batch}::${a.studentId}`, a])
      );

      const batches = ALL_BATCHES.map((batchName) => {
        const students = allStudents.filter((s) => s.batch === batchName);
        const activeStudents = students.filter((s) => s.status === 'Active');
        const suspendedCount = students.filter((s) => s.status === 'Suspended').length;
        const leaveRec = getLeaveRecord(store.Holidays || [], date, batchName);

        let presentToday = 0;
        let absentToday = 0;
        let lateToday = 0;

        if (!leaveRec) {
          for (const s of activeStudents) {
            const rec = attendanceByKey.get(`${batchName}::${s.studentId}`);
            if (rec?.status === 'P') presentToday += 1;
            else if (rec?.status === 'A') absentToday += 1;
            else if (rec?.status === 'L') lateToday += 1;
          }
        }

        return {
          batch: batchName,
          type: BATCH_META[batchName].type,
          focus: BATCH_META[batchName].focus,
          totalStudents: students.length,
          activeStudents: activeStudents.length,
          suspendedCount,
          presentToday,
          absentToday,
          lateToday,
          markedToday: presentToday + absentToday + lateToday,
          isLeaveToday: Boolean(leaveRec),
          leaveReason: leaveRec?.reason || '',
        };
      });

      // Strictly return attendance-only summary for Normal Admin
      if (req.user.role !== 'super_admin') {
        return res.json({ date, batches });
      }

      // Super Admin summary tiles
      const feesByStudent = new Map();
      for (const f of store.Fees) {
        if (!feesByStudent.has(f.studentId)) feesByStudent.set(f.studentId, []);
        feesByStudent.get(f.studentId).push(f);
      }

      let feesDueCount = 0;
      let totalDueBalance = 0;
      for (const s of store.Students_Normal) {
        if (s.status === 'Removed') continue;
        const summary = computeNormalDueFeeSummary(
          s.monthlyFee,
          s.joiningDate,
          feesByStudent.get(s.studentId) || [],
          store.Settings.normalFeeCountingMode || 'calendar'
        );
        if (summary.dueAmount > 0) {
          feesDueCount += 1;
          totalDueBalance += summary.dueAmount;
        }
      }

      const activeMarksByStudent = new Map();
      for (const bm of store.BlackMarks) {
        if (bm.revoked) continue;
        activeMarksByStudent.set(bm.studentId, (activeMarksByStudent.get(bm.studentId) || 0) + 1);
      }

      const warnAt = Number(store.Settings.blackMarkWarnAt ?? 3);
      let blackMarkedWarningCount = 0;
      for (const s of allStudents) {
        if ((activeMarksByStudent.get(s.studentId) || 0) >= warnAt || s.status === 'Suspended') {
          blackMarkedWarningCount += 1;
        }
      }

      const suspendedCount = allStudents.filter((s) => s.status === 'Suspended').length;
      const normalAdminsCount = store.Users.filter(
        (u) => u.role === 'normal_admin' && u.active
      ).length;

      return res.json({
        date,
        batches,
        tiles: {
          feesDueCount,
          totalDueBalance,
          feesPendingCount: feesDueCount,
          totalPendingBalance: totalDueBalance,
          weeklyTestsCount: store.Tests.length,
          blackMarkedWarningCount,
          suspendedCount,
          normalAdminsCount,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Dedicated Batch Dashboard for Reading / Spoken / Advance / Normal Tuition (Super Admin ONLY)
  router.get(
    '/batch/:batch',
    requireAuth,
    requireAnyAdmin,
    requireSuperAdmin,
    async (req, res, next) => {
      try {
        const batchName = String(req.params.batch || '').trim();
        if (!isValidBatch(batchName)) {
          return res.status(400).json({ error: 'Valid batch is required' });
        }

        const date = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();
        const month = getMonthPrefix(date);
        const week = getWeekRange(date);
        const store = await db.read();
        const isSpoken = isSpokenBatch(batchName);

        const batchStudents = (
          isSpoken
            ? store.Students_Spoken.filter(
                (s) => s.status !== 'Removed' && s.batch === batchName
              ).map((s) => ({ ...s, isSpoken: true }))
            : store.Students_Normal.filter((s) => s.status !== 'Removed').map((s) => ({
                ...s,
                batch: 'Normal Tuition',
                isSpoken: false,
              }))
        ).sort((a, b) => a.fullName.localeCompare(b.fullName));

        const activeStudents = batchStudents.filter((s) => s.status === 'Active');
        const suspendedCount = batchStudents.filter((s) => s.status === 'Suspended').length;
        const holidays = store.Holidays || [];
        const leaveRec = getLeaveRecord(holidays, date, batchName);

        const todayAttMap = new Map(
          leaveRec
            ? []
            : store.Attendance.filter((a) => a.date === date && a.batch === batchName).map((a) => [
                a.studentId,
                a.status,
              ])
        );

        let presentToday = 0;
        let absentToday = 0;
        let lateToday = 0;
        for (const s of activeStudents) {
          const st = todayAttMap.get(s.studentId);
          if (st === 'P') presentToday += 1;
          else if (st === 'A') absentToday += 1;
          else if (st === 'L') lateToday += 1;
        }

        const monthRecs = store.Attendance.filter(
          (a) => a.batch === batchName && a.date.startsWith(month)
        );
        const monthStats = computeAttendanceStats(monthRecs, holidays, batchName);
        const monthlyAttendancePct = monthStats.percentage;

        const feesByStudent = new Map();
        for (const f of store.Fees) {
          if (!feesByStudent.has(f.studentId)) feesByStudent.set(f.studentId, []);
          feesByStudent.get(f.studentId).push(f);
        }

        const activeBmCounts = new Map();
        for (const bm of store.BlackMarks) {
          if (!bm.revoked) {
            activeBmCounts.set(bm.studentId, (activeBmCounts.get(bm.studentId) || 0) + 1);
          }
        }

        const warnAt = Number(store.Settings.blackMarkWarnAt ?? 3);
        let flaggedCount = 0;
        let collectedCount = 0;
        let notCollectedCount = 0;
        let totalCollectedAmount = 0;
        let dueStudentsCount = 0;
        let totalDueAmount = 0;

        const students = batchStudents.map((s) => {
          const { passwordHash: _ph, ...safe } = s;
          const payments = feesByStudent.get(s.studentId) || [];
          const feeSummary = computeStudentFeeSummary(s, payments, store.Settings);
          const activeBlackMarks = activeBmCounts.get(s.studentId) || 0;

          if (activeBlackMarks >= warnAt || s.status === 'Suspended') {
            flaggedCount += 1;
          }

          if (isSpoken) {
            if (feeSummary.status === 'Collected') collectedCount += 1;
            else notCollectedCount += 1;
            totalCollectedAmount += feeSummary.paidAmount;
          } else {
            totalCollectedAmount += feeSummary.paidAmount;
            if (feeSummary.dueAmount > 0) {
              dueStudentsCount += 1;
              totalDueAmount += feeSummary.dueAmount;
            }
          }

          const stuAtt = store.Attendance.filter((a) => a.studentId === s.studentId);
          const stuStats = computeAttendanceStats(stuAtt, holidays, batchName);
          const attendancePercentage = stuStats.percentage;

          return {
            ...safe,
            todayStatus: todayAttMap.get(s.studentId) || null,
            feeSummary,
            activeBlackMarks,
            attendancePercentage,
          };
        });

        let topPoints = [];
        let starOfTheWeek = null;
        let recentTests = [];

        if (isSpoken) {
          topPoints = activeStudents
            .map((s) => {
              const pts = store.Points.filter(
                (p) =>
                  p.studentId === s.studentId &&
                  p.date >= week.start &&
                  p.date <= week.end
              );
              const performance = pts
                .filter((p) => p.type === 'performance')
                .reduce((acc, p) => acc + Number(p.value || 0), 0);
              const discipline = pts
                .filter((p) => p.type === 'discipline')
                .reduce((acc, p) => acc + Number(p.value || 0), 0);
              return {
                studentId: s.studentId,
                fullName: s.fullName,
                performance,
                discipline,
                total: performance + discipline,
              };
            })
            .sort((a, b) => b.total - a.total || b.performance - a.performance)
            .slice(0, 3);

          if (topPoints.length > 0 && topPoints[0].total > 0) {
            starOfTheWeek = topPoints[0];
          }

          recentTests = store.Tests.filter((t) => t.batch === batchName)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 3)
            .map((t) => {
              const validIds = new Set(batchStudents.map((s) => s.studentId));
              const marks = store.TestMarks.filter(
                (m) => m.testId === t.testId && validIds.has(m.studentId)
              );
              const numeric = marks
                .filter((m) => m.marks !== 'AB' && m.marks !== null && m.marks !== '')
                .map((m) => Number(m.marks))
                .filter((n) => Number.isFinite(n));
              const average =
                numeric.length > 0
                  ? Math.round(
                      (numeric.reduce((a, b) => a + b, 0) / numeric.length) * 10
                    ) / 10
                  : 0;
              return {
                ...t,
                appeared: numeric.length,
                absent: marks.filter((m) => m.marks === 'AB').length,
                average,
              };
            });
        }

        return res.json({
          batch: batchName,
          type: BATCH_META[batchName].type,
          focus: BATCH_META[batchName].focus,
          isSpoken,
          date,
          month,
          today: {
            totalStudents: batchStudents.length,
            activeStudents: activeStudents.length,
            suspendedCount,
            presentToday,
            absentToday,
            lateToday,
            markedToday: presentToday + absentToday + lateToday,
            monthlyAttendancePct,
            isLeaveToday: Boolean(leaveRec),
            leaveReason: leaveRec?.reason || '',
          },
          feeStats: isSpoken
            ? { collectedCount, notCollectedCount, totalCollectedAmount }
            : { dueStudentsCount, totalDueAmount, totalCollectedAmount },
          flaggedCount,
          starOfTheWeek,
          topPoints,
          recentTests,
          students,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
