import express from 'express';
import {
  PAYMENT_MODES,
  computeNormalDueFeeSummary,
  computeStudentFeeSummary,
  formatReceiptNo,
  isValidDateStr,
  todayDateStr,
} from '../utils/validation.js';

function findAnyActiveStudent(store, studentId) {
  const spoken = store.Students_Spoken.find((s) => s.studentId === studentId);
  if (spoken) return { ...spoken, isSpoken: true };
  const normal = store.Students_Normal.find((s) => s.studentId === studentId);
  if (normal) return { ...normal, batch: 'Normal Tuition', isSpoken: false };
  return null;
}

export function createFeesRouter({ db, requireAuth, requireSuperAdmin }) {
  const router = express.Router();

  // Fees Due: strictly Normal Tuition students only
  const handleFeesDue = async (_req, res, next) => {
    try {
      const store = await db.read();
      const feesByStudent = new Map();
      for (const f of store.Fees) {
        if (!feesByStudent.has(f.studentId)) feesByStudent.set(f.studentId, []);
        feesByStudent.get(f.studentId).push(f);
      }

      const countingMode = store.Settings.normalFeeCountingMode || 'calendar';
      const dueList = [];

      for (const s of store.Students_Normal) {
        if (s.status === 'Removed') continue;
        const payments = (feesByStudent.get(s.studentId) || []).sort((a, b) =>
          b.date.localeCompare(a.date)
        );
        const summary = computeNormalDueFeeSummary(
          s.monthlyFee,
          s.joiningDate,
          payments,
          countingMode
        );
        if (summary.dueAmount > 0) {
          dueList.push({
            studentId: s.studentId,
            fullName: s.fullName,
            batch: 'Normal Tuition',
            standard: s.standard || '',
            joiningDate: s.joiningDate,
            phone: s.phone || '',
            status: s.status,
            ...summary,
            lastPaymentDate: payments[0]?.date || null,
          });
        }
      }

      dueList.sort((a, b) => b.dueAmount - a.dueAmount);
      const totalDue = dueList.reduce((sum, p) => sum + p.dueAmount, 0);

      return res.json({
        due: dueList,
        pending: dueList,
        totalDue,
        count: dueList.length,
        countingMode,
      });
    } catch (err) {
      next(err);
    }
  };

  router.get('/fees/due', requireAuth, requireSuperAdmin, handleFeesDue);
  router.get('/fees/pending', requireAuth, requireSuperAdmin, handleFeesDue);

  router.get('/fees/history', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const from = isValidDateStr(req.query.from) ? req.query.from : '';
      const to = isValidDateStr(req.query.to) ? req.query.to : '';
      const store = await db.read();

      const stuMap = new Map([
        ...store.Students_Spoken.map((s) => [s.studentId, s]),
        ...store.Students_Normal.map((s) => [s.studentId, { ...s, batch: 'Normal Tuition' }]),
      ]);

      const payments = store.Fees.filter((f) => {
        if (from && f.date < from) return false;
        if (to && f.date > to) return false;
        return true;
      })
        .map((f) => {
          const stu = stuMap.get(f.studentId);
          return {
            ...f,
            studentName: stu?.fullName || f.studentId,
            batch: stu?.batch || '',
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.receiptNo.localeCompare(a.receiptNo));

      const totalCollected = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      return res.json({ payments, totalCollected });
    } catch (err) {
      next(err);
    }
  });

  router.get('/students/:id/fees', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const studentId = String(req.params.id || '').trim();
      const store = await db.read();
      const student = findAnyActiveStudent(store, studentId);
      if (!student) {
        return res.status(404).json({ error: 'Student not found' });
      }

      const payments = store.Fees.filter((f) => f.studentId === studentId).sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      );
      const summary = computeStudentFeeSummary(student, payments, store.Settings);

      return res.json({
        student: {
          studentId: student.studentId,
          fullName: student.fullName,
          batch: student.batch,
          isSpoken: student.isSpoken,
          phone: student.phone,
          fatherName: student.fatherName || '',
        },
        summary,
        payments,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/students/:id/fees', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const studentId = String(req.params.id || '').trim();
      const rawAmount = Number(req.body?.amount);
      const amount = Math.round(rawAmount);
      const date = isValidDateStr(req.body?.date) ? req.body.date : todayDateStr();
      const mode = PAYMENT_MODES.includes(req.body?.mode) ? req.body.mode : 'Cash';
      const note = String(req.body?.note || '').trim();

      if (!Number.isFinite(rawAmount) || amount <= 0) {
        return res.status(400).json({ error: 'Payment amount must be at least ₹1' });
      }

      const result = await db.transact((draft) => {
        const student = findAnyActiveStudent(draft, studentId);
        if (!student || student.status === 'Removed') {
          const err = new Error('Student not found');
          err.status = 404;
          throw err;
        }
        const existingStudentFees = draft.Fees.filter((f) => f.studentId === studentId);
        if (student.isSpoken && existingStudentFees.length > 0) {
          const err = new Error(
            'One-time payment already collected for this student. Edit or delete the existing receipt if changes are needed.'
          );
          err.status = 400;
          throw err;
        }

        draft.Settings.receiptCounter = Number(draft.Settings.receiptCounter || 0) + 1;
        const receiptNo = formatReceiptNo(draft.Settings.receiptCounter);

        const payment = {
          receiptNo,
          studentId,
          amount: Math.round(amount),
          date,
          mode,
          note,
          enteredBy: req.user.username,
          createdAt: new Date().toISOString(),
        };

        draft.Fees.push(payment);
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'FEE_COLLECTED',
          target: studentId,
          details: `${receiptNo}: ₹${payment.amount} (${mode})`,
        });

        const allPayments = draft.Fees.filter((f) => f.studentId === studentId);
        const summary = computeStudentFeeSummary(student, allPayments, draft.Settings);

        return {
          receipt: {
            ...payment,
            studentName: student.fullName,
            batch: student.batch,
            phone: student.phone,
          },
          summary,
        };
      });

      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.put('/fees/:receiptNo', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const receiptNo = String(req.params.receiptNo || '').trim();
      const amountRaw = req.body?.amount;
      const dateRaw = req.body?.date;
      const modeRaw = req.body?.mode;
      const noteRaw = req.body?.note;

      const result = await db.transact((draft) => {
        const payment = draft.Fees.find((f) => f.receiptNo === receiptNo);
        if (!payment) {
          const err = new Error('Fee receipt not found');
          err.status = 404;
          throw err;
        }
        if (amountRaw !== undefined) {
          const rawNum = Number(amountRaw);
          const rounded = Math.round(rawNum);
          if (!Number.isFinite(rawNum) || rounded <= 0) {
            const err = new Error('Payment amount must be at least ₹1');
            err.status = 400;
            throw err;
          }
          payment.amount = rounded;
        }
        if (dateRaw !== undefined) {
          if (!isValidDateStr(dateRaw)) {
            const err = new Error('Valid date (YYYY-MM-DD) is required');
            err.status = 400;
            throw err;
          }
          payment.date = dateRaw;
        }
        if (modeRaw !== undefined && PAYMENT_MODES.includes(modeRaw)) {
          payment.mode = modeRaw;
        }
        if (noteRaw !== undefined) {
          payment.note = String(noteRaw).trim();
        }
        payment.updatedAt = new Date().toISOString();

        const student = findAnyActiveStudent(draft, payment.studentId);
        const allPayments = draft.Fees.filter((f) => f.studentId === payment.studentId);
        const summary = student
          ? computeStudentFeeSummary(student, allPayments, draft.Settings)
          : null;

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'FEE_UPDATED',
          target: payment.studentId,
          details: `${receiptNo}: ₹${payment.amount} (${payment.mode})`,
        });

        return {
          receipt: {
            ...payment,
            studentName: student?.fullName || payment.studentId,
            batch: student?.batch || '',
            phone: student?.phone || '',
          },
          summary,
        };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.delete('/fees/:receiptNo', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const receiptNo = String(req.params.receiptNo || '').trim();
      const result = await db.transact((draft) => {
        const idx = draft.Fees.findIndex((f) => f.receiptNo === receiptNo);
        if (idx === -1) {
          const err = new Error('Fee receipt not found');
          err.status = 404;
          throw err;
        }
        const [removed] = draft.Fees.splice(idx, 1);
        const student = findAnyActiveStudent(draft, removed.studentId);
        const allPayments = draft.Fees.filter((f) => f.studentId === removed.studentId);
        const summary = student
          ? computeStudentFeeSummary(student, allPayments, draft.Settings)
          : null;

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'FEE_DELETED',
          target: removed.studentId,
          details: `${receiptNo}: ₹${removed.amount} deleted`,
        });

        return { deletedReceiptNo: receiptNo, summary };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  return router;
}
