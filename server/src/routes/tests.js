import express from 'express';
import {
  formatTestId,
  isSpokenBatch,
  isValidDateStr,
  todayDateStr,
} from '../utils/validation.js';

function computeTestAnalytics(test, batchStudents, marksRows) {
  const markMap = new Map(marksRows.map((m) => [m.studentId, m]));

  const rows = batchStudents.map((s) => {
    const rec = markMap.get(s.studentId);
    const raw = rec ? rec.marks : null;
    const isAbsent = raw === 'AB';
    const numeric = raw !== null && !isAbsent ? Number(raw) : null;
    const percentage =
      numeric !== null && test.maxMarks > 0
        ? Math.round((numeric / test.maxMarks) * 1000) / 10
        : null;

    return {
      studentId: s.studentId,
      fullName: s.fullName,
      phone: s.phone || '',
      studentStatus: s.status,
      marks: raw,
      isAbsent,
      percentage,
      rank: null,
    };
  });

  // Compute competition rank (1, 1, 3...) among students with numeric marks
  const scored = rows
    .filter((r) => r.percentage !== null)
    .sort((a, b) => Number(b.marks) - Number(a.marks));

  let lastScore = null;
  let lastRank = 0;
  scored.forEach((item, idx) => {
    const val = Number(item.marks);
    if (lastScore === null || val < lastScore) {
      lastRank = idx + 1;
      lastScore = val;
    }
    item.rank = lastRank;
  });

  const classAverage =
    scored.length > 0
      ? Math.round(
          (scored.reduce((sum, r) => sum + Number(r.marks), 0) / scored.length) * 10
        ) / 10
      : 0;
  const averagePct =
    test.maxMarks > 0 && scored.length > 0
      ? Math.round((classAverage / test.maxMarks) * 1000) / 10
      : 0;

  return {
    rows: rows.sort((a, b) => {
      if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return a.fullName.localeCompare(b.fullName);
    }),
    stats: {
      totalStudents: rows.length,
      appeared: scored.length,
      absent: rows.filter((r) => r.isAbsent).length,
      pending: rows.filter((r) => r.marks === null).length,
      classAverage,
      averagePct,
      highestMarks: scored.length > 0 ? Number(scored[0].marks) : 0,
    },
  };
}

export function createTestsRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();
  router.use(requireAuth, requireSuperAdmin);

  router.get('/', async (req, res, next) => {
    try {
      const batch = String(req.query.batch || 'All').trim();
      const store = await db.read();

      const tests = store.Tests.filter((t) => batch === 'All' || t.batch === batch)
        .map((t) => {
          const batchStudents = store.Students_Spoken.filter(
            (s) => s.status !== 'Removed' && s.batch === t.batch
          );
          const marksRows = store.TestMarks.filter((m) => m.testId === t.testId);
          const { stats } = computeTestAnalytics(t, batchStudents, marksRows);
          return { ...t, stats };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.testId.localeCompare(a.testId));

      return res.json({ tests });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const batch = String(req.body?.batch || '').trim();
      const name = String(req.body?.name || '').trim();
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const maxMarks = Number(req.body?.maxMarks || 0);

      if (!isSpokenBatch(batch)) {
        return res.status(400).json({ error: 'Valid Spoken English batch is required' });
      }
      if (!name) {
        return res.status(400).json({ error: 'Test name is required' });
      }
      if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
        return res.status(400).json({ error: 'Maximum marks must be greater than 0' });
      }

      const test = await db.transact((draft) => {
        draft.Settings.testCounter = Number(draft.Settings.testCounter || 0) + 1;
        const testId = formatTestId(draft.Settings.testCounter);
        const created = {
          testId,
          batch,
          name,
          date,
          maxMarks,
          createdBy: req.user.username,
          createdAt: new Date().toISOString(),
        };
        draft.Tests.push(created);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'TEST_CREATED',
          target: testId,
          details: `${name} (${batch}, max ${maxMarks})`,
        });
        return created;
      });

      return res.status(201).json({ ok: true, test });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const testId = String(req.params.id || '').trim();
      const { batch, name, date, maxMarks } = req.body || {};

      const updated = await db.transact((draft) => {
        const test = draft.Tests.find((t) => t.testId === testId);
        if (!test) {
          const err = new Error('Test not found');
          err.status = 404;
          throw err;
        }
        const existingMarks = draft.TestMarks.filter((m) => m.testId === testId);
        if (batch !== undefined) {
          if (!isSpokenBatch(batch)) {
            const err = new Error('Valid Spoken English batch is required');
            err.status = 400;
            throw err;
          }
          if (batch !== test.batch && existingMarks.length > 0) {
            const err = new Error('Cannot change test batch after student marks are saved');
            err.status = 400;
            throw err;
          }
          test.batch = batch;
        }
        if (name !== undefined) {
          if (!String(name).trim()) {
            const err = new Error('Test name cannot be empty');
            err.status = 400;
            throw err;
          }
          test.name = String(name).trim();
        }
        if (date !== undefined) {
          if (!isValidDateStr(date)) {
            const err = new Error('Valid date (YYYY-MM-DD) is required');
            err.status = 400;
            throw err;
          }
          test.date = date;
        }
        if (maxMarks !== undefined) {
          const m = Number(maxMarks);
          if (!Number.isFinite(m) || m <= 0) {
            const err = new Error('Maximum marks must be greater than 0');
            err.status = 400;
            throw err;
          }
          const highestSaved = existingMarks
            .filter((em) => em.marks !== 'AB' && em.marks !== null && em.marks !== '')
            .reduce((max, em) => Math.max(max, Number(em.marks) || 0), 0);
          if (m < highestSaved) {
            const err = new Error(
              `Maximum marks cannot be lowered below highest entered mark (${highestSaved})`
            );
            err.status = 400;
            throw err;
          }
          test.maxMarks = m;
        }
        test.updatedAt = new Date().toISOString();

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'TEST_UPDATED',
          target: testId,
          details: `${test.name} (${test.batch}, max ${test.maxMarks})`,
        });
        return test;
      });

      return res.json({ ok: true, test: updated });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const testId = String(req.params.id || '').trim();
      await db.transact((draft) => {
        const idx = draft.Tests.findIndex((t) => t.testId === testId);
        if (idx === -1) {
          const err = new Error('Test not found');
          err.status = 404;
          throw err;
        }
        const [removed] = draft.Tests.splice(idx, 1);
        draft.TestMarks = draft.TestMarks.filter((m) => m.testId !== testId);

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'TEST_DELETED',
          target: testId,
          details: `${removed.name} and its marks deleted`,
        });
      });

      return res.json({ ok: true, deletedTestId: testId });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/:id/marks/:studentId', async (req, res, next) => {
    try {
      const testId = String(req.params.id || '').trim();
      const studentId = String(req.params.studentId || '').trim();

      const result = await db.transact((draft) => {
        const test = draft.Tests.find((t) => t.testId === testId);
        if (!test) {
          const err = new Error('Test not found');
          err.status = 404;
          throw err;
        }
        draft.TestMarks = draft.TestMarks.filter(
          (m) => !(m.testId === testId && m.studentId === studentId)
        );
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'TEST_MARK_DELETED',
          target: `${testId}:${studentId}`,
          details: `Cleared test mark for ${studentId}`,
        });

        const batchStudents = draft.Students_Spoken.filter(
          (s) => s.status !== 'Removed' && s.batch === test.batch
        );
        const marksRows = draft.TestMarks.filter((m) => m.testId === testId);
        return { test, ...computeTestAnalytics(test, batchStudents, marksRows) };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.get('/:id/marks', async (req, res, next) => {
    try {
      const testId = String(req.params.id || '').trim();
      const store = await db.read();
      const test = store.Tests.find((t) => t.testId === testId);
      if (!test) {
        return res.status(404).json({ error: 'Test not found' });
      }

      const batchStudents = store.Students_Spoken.filter(
        (s) => s.status !== 'Removed' && s.batch === test.batch
      );
      const marksRows = store.TestMarks.filter((m) => m.testId === testId);
      const analytics = computeTestAnalytics(test, batchStudents, marksRows);

      return res.json({ test, ...analytics });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/marks', async (req, res, next) => {
    try {
      const testId = String(req.params.id || '').trim();
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

      if (entries.length === 0) {
        return res.status(400).json({ error: 'Marks entries are required' });
      }

      const result = await db.transact((draft) => {
        const test = draft.Tests.find((t) => t.testId === testId);
        if (!test) {
          const err = new Error('Test not found');
          err.status = 404;
          throw err;
        }

        const nowIso = new Date().toISOString();
        const validStudentIds = new Set(
          draft.Students_Spoken.filter(
            (s) => s.status !== 'Removed' && s.batch === test.batch
          ).map((s) => s.studentId)
        );
        let savedCount = 0;

        for (const item of entries) {
          const studentId = String(item?.studentId || '').trim();
          const raw = item?.marks;
          if (!studentId || raw === null || raw === undefined || raw === '') continue;
          if (!validStudentIds.has(studentId)) {
            const err = new Error(
              `Student ${studentId} is not an active/enrolled student in ${test.batch}`
            );
            err.status = 400;
            throw err;
          }

          let normalizedMark;
          if (String(raw).trim().toUpperCase() === 'AB') {
            normalizedMark = 'AB';
          } else {
            const num = Number(raw);
            if (!Number.isFinite(num) || num < 0 || num > test.maxMarks) {
              const err = new Error(
                `Invalid marks (${raw}) for ${studentId}. Must be 0–${test.maxMarks} or AB`
              );
              err.status = 400;
              throw err;
            }
            normalizedMark = num;
          }

          const existingIdx = draft.TestMarks.findIndex(
            (m) => m.testId === testId && m.studentId === studentId
          );
          const row = {
            testId,
            studentId,
            marks: normalizedMark,
            enteredBy: req.user.username,
            updatedAt: nowIso,
          };

          if (existingIdx !== -1) {
            draft.TestMarks[existingIdx] = row;
          } else {
            draft.TestMarks.push(row);
          }
          savedCount += 1;
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'TEST_MARKS_SAVED',
          target: testId,
          details: `Saved ${savedCount} marks for ${test.name}`,
        });

        const batchStudents = draft.Students_Spoken.filter(
          (s) => s.status !== 'Removed' && s.batch === test.batch
        );
        const marksRows = draft.TestMarks.filter((m) => m.testId === testId);
        return { test, ...computeTestAnalytics(test, batchStudents, marksRows) };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  return router;
}
