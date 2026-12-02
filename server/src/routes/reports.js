import express from 'express';
import {
  ALL_BATCHES,
  computeAttendanceStats,
  computeNormalDueFeeSummary,
  getLeaveRecord,
  getMonthPrefix,
  getWeekRange,
  isValidBatch,
  isValidDateStr,
  todayDateStr,
} from '../utils/validation.js';
import { toCsv } from '../utils/csv.js';

export function createReportsRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }) {
  const router = express.Router();

  // Attendance reports are allowed for all Admins (Super & Normal), privacy-filtered
  router.get('/attendance', requireAuth, requireAnyAdmin, async (req, res, next) => {
    try {
      const date = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();
      const month = /^\d{4}-\d{2}$/.test(String(req.query.month || ''))
        ? String(req.query.month)
        : date.slice(0, 7);
      const batchFilter = String(req.query.batch || 'All').trim();
      const format = String(req.query.format || 'json').toLowerCase();

      const store = await db.read();
      const allStudents = [
        ...store.Students_Spoken.map((s) => ({ ...s })),
        ...store.Students_Normal.map((s) => ({ ...s, batch: 'Normal Tuition' })),
      ].filter((s) => s.status !== 'Removed');

      const filteredStudents =
        batchFilter !== 'All' && isValidBatch(batchFilter)
          ? allStudents.filter((s) => s.batch === batchFilter)
          : allStudents;

      const holidays = store.Holidays || [];
      const dailyAttMap = new Map(
        store.Attendance.filter((a) => a.date === date).map((a) => [`${a.batch}::${a.studentId}`, a])
      );

      const batchSummary = ALL_BATCHES.map((b) => {
        const batchStus = allStudents.filter((s) => s.batch === b && s.status === 'Active');
        const leaveRec = getLeaveRecord(holidays, date, b);
        let P = 0;
        let A = 0;
        let L = 0;
        if (!leaveRec) {
          for (const s of batchStus) {
            const st = dailyAttMap.get(`${b}::${s.studentId}`)?.status;
            if (st === 'P') P += 1;
            else if (st === 'A') A += 1;
            else if (st === 'L') L += 1;
          }
        }
        const total = batchStus.length;
        const pct = total > 0 ? Math.round(((P + L) / total) * 100) : 0;
        return {
          batch: b,
          totalActive: total,
          P,
          A,
          L,
          unmarked: leaveRec ? 0 : total - (P + A + L),
          percentage: pct,
          isLeave: Boolean(leaveRec),
          leaveReason: leaveRec?.reason || '',
        };
      });

      const studentRows = filteredStudents
        .map((s) => {
          const monthRecs = store.Attendance.filter(
            (a) => a.studentId === s.studentId && a.date.startsWith(month)
          );
          const stats = computeAttendanceStats(monthRecs, holidays, s.batch);
          const leaveRec = getLeaveRecord(holidays, date, s.batch);
          const todayStatus = leaveRec
            ? 'Leave'
            : dailyAttMap.get(`${s.batch}::${s.studentId}`)?.status || 'Unmarked';
          return {
            studentId: s.studentId,
            fullName: s.fullName,
            batch: s.batch,
            studentStatus: s.status,
            todayStatus,
            monthPresent: stats.present,
            monthAbsent: stats.absent,
            monthLate: stats.late,
            monthTotalDays: stats.total,
            monthPercentage: stats.percentage,
          };
        })
        .sort((a, b) => a.batch.localeCompare(b.batch) || a.fullName.localeCompare(b.fullName));

      if (format === 'csv') {
        const csv = toCsv(
          [
            { key: 'studentId', label: 'Student ID' },
            { key: 'fullName', label: 'Name' },
            { key: 'batch', label: 'Batch' },
            { key: 'studentStatus', label: 'Status' },
            { key: 'todayStatus', label: `Daily (${date})` },
            { key: 'monthPresent', label: 'Month Present' },
            { key: 'monthAbsent', label: 'Month Absent' },
            { key: 'monthLate', label: 'Month Late' },
            { key: 'monthPercentage', label: 'Month %' },
          ],
          studentRows
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="kalai-attendance-${month}.csv"`
        );
        return res.send(csv);
      }

      return res.json({ date, month, batch: batchFilter, batchSummary, students: studentRows });
    } catch (err) {
      next(err);
    }
  });

  // All non-attendance reports are strictly Super Admin ONLY
  router.get('/fees', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const month = /^\d{4}-\d{2}$/.test(String(req.query.month || ''))
        ? String(req.query.month)
        : getMonthPrefix();
      const format = String(req.query.format || 'json').toLowerCase();
      const store = await db.read();

      const stuMap = new Map([
        ...store.Students_Spoken.map((s) => [s.studentId, s]),
        ...store.Students_Normal.map((s) => [s.studentId, { ...s, batch: 'Normal Tuition' }]),
      ]);
      const monthPayments = store.Fees.filter((f) => f.date.startsWith(month)).map((f) => ({
        ...f,
        studentName: stuMap.get(f.studentId)?.fullName || f.studentId,
        batch: stuMap.get(f.studentId)?.batch || '',
      }));

      const feesByStudent = new Map();
      for (const f of store.Fees) {
        if (!feesByStudent.has(f.studentId)) feesByStudent.set(f.studentId, []);
        feesByStudent.get(f.studentId).push(f);
      }

      const countingMode = store.Settings.normalFeeCountingMode || 'calendar';
      const pendingList = store.Students_Normal.filter((s) => s.status !== 'Removed')
        .map((s) => {
          const summary = computeNormalDueFeeSummary(
            s.monthlyFee,
            s.joiningDate,
            feesByStudent.get(s.studentId) || [],
            countingMode
          );
          return {
            studentId: s.studentId,
            fullName: s.fullName,
            batch: 'Normal Tuition',
            phone: s.phone,
            ...summary,
          };
        })
        .filter((s) => s.dueAmount > 0)
        .sort((a, b) => b.dueAmount - a.dueAmount);

      const monthTotal = monthPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const totalPending = pendingList.reduce((sum, p) => sum + p.dueAmount, 0);

      if (format === 'csv') {
        const csv = toCsv(
          [
            { key: 'studentId', label: 'Student ID' },
            { key: 'fullName', label: 'Name' },
            { key: 'batch', label: 'Batch' },
            { key: 'phone', label: 'Phone' },
            { key: 'monthlyFee', label: 'Monthly Fee' },
            { key: 'monthsElapsed', label: 'Months' },
            { key: 'expectedTotal', label: 'Expected Total' },
            { key: 'paidAmount', label: 'Paid' },
            { key: 'dueAmount', label: 'Due Amount' },
            { key: 'status', label: 'Status' },
          ],
          pendingList
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="kalai-fees-due-${month}.csv"`
        );
        return res.send(csv);
      }

      return res.json({
        month,
        monthTotal,
        monthPayments,
        totalPending,
        totalDue: totalPending,
        pendingList,
        dueList: pendingList,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tests', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const testId = String(req.query.testId || '').trim();
      const format = String(req.query.format || 'json').toLowerCase();
      const store = await db.read();

      if (format === 'csv' && testId) {
        const test = store.Tests.find((t) => t.testId === testId);
        if (!test) return res.status(404).json({ error: 'Test not found' });

        const students = store.Students_Spoken.filter(
          (s) => s.status !== 'Removed' && s.batch === test.batch
        );
        const markMap = new Map(
          store.TestMarks.filter((m) => m.testId === testId).map((m) => [m.studentId, m.marks])
        );
        const rows = students.map((s) => {
          const rawMark = markMap.get(s.studentId);
          const marks = rawMark === null || rawMark === undefined ? '' : rawMark;
          const numMark = Number(marks);
          const pct =
            marks !== '' && marks !== 'AB' && Number.isFinite(numMark) && test.maxMarks > 0
              ? `${Math.round((numMark / test.maxMarks) * 1000) / 10}%`
              : marks === 'AB'
                ? 'AB'
                : '';
          return {
            testName: test.name,
            date: test.date,
            batch: test.batch,
            studentId: s.studentId,
            fullName: s.fullName,
            marks,
            maxMarks: test.maxMarks,
            percentage: pct,
          };
        });
        const csv = toCsv(
          [
            { key: 'testName', label: 'Test' },
            { key: 'date', label: 'Date' },
            { key: 'batch', label: 'Batch' },
            { key: 'studentId', label: 'Student ID' },
            { key: 'fullName', label: 'Name' },
            { key: 'marks', label: 'Marks' },
            { key: 'maxMarks', label: 'Max Marks' },
            { key: 'percentage', label: 'Percentage' },
          ],
          rows
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="kalai-test-${testId}.csv"`
        );
        return res.send(csv);
      }

      const activeBatchStudents = new Map();
      for (const s of store.Students_Spoken) {
        if (s.status !== 'Removed') {
          if (!activeBatchStudents.has(s.batch)) activeBatchStudents.set(s.batch, new Set());
          activeBatchStudents.get(s.batch).add(s.studentId);
        }
      }

      const tests = store.Tests.map((t) => {
        const validIds = activeBatchStudents.get(t.batch) || new Set();
        const marks = store.TestMarks.filter(
          (m) => m.testId === t.testId && validIds.has(m.studentId)
        );
        const numeric = marks
          .filter((m) => m.marks !== 'AB' && m.marks !== null && m.marks !== '')
          .map((m) => Number(m.marks))
          .filter((n) => Number.isFinite(n));
        const avg =
          numeric.length > 0
            ? Math.round((numeric.reduce((a, b) => a + b, 0) / numeric.length) * 10) / 10
            : 0;
        return {
          ...t,
          appeared: numeric.length,
          absent: marks.filter((m) => m.marks === 'AB').length,
          average: avg,
        };
      }).sort((a, b) => b.date.localeCompare(a.date));

      return res.json({ tests });
    } catch (err) {
      next(err);
    }
  });

  router.get('/points', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const rawPeriod = String(req.query.period || 'month').trim().toLowerCase();
      const period = ['week', 'month', 'overall'].includes(rawPeriod) ? rawPeriod : 'month';
      const format = String(req.query.format || 'json').toLowerCase();
      const store = await db.read();
      const today = todayDateStr();
      const week = getWeekRange(today);
      const month = getMonthPrefix(today);

      const rows = store.Students_Spoken.filter((s) => s.status !== 'Removed')
        .map((s) => {
          const pts = store.Points.filter((p) => {
            if (p.studentId !== s.studentId) return false;
            if (period === 'week') return p.date >= week.start && p.date <= week.end;
            if (period === 'month') return p.date.startsWith(month);
            return true;
          });
          const performance = pts
            .filter((p) => p.type === 'performance')
            .reduce((sum, p) => sum + Number(p.value || 0), 0);
          const discipline = pts
            .filter((p) => p.type === 'discipline')
            .reduce((sum, p) => sum + Number(p.value || 0), 0);
          return {
            studentId: s.studentId,
            fullName: s.fullName,
            batch: s.batch,
            performance,
            discipline,
            total: performance + discipline,
          };
        })
        .sort((a, b) => b.total - a.total);

      if (format === 'csv') {
        const csv = toCsv(
          [
            { key: 'studentId', label: 'Student ID' },
            { key: 'fullName', label: 'Name' },
            { key: 'batch', label: 'Batch' },
            { key: 'performance', label: 'Performance Points' },
            { key: 'discipline', label: 'Discipline Points' },
            { key: 'total', label: 'Total Points' },
          ],
          rows
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="kalai-points-${period}.csv"`
        );
        return res.send(csv);
      }

      return res.json({ period, rows });
    } catch (err) {
      next(err);
    }
  });

  router.get('/blackmarks', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const format = String(req.query.format || 'json').toLowerCase();
      const store = await db.read();
      const allStudents = [
        ...store.Students_Spoken,
        ...store.Students_Normal.map((s) => ({ ...s, batch: 'Normal Tuition' })),
      ].filter((s) => s.status !== 'Removed');

      const activeCounts = new Map();
      for (const bm of store.BlackMarks) {
        if (!bm.revoked) {
          activeCounts.set(bm.studentId, (activeCounts.get(bm.studentId) || 0) + 1);
        }
      }

      const students = allStudents
        .map((s) => ({
          studentId: s.studentId,
          fullName: s.fullName,
          batch: s.batch,
          status: s.status,
          activeBlackMarks: activeCounts.get(s.studentId) || 0,
        }))
        .filter((s) => s.activeBlackMarks > 0 || s.status === 'Suspended')
        .sort((a, b) => b.activeBlackMarks - a.activeBlackMarks);

      if (format === 'csv') {
        const csv = toCsv(
          [
            { key: 'studentId', label: 'Student ID' },
            { key: 'fullName', label: 'Name' },
            { key: 'batch', label: 'Batch' },
            { key: 'status', label: 'Account Status' },
            { key: 'activeBlackMarks', label: 'Active Black Marks' },
          ],
          students
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="kalai-blackmarks.csv"'
        );
        return res.send(csv);
      }

      return res.json({ students });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
