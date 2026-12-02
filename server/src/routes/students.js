import express from 'express';
import bcrypt from 'bcryptjs';
import { bumpTokenVersion } from '../middleware/auth.js';
import {
  calculateAge,
  computeAttendanceStats,
  computeStudentFeeSummary,
  filterCountedAttendance,
  formatStudentId,
  getMonthPrefix,
  getWeekRange,
  isSpokenBatch,
  isValidBatch,
  isValidDateStr,
  isValidPhone,
  normalizePhone,
  normalizeStandard,
  todayDateStr,
} from '../utils/validation.js';
import { saveStudentPhoto, uploadMiddleware } from '../db/media.js';

function findStudentLocation(draft, studentId) {
  const spIdx = draft.Students_Spoken.findIndex((s) => s.studentId === studentId);
  if (spIdx !== -1) {
    return { collection: 'Students_Spoken', index: spIdx, isSpoken: true };
  }
  const nmIdx = draft.Students_Normal.findIndex((s) => s.studentId === studentId);
  if (nmIdx !== -1) {
    return { collection: 'Students_Normal', index: nmIdx, isSpoken: false };
  }
  return null;
}

function getBlackMarkBadge(activeCount, status, settings) {
  if (status === 'Suspended') return 'suspended';
  if (activeCount >= Number(settings.blackMarkAlertAt ?? 5)) return 'alert';
  if (activeCount >= Number(settings.blackMarkWarnAt ?? 3)) return 'warning';
  return 'none';
}

export function createStudentsRouter({ db, requireAuth, requireAnyAdmin, requireSuperAdmin }) {
  const router = express.Router();

  // Registration is allowed for both Super Admin and Normal Admin
  router.post(
    '/',
    requireAuth,
    requireAnyAdmin,
    uploadMiddleware.single('photo'),
    async (req, res, next) => {
      try {
        const body = req.body || {};
        const batch = String(body.batch || '').trim();
        const fullName = String(body.fullName || '').trim();
        const password = String(body.password || '');

        if (!isValidBatch(batch)) {
          return res.status(400).json({ error: 'Valid batch is required' });
        }
        if (!fullName) {
          return res.status(400).json({ error: 'Student full name is required' });
        }
        if (password.length < 4) {
          return res.status(400).json({ error: 'Student login password (min 4 characters) is required' });
        }
        const passwordHash = await bcrypt.hash(password, 10);

        const spoken = isSpokenBatch(batch);
        const phoneRaw = String(body.phone || '').trim();
        if (spoken && !phoneRaw) {
          return res.status(400).json({ error: 'Phone number is required for Spoken English' });
        }
        if (phoneRaw && !isValidPhone(phoneRaw)) {
          return res.status(400).json({ error: 'Phone number must be 10 digits' });
        }

        const joiningDate = isValidDateStr(body.joiningDate)
          ? body.joiningDate
          : todayDateStr();
        const dob = isValidDateStr(body.dob) ? body.dob : '';

        const requestedId =
          req.user.role === 'super_admin'
            ? String(body.studentId || '').trim().toUpperCase()
            : '';

        if (requestedId) {
          const snapshot = await db.read();
          if (
            findStudentLocation(snapshot, requestedId) ||
            snapshot.Users.some((u) => u.username.toLowerCase() === requestedId.toLowerCase())
          ) {
            return res.status(409).json({ error: `Student ID ${requestedId} already exists` });
          }
        }

        let photoUrl = spoken ? String(body.photoUrl || '').trim() : '';
        if (spoken && req.file) {
          photoUrl = await saveStudentPhoto(req.file);
        }

        const created = await db.transact((draft) => {
          let studentId = requestedId;
          if (studentId) {
            if (
              findStudentLocation(draft, studentId) ||
              draft.Users.some((u) => u.username.toLowerCase() === studentId.toLowerCase())
            ) {
              const err = new Error(`Student ID ${studentId} already exists`);
              err.status = 409;
              throw err;
            }
          } else {
            if (spoken) {
              draft.Settings.spokenIdCounter = Number(draft.Settings.spokenIdCounter || 0) + 1;
              studentId = formatStudentId(true, draft.Settings.spokenIdCounter);
            } else {
              draft.Settings.normalIdCounter = Number(draft.Settings.normalIdCounter || 0) + 1;
              studentId = formatStudentId(false, draft.Settings.normalIdCounter);
            }
            while (findStudentLocation(draft, studentId)) {
              if (spoken) {
                draft.Settings.spokenIdCounter += 1;
                studentId = formatStudentId(true, draft.Settings.spokenIdCounter);
              } else {
                draft.Settings.normalIdCounter += 1;
                studentId = formatStudentId(false, draft.Settings.normalIdCounter);
              }
            }
          }

          const nowIso = new Date().toISOString();
          const normalizedPhone = normalizePhone(phoneRaw);

          if (spoken) {
            const student = {
              studentId,
              fullName,
              gender: String(body.gender || 'Male').trim(),
              dob,
              batch,
              educationType: String(body.educationType || 'School').trim(),
              standard: normalizeStandard(body.standard),
              degreeName: String(body.degreeName || '').trim(),
              joiningDate,
              fatherName: String(body.fatherName || '').trim(),
              fatherOccupation: String(body.fatherOccupation || '').trim(),
              motherName: String(body.motherName || '').trim(),
              motherOccupation: String(body.motherOccupation || '').trim(),
              phone: normalizedPhone,
              address: String(body.address || '').trim(),
              totalFee: Math.max(0, Number(body.totalFee) || 0),
              notes: String(body.notes || '').trim(),
              photoUrl,
              passwordHash,
              status: 'Active',
              createdBy: req.user.username,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            draft.Students_Spoken.push(student);
            db.appendAudit(draft, {
              user: req.user.username,
              action: 'STUDENT_CREATED',
              target: studentId,
              details: `${fullName} (${batch})`,
            });
            const { passwordHash: _ph, ...safe } = student;
            return safe;
          } else {
            const student = {
              studentId,
              fullName,
              standard: normalizeStandard(body.standard),
              joiningDate,
              gender: String(body.gender || 'Male').trim(),
              phone: normalizedPhone,
              address: String(body.address || '').trim(),
              monthlyFee: Math.max(0, Number(body.monthlyFee) || 0),
              passwordHash,
              status: 'Active',
              createdBy: req.user.username,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            draft.Students_Normal.push(student);
            db.appendAudit(draft, {
              user: req.user.username,
              action: 'STUDENT_CREATED',
              target: studentId,
              details: `${fullName} (Normal Tuition)`,
            });
            const { passwordHash: _ph, ...safe } = student;
            return { ...safe, batch: 'Normal Tuition' };
          }
        });

        // Normal Admin only gets safe confirmation without viewing details
        if (req.user.role !== 'super_admin') {
          return res.status(201).json({
            ok: true,
            message: 'Student added successfully',
            studentId: created.studentId,
          });
        }

        return res.status(201).json({
          ok: true,
          message: 'Student added successfully',
          studentId: created.studentId,
          student: {
            ...created,
            age: calculateAge(created.dob),
          },
        });
      } catch (err) {
        if (err.status === 409) {
          return res.status(409).json({ error: err.message });
        }
        next(err);
      }
    }
  );

  // All viewing, editing and removing student details is Super Admin ONLY
  router.get('/', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const batch = String(req.query.batch || '').trim();
      const search = String(req.query.search || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || 'Active+Suspended').trim();
      const feeFilter = String(req.query.feeStatus || '').trim();

      const store = await db.read();

      const feesByStudent = new Map();
      for (const f of store.Fees) {
        if (!feesByStudent.has(f.studentId)) feesByStudent.set(f.studentId, []);
        feesByStudent.get(f.studentId).push(f);
      }

      const activeMarksMap = new Map();
      for (const bm of store.BlackMarks) {
        if (!bm.revoked) {
          activeMarksMap.set(bm.studentId, (activeMarksMap.get(bm.studentId) || 0) + 1);
        }
      }

      const attByStudent = new Map();
      for (const a of store.Attendance) {
        if (!attByStudent.has(a.studentId)) attByStudent.set(a.studentId, []);
        attByStudent.get(a.studentId).push(a);
      }

      let combined = [
        ...store.Students_Spoken.map((s) => ({ ...s, isSpoken: true })),
        ...store.Students_Normal.map((s) => ({ ...s, batch: 'Normal Tuition', isSpoken: false })),
      ];

      if (batch && batch !== 'All') {
        combined = combined.filter((s) => s.batch === batch);
      }

      if (statusFilter === 'Active+Suspended' || statusFilter === 'Active Suspended') {
        combined = combined.filter((s) => s.status !== 'Removed');
      } else if (statusFilter !== 'All') {
        combined = combined.filter((s) => s.status === statusFilter);
      }

      if (search) {
        combined = combined.filter(
          (s) =>
            s.fullName.toLowerCase().includes(search) ||
            s.studentId.toLowerCase().includes(search) ||
            String(s.phone || '').includes(search)
        );
      }

      let enriched = combined.map((s) => {
        const feeSummary = computeStudentFeeSummary(
          s,
          feesByStudent.get(s.studentId) || [],
          store.Settings
        );
        const activeBlackMarks = activeMarksMap.get(s.studentId) || 0;
        const attRecs = attByStudent.get(s.studentId) || [];
        const attStats = computeAttendanceStats(attRecs, store.Holidays || [], s.batch);
        const attendancePct = attStats.percentage;

        const { passwordHash: _ph, ...safeStudent } = s;
        return {
          ...safeStudent,
          age: s.dob ? calculateAge(s.dob) : null,
          feeSummary,
          activeBlackMarks,
          blackMarkBadge: getBlackMarkBadge(activeBlackMarks, s.status, store.Settings),
          attendancePercentage: attendancePct,
        };
      });

      if (feeFilter === 'Pending' || feeFilter === 'Due') {
        enriched = enriched.filter(
          (s) => s.feeSummary?.mode === 'normal_due' && s.feeSummary.dueAmount > 0
        );
      } else if (
        ['Paid', 'Partial', 'Not Paid', 'Collected', 'Not Collected'].includes(feeFilter)
      ) {
        enriched = enriched.filter((s) => s.feeSummary?.status === feeFilter);
      }

      enriched.sort((a, b) => a.fullName.localeCompare(b.fullName));
      return res.json({ students: enriched, total: enriched.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const studentId = String(req.params.id || '').trim();
      const store = await db.read();

      const spoken = store.Students_Spoken.find((s) => s.studentId === studentId);
      const normal = store.Students_Normal.find((s) => s.studentId === studentId);
      if (!spoken && !normal) {
        return res.status(404).json({ error: 'Student not found' });
      }

      const isSpoken = Boolean(spoken);
      const rawStudent = isSpoken
        ? { ...spoken, isSpoken: true }
        : { ...normal, batch: 'Normal Tuition', isSpoken: false };
      const { passwordHash: _ph, ...student } = rawStudent;

      const payments = store.Fees.filter((f) => f.studentId === studentId).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const feeSummary = computeStudentFeeSummary(student, payments, store.Settings);

      const rawAttRecords = store.Attendance.filter((a) => a.studentId === studentId).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const attRecords = filterCountedAttendance(rawAttRecords, store.Holidays || [], student.batch);
      const attStats = computeAttendanceStats(attRecords, store.Holidays || [], student.batch);
      const attendanceSummary = {
        ...attStats,
        recent: attRecords.slice(0, 31),
      };

      const today = todayDateStr();
      const week = getWeekRange(today);
      const month = getMonthPrefix(today);
      const studentPoints = store.Points.filter((p) => p.studentId === studentId).sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      function sumPoints(filterFn) {
        return studentPoints.filter(filterFn).reduce((sum, p) => sum + Number(p.value || 0), 0);
      }

      const pointsSummary = {
        performance: {
          today: sumPoints((p) => p.type === 'performance' && p.date === today),
          week: sumPoints(
            (p) => p.type === 'performance' && p.date >= week.start && p.date <= week.end
          ),
          month: sumPoints((p) => p.type === 'performance' && p.date.startsWith(month)),
          overall: sumPoints((p) => p.type === 'performance'),
        },
        discipline: {
          today: sumPoints((p) => p.type === 'discipline' && p.date === today),
          week: sumPoints(
            (p) => p.type === 'discipline' && p.date >= week.start && p.date <= week.end
          ),
          month: sumPoints((p) => p.type === 'discipline' && p.date.startsWith(month)),
          overall: sumPoints((p) => p.type === 'discipline'),
        },
        entries: studentPoints.slice(0, 30),
      };

      const blackMarks = store.BlackMarks.filter((b) => b.studentId === studentId).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const activeBlackMarks = blackMarks.filter((b) => !b.revoked).length;

      const testMap = new Map(store.Tests.map((t) => [t.testId, t]));
      const weeklyTests = store.TestMarks.filter((m) => m.studentId === studentId)
        .map((m) => {
          const test = testMap.get(m.testId);
          if (!test) return null;
          const isAbsent = m.marks === 'AB';
          const numMark = !isAbsent && m.marks !== null && m.marks !== '' ? Number(m.marks) : null;
          const pct =
            numMark !== null && Number.isFinite(numMark) && test.maxMarks > 0
              ? Math.round((numMark / test.maxMarks) * 1000) / 10
              : null;
          return {
            testId: test.testId,
            name: test.name,
            date: test.date,
            maxMarks: test.maxMarks,
            marks: m.marks,
            percentage: pct,
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-8);

      return res.json({
        student: {
          ...student,
          age: student.dob ? calculateAge(student.dob) : null,
        },
        feeSummary,
        payments,
        attendanceSummary,
        pointsSummary,
        blackMarks,
        activeBlackMarks,
        blackMarkBadge: getBlackMarkBadge(activeBlackMarks, student.status, store.Settings),
        settings: {
          blackMarkWarnAt: store.Settings.blackMarkWarnAt,
          blackMarkAlertAt: store.Settings.blackMarkAlertAt,
          blackMarkSuspendAbove: store.Settings.blackMarkSuspendAbove,
        },
        weeklyTests,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/:id',
    requireAuth,
    requireSuperAdmin,
    uploadMiddleware.single('photo'),
    async (req, res, next) => {
      try {
        const currentId = String(req.params.id || '').trim();
        const body = req.body || {};

        let nextPasswordHash = null;
        const rawNewPass = body.newPassword !== undefined ? String(body.newPassword) : '';
        if (rawNewPass !== '') {
          if (rawNewPass.length < 4) {
            return res.status(400).json({ error: 'New password must be at least 4 characters' });
          }
          nextPasswordHash = await bcrypt.hash(rawNewPass, 10);
        }

        const snapshot = await db.read();
        const preLoc = findStudentLocation(snapshot, currentId);
        if (!preLoc) {
          return res.status(404).json({ error: 'Student not found' });
        }
        const preExisting = snapshot[preLoc.collection][preLoc.index];
        const preBatch = body.batch
          ? String(body.batch).trim()
          : (preLoc.isSpoken ? preExisting.batch : 'Normal Tuition');
        if (!isValidBatch(preBatch)) {
          return res.status(400).json({ error: 'Invalid batch' });
        }
        const prePhone = body.phone !== undefined ? String(body.phone).trim() : preExisting.phone;
        if (prePhone && !isValidPhone(prePhone)) {
          return res.status(400).json({ error: 'Phone number must be 10 digits' });
        }
        const preStudentId = body.studentId
          ? String(body.studentId).trim().toUpperCase()
          : preExisting.studentId;
        if (
          preStudentId !== currentId &&
          (findStudentLocation(snapshot, preStudentId) ||
            snapshot.Users.some((u) => u.username.toLowerCase() === preStudentId.toLowerCase()))
        ) {
          return res.status(409).json({ error: `Student ID ${preStudentId} is already in use` });
        }

        let uploadedPhoto = '';
        if (isSpokenBatch(preBatch) && req.file) {
          uploadedPhoto = await saveStudentPhoto(req.file);
        }

        const updated = await db.transact((draft) => {
          const loc = findStudentLocation(draft, currentId);
          if (!loc) {
            const err = new Error('Student not found');
            err.status = 404;
            throw err;
          }

          const existing = draft[loc.collection][loc.index];
          const nextBatch = body.batch ? String(body.batch).trim() : (loc.isSpoken ? existing.batch : 'Normal Tuition');
          if (!isValidBatch(nextBatch)) {
            const err = new Error('Invalid batch');
            err.status = 400;
            throw err;
          }

          const nextPhone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
          if (nextPhone && !isValidPhone(nextPhone)) {
            const err = new Error('Phone number must be 10 digits');
            err.status = 400;
            throw err;
          }

          const nextStudentId = body.studentId
            ? String(body.studentId).trim().toUpperCase()
            : existing.studentId;

          if (
            nextStudentId !== currentId &&
            (findStudentLocation(draft, nextStudentId) ||
              draft.Users.some((u) => u.username.toLowerCase() === nextStudentId.toLowerCase()))
          ) {
            const err = new Error(`Student ID ${nextStudentId} is already in use`);
            err.status = 409;
            throw err;
          }

          const nextIsSpoken = isSpokenBatch(nextBatch);
          const nowIso = new Date().toISOString();

          // Update Student ID references if renamed
          if (nextStudentId !== currentId) {
            for (const row of draft.Attendance) {
              if (row.studentId === currentId) row.studentId = nextStudentId;
            }
            for (const row of draft.Points) {
              if (row.studentId === currentId) row.studentId = nextStudentId;
            }
            for (const row of draft.BlackMarks) {
              if (row.studentId === currentId) row.studentId = nextStudentId;
            }
            for (const row of draft.TestMarks) {
              if (row.studentId === currentId) row.studentId = nextStudentId;
            }
            for (const row of draft.Fees) {
              if (row.studentId === currentId) row.studentId = nextStudentId;
            }
          }

          const baseMerged = {
            ...existing,
            studentId: nextStudentId,
            fullName: body.fullName !== undefined ? String(body.fullName).trim() : existing.fullName,
            gender: body.gender !== undefined ? String(body.gender).trim() : existing.gender,
            joiningDate: isValidDateStr(body.joiningDate) ? body.joiningDate : existing.joiningDate,
            standard:
              body.standard !== undefined
                ? normalizeStandard(body.standard)
                : normalizeStandard(existing.standard),
            phone: normalizePhone(nextPhone),
            address: body.address !== undefined ? String(body.address).trim() : existing.address,
            passwordHash: nextPasswordHash || existing.passwordHash || '',
            updatedAt: nowIso,
          };

          if (nextPasswordHash || nextStudentId !== currentId) {
            bumpTokenVersion(currentId);
            if (nextStudentId !== currentId) bumpTokenVersion(nextStudentId);
          }

          if (nextIsSpoken) {
            const { monthlyFee: _dropMonthly, ...spokenBase } = baseMerged;
            const nextRecord = {
              ...spokenBase,
              batch: nextBatch,
              dob: body.dob !== undefined ? (isValidDateStr(body.dob) ? body.dob : '') : (existing.dob || ''),
              educationType: body.educationType ?? existing.educationType ?? 'School',
              degreeName: body.degreeName ?? existing.degreeName ?? '',
              fatherName: body.fatherName ?? existing.fatherName ?? '',
              fatherOccupation: body.fatherOccupation ?? existing.fatherOccupation ?? '',
              motherName: body.motherName ?? existing.motherName ?? '',
              motherOccupation: body.motherOccupation ?? existing.motherOccupation ?? '',
              totalFee:
                body.totalFee !== undefined
                  ? Math.max(0, Number(body.totalFee) || 0)
                  : Number(existing.totalFee || 0),
              notes: body.notes ?? existing.notes ?? '',
              photoUrl: uploadedPhoto || (body.photoUrl !== undefined ? body.photoUrl : existing.photoUrl || ''),
            };

            if (loc.isSpoken) {
              draft.Students_Spoken[loc.index] = nextRecord;
            } else {
              draft.Students_Normal.splice(loc.index, 1);
              draft.Students_Spoken.push(nextRecord);
            }
            db.appendAudit(draft, {
              user: req.user.username,
              action: 'STUDENT_UPDATED',
              target: nextStudentId,
              details: `${nextRecord.fullName} (${nextBatch})`,
            });
            const { passwordHash: _ph, ...safe } = nextRecord;
            return safe;
          } else {
            const nextRecord = {
              studentId: nextStudentId,
              fullName: baseMerged.fullName,
              standard: baseMerged.standard,
              joiningDate: baseMerged.joiningDate,
              gender: baseMerged.gender,
              phone: baseMerged.phone,
              address: baseMerged.address,
              monthlyFee:
                body.monthlyFee !== undefined
                  ? Math.max(0, Number(body.monthlyFee) || 0)
                  : Number(existing.monthlyFee || 0),
              passwordHash: baseMerged.passwordHash,
              status: existing.status,
              createdBy: existing.createdBy,
              createdAt: existing.createdAt,
              updatedAt: nowIso,
            };
            if (!loc.isSpoken) {
              draft.Students_Normal[loc.index] = nextRecord;
            } else {
              draft.Students_Spoken.splice(loc.index, 1);
              draft.Students_Normal.push(nextRecord);
            }
            db.appendAudit(draft, {
              user: req.user.username,
              action: 'STUDENT_UPDATED',
              target: nextStudentId,
              details: `${nextRecord.fullName} (Normal Tuition)`,
            });
            const { passwordHash: _ph, ...safe } = nextRecord;
            return { ...safe, batch: 'Normal Tuition' };
          }
        });

        return res.json({
          ok: true,
          student: {
            ...updated,
            age: updated.dob ? calculateAge(updated.dob) : null,
          },
        });
      } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        next(err);
      }
    }
  );

  // Soft delete (Removed) by default, or permanent purge with ?permanent=true
  router.delete('/:id', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const studentId = String(req.params.id || '').trim();
      const permanent = req.query.permanent === 'true';

      const result = await db.transact((draft) => {
        const loc = findStudentLocation(draft, studentId);
        if (!loc) {
          const err = new Error('Student not found');
          err.status = 404;
          throw err;
        }
        const targetStudent = draft[loc.collection][loc.index];

        if (permanent) {
          draft[loc.collection].splice(loc.index, 1);
          draft.Attendance = draft.Attendance.filter((r) => r.studentId !== studentId);
          draft.Points = draft.Points.filter((r) => r.studentId !== studentId);
          draft.BlackMarks = draft.BlackMarks.filter((r) => r.studentId !== studentId);
          draft.TestMarks = draft.TestMarks.filter((r) => r.studentId !== studentId);
          draft.Fees = draft.Fees.filter((r) => r.studentId !== studentId);
          db.appendAudit(draft, {
            user: req.user.username,
            action: 'STUDENT_DELETED_PERMANENT',
            target: studentId,
            details: `${targetStudent.fullName} and all linked records deleted`,
          });
          return { studentId, status: 'Deleted', permanent: true };
        }

        targetStudent.status = 'Removed';
        targetStudent.updatedAt = new Date().toISOString();
        db.appendAudit(draft, {
          user: req.user.username,
          action: 'STUDENT_REMOVED',
          target: studentId,
          details: targetStudent.fullName,
        });
        return { studentId: targetStudent.studentId, status: 'Removed', permanent: false };
      });

      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.post('/:id/reinstate', requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const studentId = String(req.params.id || '').trim();
      const reason = String(req.body?.reason || '').trim();
      const revokeMarks = Boolean(req.body?.revokeMarks);

      if (!reason) {
        return res.status(400).json({ error: 'Reinstate reason is required' });
      }

      const result = await db.transact((draft) => {
        const loc = findStudentLocation(draft, studentId);
        if (!loc) {
          const err = new Error('Student not found');
          err.status = 404;
          throw err;
        }

        const student = draft[loc.collection][loc.index];
        student.status = 'Active';
        student.updatedAt = new Date().toISOString();

        if (revokeMarks) {
          const nowIso = new Date().toISOString();
          for (const bm of draft.BlackMarks) {
            if (bm.studentId === studentId && !bm.revoked) {
              bm.revoked = true;
              bm.revokedBy = req.user.username;
              bm.revokedAt = nowIso;
              bm.revokeReason = `Reinstatement: ${reason}`;
            }
          }
        }

        db.appendAudit(draft, {
          user: req.user.username,
          action: 'STUDENT_REINSTATED',
          target: studentId,
          details: `${student.fullName} — ${reason}`,
        });

        const { passwordHash: _ph, ...safe } = student;
        return safe;
      });

      return res.json({ ok: true, student: result });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  return router;
}
