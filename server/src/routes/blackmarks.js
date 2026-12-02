import express from 'express';
import { isValidDateStr, todayDateStr } from '../utils/validation.js';

export function createBlackMarksRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireSuperAdmin);

  router.get('/', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || 'All').trim();
      const includeRevoked = req.query.includeRevoked !== 'false';
      const store = await db.read();

      const allStudents = [
        ...store.Students_Spoken.map((s) => ({ ...s, isSpoken: true })),
        ...store.Students_Normal.map((s) => ({ ...s, batch: 'Normal Tuition', isSpoken: false })),
      ].filter((s) => s.status !== 'Removed');

      const studentMap = new Map(allStudents.map((s) => [s.studentId, s]));
      const activeCounts = new Map();
      for (const bm of store.BlackMarks) {
        if (!bm.revoked) {
          activeCounts.set(bm.studentId, (activeCounts.get(bm.studentId) || 0) + 1);
        }
      }

      const records = store.BlackMarks.filter((bm) => {
        if (!includeRevoked && bm.revoked) return false;
        const stu = studentMap.get(bm.studentId);
        if (!stu) return false;
        if (batch !== 'All' && stu.batch !== batch) return false;
        return true;
      })
        .map((bm) => {
          const stu = studentMap.get(bm.studentId);
          return {
            ...bm,
            studentName: stu?.fullName || bm.studentId,
            batch: stu?.batch || '',
            studentStatus: stu?.status || '',
            activeBlackMarks: activeCounts.get(bm.studentId) || 0,
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const suspendedStudents = allStudents
        .filter((s) => s.status === 'Suspended' && (batch === 'All' || s.batch === batch))
        .map((s) => ({
          studentId: s.studentId,
          fullName: s.fullName,
          batch: s.batch,
          phone: s.phone,
          activeBlackMarks: activeCounts.get(s.studentId) || 0,
        }));

      const warnAt = Number(store.Settings.blackMarkWarnAt ?? 3);
      const flaggedStudents = allStudents
        .filter(
          (s) =>
            (batch === 'All' || s.batch === batch) &&
            ((activeCounts.get(s.studentId) || 0) >= warnAt || s.status === 'Suspended')
        )
        .map((s) => ({
          studentId: s.studentId,
          fullName: s.fullName,
          batch: s.batch,
          phone: s.phone,
          status: s.status,
          activeBlackMarks: activeCounts.get(s.studentId) || 0,
        }))
        .sort((a, b) => b.activeBlackMarks - a.activeBlackMarks);

      return res.json({
        records,
        suspendedStudents,
        flaggedStudents,
        thresholds: {
          warnAt,
          alertAt: Number(store.Settings.blackMarkAlertAt ?? 5),
          suspendAbove: Number(store.Settings.blackMarkSuspendAbove ?? 5),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const studentId = String(req.body?.studentId || '').trim();
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const reason = String(req.body?.reason || '').trim();

      if (!studentId || !reason) {
        return res.status(400).json({ error: 'studentId and reason are required for a Black Mark' });
      }

      const result = await db.transact((draft) => {
        const spoken = draft.Students_Spoken.find(
          (s) => s.studentId === studentId && s.status !== 'Removed'
        );
        const normal = draft.Students_Normal.find(
          (s) => s.studentId === studentId && s.status !== 'Removed'
        );
        const student = spoken || normal;
        if (!student) {
          const err = new Error('Student not found');
          err.status = 404;
          throw err;
        }

        const record = {
          id: `BM-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          date,
          studentId,
          reason,
          enteredBy: req.user.username,
          revoked: false,
          revokedBy: '',
          revokedAt: '',
          revokeReason: '',
          createdAt: new Date().toISOString(),
        };

        draft.BlackMarks.push(record);

        const activeCount = draft.BlackMarks.filter(
          (b) => b.studentId === studentId && !b.revoked
        ).length;

        const suspendAbove = Number(draft.Settings.blackMarkSuspendAbove ?? 5);
        let autoSuspended = false;

        if (activeCount > suspendAbove && student.status !== 'Suspended') {
          student.status = 'Suspended';
          student.updatedAt = new Date().toISOString();
          autoSuspended = true;
          db.appendAudit(draft, {
            user: req.user.username,
            action: 'STUDENT_AUTO_SUSPENDED',
            target: studentId,
            details: `Auto-suspended after reaching ${activeCount} active black marks (limit > ${suspendAbove})`,
          });
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'BLACK_MARK_ADDED',
          target: studentId,
          details: `${student.fullName}: ${reason} (Active: ${activeCount})`,
        });

        return {
          blackMark: record,
          activeBlackMarks: activeCount,
          autoSuspended,
          studentStatus: student.status,
        };
      });

      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const bmId = String(req.params.id || '').trim();
      const reason = req.body?.reason !== undefined ? String(req.body.reason).trim() : undefined;
      const date = req.body?.date;

      const updated = await db.transact((draft) => {
        const bm = draft.BlackMarks.find((b) => b.id === bmId);
        if (!bm) {
          const err = new Error('Black mark record not found');
          err.status = 404;
          throw err;
        }
        if (reason !== undefined) {
          if (!reason) {
            const err = new Error('Reason cannot be empty');
            err.status = 400;
            throw err;
          }
          bm.reason = reason;
        }
        if (date !== undefined) {
          if (!isValidDateStr(date)) {
            const err = new Error('Valid date (YYYY-MM-DD) is required');
            err.status = 400;
            throw err;
          }
          bm.date = date;
        }
        bm.updatedAt = new Date().toISOString();
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'BLACK_MARK_UPDATED',
          target: bm.studentId,
          details: `${bm.id}: ${bm.reason} (${bm.date})`,
        });
        return bm;
      });

      return res.json({ ok: true, blackMark: updated });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const bmId = String(req.params.id || '').trim();
      const result = await db.transact((draft) => {
        const idx = draft.BlackMarks.findIndex((b) => b.id === bmId);
        if (idx === -1) {
          const err = new Error('Black mark record not found');
          err.status = 404;
          throw err;
        }
        const [removed] = draft.BlackMarks.splice(idx, 1);
        const activeCount = draft.BlackMarks.filter(
          (b) => b.studentId === removed.studentId && !b.revoked
        ).length;

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'BLACK_MARK_DELETED',
          target: removed.studentId,
          details: `Deleted ${bmId}: ${removed.reason}`,
        });
        return { deletedId: bmId, activeBlackMarks: activeCount };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.post('/:id/revoke', async (req, res, next) => {
    try {
      const bmId = String(req.params.id || '').trim();
      const revokeReason = String(req.body?.revokeReason || 'Forgiven by Super Admin').trim();

      const result = await db.transact((draft) => {
        const bm = draft.BlackMarks.find((b) => b.id === bmId);
        if (!bm) {
          const err = new Error('Black mark record not found');
          err.status = 404;
          throw err;
        }
        if (bm.revoked) {
          return { blackMark: bm, alreadyRevoked: true };
        }

        bm.revoked = true;
        bm.revokedBy = req.user.username;
        bm.revokedAt = new Date().toISOString();
        bm.revokeReason = revokeReason;

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'BLACK_MARK_REVOKED',
          target: bm.studentId,
          details: `Revoked ${bm.id}: ${revokeReason}`,
        });

        const activeCount = draft.BlackMarks.filter(
          (b) => b.studentId === bm.studentId && !b.revoked
        ).length;

        return { blackMark: bm, activeBlackMarks: activeCount };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.post('/reset-term', async (req, res, next) => {
    try {
      const reason = String(req.body?.reason || 'Academic term reset').trim();
      const reinstateSuspended = Boolean(req.body?.reinstateSuspended);

      const result = await db.transact((draft) => {
        const nowIso = new Date().toISOString();
        let revokedCount = 0;

        for (const bm of draft.BlackMarks) {
          if (!bm.revoked) {
            bm.revoked = true;
            bm.revokedBy = req.user.username;
            bm.revokedAt = nowIso;
            bm.revokeReason = reason;
            revokedCount += 1;
          }
        }

        let reinstatedCount = 0;
        if (reinstateSuspended) {
          for (const s of [...draft.Students_Spoken, ...draft.Students_Normal]) {
            if (s.status === 'Suspended') {
              s.status = 'Active';
              s.updatedAt = nowIso;
              reinstatedCount += 1;
            }
          }
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'BLACK_MARKS_TERM_RESET',
          target: 'ALL',
          details: `Revoked ${revokedCount} marks; reinstated ${reinstatedCount} students (${reason})`,
        });

        return { revokedCount, reinstatedCount };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
