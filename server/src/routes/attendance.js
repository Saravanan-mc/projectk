import express from 'express';
import {
  ALL_BATCHES,
  ATTENDANCE_STATUSES,
  computeAttendanceStats,
  filterCountedAttendance,
  getLeaveRecord,
  isLeaveDay,
  isValidBatch,
  isValidDateStr,
  normalizeStandard,
  todayDateStr,
} from '../utils/validation.js';

function getStudentsForBatch(store, batch) {
  if (batch === 'Normal Tuition') {
    return store.Students_Normal.filter((s) => s.status !== 'Removed').map((s) => ({
      ...s,
      batch: 'Normal Tuition',
    }));
  }
  return store.Students_Spoken.filter(
    (s) => s.status !== 'Removed' && s.batch === batch
  );
}

export function createAttendanceRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireAnyAdmin);

  router.get('/', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || '').trim();
      const date = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();

      if (!isValidBatch(batch)) {
        return res.status(400).json({ error: 'Valid batch is required' });
      }

      const store = await db.read();
      const today = todayDateStr();
      const allowPast = Boolean(store.Settings.allowNormalAdminPastAttendance);
      const canEdit =
        req.user.role === 'super_admin' || date === today || allowPast;

      const leaveRecord = getLeaveRecord(store.Holidays || [], date, batch);
      const leaveDay = Boolean(leaveRecord);

      const students = getStudentsForBatch(store, batch).sort((a, b) =>
        a.fullName.localeCompare(b.fullName)
      );

      const attMap = new Map(
        store.Attendance.filter((a) => a.date === date && a.batch === batch).map((a) => [
          a.studentId,
          a,
        ])
      );

      const isSuperAdmin = req.user.role === 'super_admin';
      const rows = students.map((s) => {
        const rec = leaveDay ? null : attMap.get(s.studentId);
        const base = {
          studentId: s.studentId,
          fullName: s.fullName,
          batch,
          standard: normalizeStandard(s.standard),
          studentStatus: s.status,
          attendanceStatus: rec?.status || null,
          markedBy: rec?.markedBy || null,
          markedAt: rec?.markedAt || null,
        };
        if (isSuperAdmin) {
          base.phone = s.phone || '';
          base.photoUrl = s.photoUrl || '';
        }
        return base;
      });

      const alreadySubmitted = !leaveDay && rows.some((r) => r.attendanceStatus !== null);

      return res.json({
        batch,
        date,
        today,
        canEdit,
        isLeaveDay: leaveDay,
        leaveInfo: leaveRecord
          ? {
              id: leaveRecord.id,
              batch: leaveRecord.batch,
              reason: leaveRecord.reason || 'Holiday / Day Leave',
              markedBy: leaveRecord.markedBy,
            }
          : null,
        alreadySubmitted,
        students: rows,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const batch = String(req.body?.batch || '').trim();
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const records = Array.isArray(req.body?.records) ? req.body.records : [];

      if (!isValidBatch(batch)) {
        return res.status(400).json({ error: 'Valid batch is required' });
      }
      if (records.length === 0) {
        return res.status(400).json({ error: 'Attendance records are required' });
      }

      const today = todayDateStr();
      const storeSnapshot = await db.read();
      if (
        req.user.role !== 'super_admin' &&
        date !== today &&
        !storeSnapshot.Settings.allowNormalAdminPastAttendance
      ) {
        return res.status(403).json({
          error: "Forbidden: Normal Admin can only mark today's attendance",
        });
      }

      if (isLeaveDay(storeSnapshot.Holidays || [], date, batch)) {
        return res.status(400).json({
          error: 'This date is marked as a Leave / Holiday and is not counted. Cancel leave first to take attendance.',
        });
      }

      const result = await db.transact((draft) => {
        const batchStudents = getStudentsForBatch(draft, batch);
        const activeStudentIds = new Set(
          batchStudents.filter((s) => s.status === 'Active').map((s) => s.studentId)
        );

        const nowIso = new Date().toISOString();
        const existingIndex = new Map();
        draft.Attendance.forEach((a, idx) => {
          existingIndex.set(`${a.date}::${a.studentId}`, idx);
        });

        let savedCount = 0;
        let skippedSuspended = 0;
        const counts = { P: 0, A: 0, L: 0 };

        for (const item of records) {
          const studentId = String(item?.studentId || '').trim();
          const status = String(item?.status || '').trim().toUpperCase();
          if (!studentId || !ATTENDANCE_STATUSES.includes(status)) continue;

          if (!activeStudentIds.has(studentId)) {
            skippedSuspended += 1;
            continue;
          }

          const key = `${date}::${studentId}`;
          const row = {
            date,
            batch,
            studentId,
            status,
            markedBy: req.user.username,
            markedAt: nowIso,
          };

          if (existingIndex.has(key)) {
            draft.Attendance[existingIndex.get(key)] = row;
          } else {
            existingIndex.set(key, draft.Attendance.length);
            draft.Attendance.push(row);
          }

          savedCount += 1;
          counts[status] += 1;
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ATTENDANCE_SAVED',
          target: `${batch} (${date})`,
          details: `Saved ${savedCount} (P:${counts.P}, A:${counts.A}, L:${counts.L})`,
        });

        return { savedCount, skippedSuspended, counts };
      });

      return res.json({
        ok: true,
        batch,
        date,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  });

  // Mark a day as Leave / Holiday (not counted in attendance totals or %)
  router.post('/leave', async (req, res, next) => {
    try {
      const applyAll = Boolean(req.body?.applyToAllBatches);
      const batch = applyAll ? 'ALL' : String(req.body?.batch || '').trim();
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const reason = String(req.body?.reason || 'Holiday / Day Leave').trim();

      if (!applyAll && !isValidBatch(batch)) {
        return res.status(400).json({ error: 'Valid batch is required' });
      }

      const today = todayDateStr();
      const snapshot = await db.read();
      if (
        req.user.role !== 'super_admin' &&
        date !== today &&
        !snapshot.Settings.allowNormalAdminPastAttendance
      ) {
        return res.status(403).json({
          error: "Forbidden: Normal Admin can only mark today's date as leave",
        });
      }

      const result = await db.transact((draft) => {
        draft.Holidays = draft.Holidays || [];
        const existingIdx = draft.Holidays.findIndex(
          (h) => h.date === date && h.batch === batch
        );
        const record = {
          id: existingIdx !== -1 ? draft.Holidays[existingIdx].id : `HOL-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          date,
          batch,
          reason,
          markedBy: req.user.username,
          createdAt: new Date().toISOString(),
        };

        if (existingIdx !== -1) {
          draft.Holidays[existingIdx] = record;
        } else {
          draft.Holidays.push(record);
        }

        // Remove any attendance rows on this leave date so it is never counted
        const beforeAtt = draft.Attendance.length;
        draft.Attendance = draft.Attendance.filter((a) => {
          if (a.date !== date) return true;
          if (batch === 'ALL') return false;
          return a.batch !== batch;
        });
        const clearedAttendance = beforeAtt - draft.Attendance.length;

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ATTENDANCE_LEAVE_MARKED',
          target: `${batch} (${date})`,
          details: `${reason} (cleared ${clearedAttendance} attendance rows)`,
        });

        return { leave: record, clearedAttendance };
      });

      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  // Cancel / remove a Leave Day
  router.delete('/leave', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || '').trim();
      const date = String(req.query.date || '').trim();
      if ((!isValidBatch(batch) && batch !== 'ALL') || !isValidDateStr(date)) {
        return res.status(400).json({ error: 'Valid batch and date (YYYY-MM-DD) are required' });
      }

      const today = todayDateStr();
      const snapshot = await db.read();
      if (
        req.user.role !== 'super_admin' &&
        date !== today &&
        !snapshot.Settings.allowNormalAdminPastAttendance
      ) {
        return res.status(403).json({
          error: "Forbidden: Normal Admin can only cancel today's leave",
        });
      }

      const removedCount = await db.transact((draft) => {
        draft.Holidays = draft.Holidays || [];
        const before = draft.Holidays.length;
        const nextHolidays = [];
        for (const h of draft.Holidays) {
          if (h.date !== date) {
            nextHolidays.push(h);
            continue;
          }
          if (batch === 'ALL') continue;
          if (h.batch === batch) continue;
          if (h.batch === 'ALL') {
            // Split ALL-batch holiday into individual batch leaves for the remaining batches
            for (const otherBatch of ALL_BATCHES) {
              if (otherBatch !== batch) {
                nextHolidays.push({
                  ...h,
                  id: `HOL-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                  batch: otherBatch,
                });
              }
            }
            continue;
          }
          nextHolidays.push(h);
        }
        draft.Holidays = nextHolidays;
        const removed = Math.max(0, before - nextHolidays.length || (before > 0 ? 1 : 0));
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ATTENDANCE_LEAVE_REMOVED',
          target: `${batch} (${date})`,
          details: `Cancelled ${removed} leave record(s)`,
        });
        return removed;
      });

      return res.json({ ok: true, removedCount });
    } catch (err) {
      next(err);
    }
  });

  router.get('/calendar', async (req, res, next) => {
    try {
      const studentId = String(req.query.studentId || '').trim();
      const month = String(req.query.month || todayDateStr().slice(0, 7)).trim();
      if (!studentId || !/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({ error: 'studentId and month (YYYY-MM) are required' });
      }

      const store = await db.read();
      const spoken = store.Students_Spoken.find((s) => s.studentId === studentId);
      const normal = store.Students_Normal.find((s) => s.studentId === studentId);
      const student = spoken || (normal ? { ...normal, batch: 'Normal Tuition' } : null);

      if (!student || student.status === 'Removed') {
        return res.status(404).json({ error: 'Student not found' });
      }

      const holidays = store.Holidays || [];
      const rawDays = store.Attendance.filter(
        (a) => a.studentId === studentId && a.date.startsWith(month)
      );
      const days = filterCountedAttendance(rawDays, holidays, student.batch)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => ({ date: a.date, status: a.status, markedBy: a.markedBy }));

      const leaveDays = holidays
        .filter(
          (h) =>
            h.date.startsWith(month) &&
            (h.batch === student.batch || h.batch === 'ALL')
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((h) => ({ date: h.date, reason: h.reason || 'Leave / Holiday' }));

      const summary = computeAttendanceStats(days, holidays, student.batch);

      return res.json({
        studentId: student.studentId,
        fullName: student.fullName,
        batch: student.batch,
        month,
        days,
        leaveDays,
        summary,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/batch-stats', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || '').trim();
      const month = String(req.query.month || todayDateStr().slice(0, 7)).trim();
      if (!isValidBatch(batch) || !/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({ error: 'Valid batch and month (YYYY-MM) are required' });
      }

      const store = await db.read();
      const holidays = store.Holidays || [];
      const students = getStudentsForBatch(store, batch);
      const validIds = new Set(students.map((s) => s.studentId));
      const records = filterCountedAttendance(
        store.Attendance.filter(
          (a) => a.batch === batch && a.date.startsWith(month) && validIds.has(a.studentId)
        ),
        holidays,
        batch
      );

      const leaveDays = holidays
        .filter((h) => h.date.startsWith(month) && (h.batch === batch || h.batch === 'ALL'))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((h) => ({ date: h.date, reason: h.reason || 'Leave / Holiday' }));

      const perStudent = students.map((s) => {
        const stuRecs = records.filter((r) => r.studentId === s.studentId);
        const stats = computeAttendanceStats(stuRecs, holidays, batch);
        return {
          studentId: s.studentId,
          fullName: s.fullName,
          standard: normalizeStandard(s.standard),
          status: s.status,
          ...stats,
        };
      });

      const batchStats = computeAttendanceStats(records, holidays, batch);

      const byDateMap = new Map();
      for (const r of records) {
        if (!byDateMap.has(r.date)) {
          byDateMap.set(r.date, { date: r.date, P: 0, A: 0, L: 0, total: 0 });
        }
        const entry = byDateMap.get(r.date);
        if (entry[r.status] !== undefined) {
          entry[r.status] += 1;
          entry.total += 1;
        }
      }

      return res.json({
        batch,
        month,
        batchPercentage: batchStats.percentage,
        leaveDays,
        dailyTrend: Array.from(byDateMap.values()).sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
        students: perStudent.sort((a, b) => a.fullName.localeCompare(b.fullName)),
      });
    } catch (err) {
      next(err);
    }
  });

  // Super Admin ONLY: delete single student attendance or clear a batch+date
  router.delete('/', requireSuperAdmin, async (req, res, next) => {
    try {
      const batch = String(req.query.batch || '').trim();
      const date = String(req.query.date || '').trim();
      const studentId = String(req.query.studentId || '').trim();

      if (!isValidBatch(batch) || !isValidDateStr(date)) {
        return res.status(400).json({ error: 'Valid batch and date (YYYY-MM-DD) are required' });
      }

      const deletedCount = await db.transact((draft) => {
        const before = draft.Attendance.length;
        draft.Attendance = draft.Attendance.filter((a) => {
          if (a.batch !== batch || a.date !== date) return true;
          if (studentId) return a.studentId !== studentId;
          return false;
        });
        const removed = before - draft.Attendance.length;
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'ATTENDANCE_DELETED',
          target: studentId ? `${studentId} (${date})` : `${batch} (${date})`,
          details: `Removed ${removed} attendance record(s)`,
        });
        return removed;
      });

      return res.json({ ok: true, deletedCount });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
