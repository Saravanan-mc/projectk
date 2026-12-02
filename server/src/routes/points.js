import express from 'express';
import {
  SPOKEN_BATCHES,
  getMonthPrefix,
  getWeekRange,
  isSpokenBatch,
  isValidDateStr,
  todayDateStr,
} from '../utils/validation.js';

export function createPointsRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireSuperAdmin);

  router.get('/', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || 'Reading').trim();
      const date = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();

      if (!isSpokenBatch(batch)) {
        return res.status(400).json({ error: 'Points apply to Reading, Spoken, or Advance batches' });
      }

      const store = await db.read();
      const week = getWeekRange(date);
      const month = getMonthPrefix(date);

      const students = store.Students_Spoken.filter(
        (s) => s.status !== 'Removed' && s.batch === batch
      ).sort((a, b) => a.fullName.localeCompare(b.fullName));

      const result = students.map((s) => {
        const entries = store.Points.filter((p) => p.studentId === s.studentId);
        const calc = (type, pred) =>
          entries
            .filter((p) => p.type === type && pred(p))
            .reduce((sum, p) => sum + Number(p.value || 0), 0);

        return {
          studentId: s.studentId,
          fullName: s.fullName,
          batch: s.batch,
          status: s.status,
          performance: {
            today: calc('performance', (p) => p.date === date),
            week: calc('performance', (p) => p.date >= week.start && p.date <= week.end),
            month: calc('performance', (p) => p.date.startsWith(month)),
            overall: calc('performance', () => true),
          },
          discipline: {
            today: calc('discipline', (p) => p.date === date),
            week: calc('discipline', (p) => p.date >= week.start && p.date <= week.end),
            month: calc('discipline', (p) => p.date.startsWith(month)),
            overall: calc('discipline', () => true),
          },
          todayEntries: entries.filter((p) => p.date === date),
        };
      });

      return res.json({ batch, date, students: result });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const studentId = String(req.body?.studentId || '').trim();
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const type = String(req.body?.type || '').trim();
      const value = Number(req.body?.value);
      const reason = String(req.body?.reason || '').trim();

      if (!studentId || !['performance', 'discipline'].includes(type)) {
        return res.status(400).json({ error: 'studentId and valid type (performance|discipline) are required' });
      }
      if (!Number.isFinite(value)) {
        return res.status(400).json({ error: 'Numeric point value is required' });
      }
      if (type === 'performance' && (value < 0 || value > 10)) {
        return res.status(400).json({ error: 'Performance points must be between 0 and 10' });
      }
      if (type === 'discipline' && (value < -10 || value > 10 || value === 0)) {
        return res.status(400).json({ error: 'Discipline points must be non-zero between -10 and +10' });
      }

      const entry = await db.transact((draft) => {
        const student = draft.Students_Spoken.find(
          (s) => s.studentId === studentId && s.status !== 'Removed'
        );
        if (!student) {
          const err = new Error('Spoken English student not found');
          err.status = 404;
          throw err;
        }

        const record = {
          id: `PTS-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          date,
          studentId,
          type,
          value,
          reason,
          enteredBy: req.user.username,
          createdAt: new Date().toISOString(),
        };
        draft.Points.push(record);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'POINTS_RECORDED',
          target: studentId,
          details: `${type} ${value > 0 ? `+${value}` : value}${reason ? ` (${reason})` : ''}`,
        });
        return record;
      });

      return res.status(201).json({ ok: true, entry });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const pointId = String(req.params.id || '').trim();
      const { type, value, date, reason } = req.body || {};

      const updated = await db.transact((draft) => {
        const entry = draft.Points.find((p) => p.id === pointId);
        if (!entry) {
          const err = new Error('Point entry not found');
          err.status = 404;
          throw err;
        }
        const nextType = type !== undefined ? String(type).trim() : entry.type;
        if (!['performance', 'discipline'].includes(nextType)) {
          const err = new Error('Valid type (performance|discipline) is required');
          err.status = 400;
          throw err;
        }
        const nextValue = value !== undefined ? Number(value) : entry.value;
        if (!Number.isFinite(nextValue)) {
          const err = new Error('Numeric value is required');
          err.status = 400;
          throw err;
        }
        if (nextType === 'performance' && (nextValue < 0 || nextValue > 10)) {
          const err = new Error('Performance points must be between 0 and 10');
          err.status = 400;
          throw err;
        }
        if (nextType === 'discipline' && (nextValue < -10 || nextValue > 10 || nextValue === 0)) {
          const err = new Error('Discipline points must be non-zero between -10 and +10');
          err.status = 400;
          throw err;
        }
        if (date !== undefined) {
          if (!isValidDateStr(date)) {
            const err = new Error('Valid date (YYYY-MM-DD) is required');
            err.status = 400;
            throw err;
          }
          entry.date = date;
        }
        entry.type = nextType;
        entry.value = nextValue;
        if (reason !== undefined) entry.reason = String(reason).trim();
        entry.updatedAt = new Date().toISOString();

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'POINTS_UPDATED',
          target: entry.studentId,
          details: `${entry.id}: ${entry.type} ${entry.value}`,
        });
        return entry;
      });

      return res.json({ ok: true, entry: updated });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const pointId = String(req.params.id || '').trim();
      await db.transact((draft) => {
        const idx = draft.Points.findIndex((p) => p.id === pointId);
        if (idx === -1) {
          const err = new Error('Point entry not found');
          err.status = 404;
          throw err;
        }
        const [removed] = draft.Points.splice(idx, 1);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'POINTS_DELETED',
          target: removed.studentId,
          details: `${removed.type} ${removed.value} (${removed.date}) deleted`,
        });
      });

      return res.json({ ok: true, deletedId: pointId });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.get('/leaderboard', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || 'All').trim();
      const period = String(req.query.period || 'week').trim(); // week | month | overall
      const refDate = isValidDateStr(req.query.date) ? req.query.date : todayDateStr();

      const store = await db.read();
      const week = getWeekRange(refDate);
      const month = getMonthPrefix(refDate);

      const students = store.Students_Spoken.filter(
        (s) =>
          s.status === 'Active' &&
          (batch === 'All' ? SPOKEN_BATCHES.includes(s.batch) : s.batch === batch)
      );

      const board = students.map((s) => {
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
      });

      board.sort((a, b) => b.total - a.total || b.performance - a.performance);
      const ranked = board.map((item, idx) => ({ rank: idx + 1, ...item }));
      const starOfTheWeek = ranked.length > 0 && ranked[0].total > 0 ? ranked[0] : null;

      return res.json({
        batch,
        period,
        leaderboard: ranked,
        starOfTheWeek,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
