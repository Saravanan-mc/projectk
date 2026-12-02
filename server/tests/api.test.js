import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createDatabase } from '../src/db/index.js';
import { ensureSeeded } from '../src/db/seed.js';
import { AppsScriptAdapter } from '../src/db/appsScriptAdapter.js';
import { TAB_SCHEMAS, storeToTabRows } from '../src/db/sheetSchemas.js';
import { DEFAULT_SETTINGS } from '../src/db/localAdapter.js';
import { saveStudentPhoto } from '../src/db/media.js';
import { createApp } from '../src/app.js';
import { todayDateStr } from '../src/utils/validation.js';

async function setupTestApp(options = {}) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kalai-test-'));
  const dbPath = path.join(tempDir, 'test-db.json');
  const db = createDatabase({
    driver: options.driver || 'local',
    dbPath,
    sheetsConfig: options.sheetsConfig || {},
    appsScriptConfig: options.appsScriptConfig,
    fetchImpl: options.fetchImpl,
  });
  await db.init();
  await ensureSeeded(db, { force: true });
  const app = createApp({ db, disableRateLimit: true });
  return { app, db, tempDir };
}

async function loginAs(app, username, password) {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  assert.equal(res.status, 200, `Login failed for ${username}: ${JSON.stringify(res.body)}`);
  return res.body;
}

test('Auth lockout after 5 failed login attempts for 10 minutes', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    for (let i = 1; i <= 4; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'staff1', password: 'wrong-password' });
      assert.equal(res.status, 401);
      assert.equal(res.body.attemptsLeft, 5 - i);
    }
    const fifth = await request(app)
      .post('/api/auth/login')
      .send({ username: 'staff1', password: 'wrong-password' });
    assert.equal(fifth.status, 429);
    assert.match(fifth.body.error, /locked/i);

    // Even valid password must remain blocked while locked
    const blockedValid = await request(app)
      .post('/api/auth/login')
      .send({ username: 'staff1', password: 'Staff@123' });
    assert.equal(blockedValid.status, 429);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Strict server-side RBAC: Normal Admin gets 403 on all non-attendance endpoints', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: staffToken } = await loginAs(app, 'staff1', 'Staff@123');

    // Allowed endpoints for Normal Admin: dashboard summary (no tiles), attendance, attendance report, student create
    const dashRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.tiles, undefined);
    assert.equal(dashRes.body.batches.length, 4);

    // Attendance GET must NOT expose phone or photoUrl to Normal Admin
    const attGet = await request(app)
      .get('/api/attendance?batch=Reading')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(attGet.status, 200);
    assert.equal(attGet.body.students[0].phone, undefined);
    assert.equal(attGet.body.students[0].photoUrl, undefined);

    // Normal Admin can create a student with password, receives ONLY minimal confirmation
    const addRes = await request(app)
      .post('/api/students')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        batch: 'Normal Tuition',
        fullName: 'New Normal Student',
        standard: '7th Std',
        phone: '9876543210',
        password: 'MyPass123',
      });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.body.studentId, 'KAL-N-0004');
    assert.equal(addRes.body.student, undefined);

    // Normal Admin can access attendance reports
    const attReport = await request(app)
      .get('/api/reports/attendance')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(attReport.status, 200);

    // Forbidden endpoints for Normal Admin -> ALL must return 403
    const forbiddenChecks = [
      ['get', '/api/students'],
      ['get', '/api/students/KAL-S-0001'],
      ['put', '/api/students/KAL-S-0001'],
      ['delete', '/api/students/KAL-S-0001'],
      ['get', '/api/fees/due'],
      ['get', '/api/fees/pending'],
      ['post', '/api/students/KAL-S-0001/fees'],
      ['get', '/api/points?batch=Reading'],
      ['post', '/api/points'],
      ['get', '/api/blackmarks'],
      ['post', '/api/blackmarks'],
      ['get', '/api/tests'],
      ['post', '/api/tests'],
      ['get', '/api/admins'],
      ['post', '/api/admins'],
      ['get', '/api/reports/fees'],
      ['get', '/api/reports/tests'],
      ['get', '/api/reports/points'],
      ['get', '/api/reports/blackmarks'],
      ['get', '/api/settings'],
      ['put', '/api/settings'],
      ['delete', '/api/attendance?batch=Reading&date=2026-11-30'],
      ['put', '/api/fees/KAL-REC-0001'],
      ['delete', '/api/fees/KAL-REC-0001'],
      ['put', '/api/points/PTS-1'],
      ['delete', '/api/points/PTS-1'],
      ['put', '/api/blackmarks/BM-1'],
      ['delete', '/api/blackmarks/BM-1'],
      ['put', '/api/tests/KAL-TST-0001'],
      ['delete', '/api/tests/KAL-TST-0001'],
      ['delete', '/api/tests/KAL-TST-0001/marks/KAL-S-0001'],
      ['get', '/api/dashboard/batch/Reading'],
    ];

    for (const [method, url] of forbiddenChecks) {
      const res = await request(app)[method](url).set('Authorization', `Bearer ${staffToken}`);
      assert.equal(res.status, 403, `Expected 403 for ${method.toUpperCase()} ${url}, got ${res.status}`);
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Attendance upsert prevents duplicates, skips suspended students, and enforces past-date rule', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: staffToken } = await loginAs(app, 'staff1', 'Staff@123');
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');
    const today = todayDateStr();

    // Normal Admin cannot submit past date
    const pastRes = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        batch: 'Spoken',
        date: '2025-01-10',
        records: [{ studentId: 'KAL-S-0004', status: 'P' }],
      });
    assert.equal(pastRes.status, 403);

    // Spoken batch has KAL-S-0006 (Suspended) — submitting P for all should skip KAL-S-0006
    const submit1 = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        batch: 'Spoken',
        date: today,
        records: [
          { studentId: 'KAL-S-0004', status: 'P' },
          { studentId: 'KAL-S-0005', status: 'P' },
          { studentId: 'KAL-S-0006', status: 'P' },
        ],
      });
    assert.equal(submit1.status, 200);
    assert.equal(submit1.body.savedCount, 2);
    assert.equal(submit1.body.skippedSuspended, 1);

    // Re-submitting same date upserts instead of creating duplicates
    const submit2 = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        batch: 'Spoken',
        date: today,
        records: [
          { studentId: 'KAL-S-0004', status: 'P' },
          { studentId: 'KAL-S-0005', status: 'A' },
        ],
      });
    assert.equal(submit2.status, 200);

    const verify = await request(app)
      .get(`/api/attendance?batch=Spoken&date=${today}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(verify.status, 200);
    const praveen = verify.body.students.find((s) => s.studentId === 'KAL-S-0005');
    const santhosh = verify.body.students.find((s) => s.studentId === 'KAL-S-0006');
    assert.equal(praveen.attendanceStatus, 'A');
    assert.equal(santhosh.attendanceStatus, null);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Black marks auto-suspend on 6th active mark, fees calculate partial/paid, and weekly tests rank properly', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');

    // Praveen (KAL-S-0005) has 5 active black marks. Adding a 6th must auto-suspend!
    const bmRes = await request(app)
      .post('/api/blackmarks')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        studentId: 'KAL-S-0005',
        reason: '6th infraction in speaking hall',
      });
    assert.equal(bmRes.status, 201);
    assert.equal(bmRes.body.activeBlackMarks, 6);
    assert.equal(bmRes.body.autoSuspended, true);
    assert.equal(bmRes.body.studentStatus, 'Suspended');

    // Reinstate with reason and revoke marks
    const reinRes = await request(app)
      .post('/api/students/KAL-S-0005/reinstate')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Parent meeting completed', revokeMarks: true });
    assert.equal(reinRes.status, 200);
    assert.equal(reinRes.body.student.status, 'Active');

    // Spoken student one-time fee payment -> status 'Collected' with no due/balance, and duplicate POST blocked
    const feeRes = await request(app)
      .post('/api/students/KAL-S-0003/fees')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ amount: 3000, mode: 'UPI', note: 'One-time fee collection' });
    assert.equal(feeRes.status, 201);
    assert.equal(feeRes.body.summary.mode, 'spoken');
    assert.equal(feeRes.body.summary.paymentType, 'one_time');
    assert.equal(feeRes.body.summary.dueAmount, 0);
    assert.equal(feeRes.body.summary.status, 'Collected');

    const dupFeeRes = await request(app)
      .post('/api/students/KAL-S-0003/fees')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ amount: 500, mode: 'Cash', note: 'Duplicate check' });
    assert.equal(dupFeeRes.status, 400);

    // Fees Due (/api/fees/due) returns Normal Tuition students only
    const dueRes = await request(app)
      .get('/api/fees/due')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(dueRes.status, 200);
    assert.ok(dueRes.body.due.length > 0);
    assert.ok(dueRes.body.due.every((d) => d.batch === 'Normal Tuition'));

    // Weekly test create & marks entry with AB
    const testCreate = await request(app)
      .post('/api/tests')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', name: 'Week 4 Assessment', maxMarks: 25 });
    assert.equal(testCreate.status, 201);
    const testId = testCreate.body.test.testId;

    const marksSave = await request(app)
      .post(`/api/tests/${testId}/marks`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        entries: [
          { studentId: 'KAL-S-0001', marks: 24 },
          { studentId: 'KAL-S-0002', marks: 20 },
          { studentId: 'KAL-S-0003', marks: 'AB' },
        ],
      });
    assert.equal(marksSave.status, 200);
    assert.equal(marksSave.body.stats.appeared, 2);
    assert.equal(marksSave.body.stats.absent, 1);
    assert.equal(marksSave.body.stats.classAverage, 22);
    const top = marksSave.body.rows.find((r) => r.studentId === 'KAL-S-0001');
    assert.equal(top.rank, 1);
    assert.equal(top.percentage, 96);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Super Admin can edit and delete across fees, points, black marks, tests, attendance, admins, and students', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');

    // 1. Edit and delete Fee receipt for Normal Tuition student KAL-N-0001
    const feeEdit = await request(app)
      .put('/api/fees/KAL-REC-0006')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ amount: 1800, mode: 'UPI', note: 'Updated tuition instalment' });
    assert.equal(feeEdit.status, 200);
    assert.equal(feeEdit.body.receipt.amount, 1800);
    assert.equal(feeEdit.body.summary.mode, 'normal_due');
    assert.equal(feeEdit.body.summary.paidAmount, 1800);

    const feeDel = await request(app)
      .delete('/api/fees/KAL-REC-0006')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(feeDel.status, 200);
    assert.equal(feeDel.body.summary.status, 'Not Paid');

    // 2. Edit and delete Daily point entry
    const ptEdit = await request(app)
      .put('/api/points/PTS-1')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ value: 10, reason: 'Updated score' });
    assert.equal(ptEdit.status, 200);
    assert.equal(ptEdit.body.entry.value, 10);

    const ptDel = await request(app)
      .delete('/api/points/PTS-1')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(ptDel.status, 200);

    // 3. Edit and delete Black mark
    const bmEdit = await request(app)
      .put('/api/blackmarks/BM-1')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Corrected black mark description' });
    assert.equal(bmEdit.status, 200);
    assert.equal(bmEdit.body.blackMark.reason, 'Corrected black mark description');

    const bmDel = await request(app)
      .delete('/api/blackmarks/BM-1')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(bmDel.status, 200);

    // 4. Edit test, clear single student mark, and delete test
    const testEdit = await request(app)
      .put('/api/tests/KAL-TST-0001')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: 'Renamed Test', maxMarks: 60 });
    assert.equal(testEdit.status, 200);
    assert.equal(testEdit.body.test.name, 'Renamed Test');

    const markClear = await request(app)
      .delete('/api/tests/KAL-TST-0001/marks/KAL-S-0001')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(markClear.status, 200);
    assert.equal(
      markClear.body.rows.find((r) => r.studentId === 'KAL-S-0001').marks,
      null
    );

    const testDel = await request(app)
      .delete('/api/tests/KAL-TST-0001')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(testDel.status, 200);

    // 5. Delete attendance record for a batch+date
    const today = todayDateStr();
    await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        batch: 'Reading',
        date: today,
        records: [{ studentId: 'KAL-S-0001', status: 'P' }],
      });
    const attDel = await request(app)
      .delete(`/api/attendance?batch=Reading&date=${today}&studentId=KAL-S-0001`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(attDel.status, 200);
    assert.equal(attDel.body.deletedCount, 1);

    // 6. Create, edit, and delete a second Super Admin
    const admCreate = await request(app)
      .post('/api/admins')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Co Owner',
        username: 'co_owner',
        password: 'Password123',
        role: 'super_admin',
      });
    assert.equal(admCreate.status, 201);
    const admId = admCreate.body.admin.id;

    const admPatch = await request(app)
      .patch(`/api/admins/${admId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: 'Co Owner Updated', role: 'normal_admin' });
    assert.equal(admPatch.status, 200);
    assert.equal(admPatch.body.admin.role, 'normal_admin');

    const admDel = await request(app)
      .delete(`/api/admins/${admId}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(admDel.status, 200);

    // 7. Permanent student delete
    const stuDel = await request(app)
      .delete('/api/students/KAL-S-0008?permanent=true')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(stuDel.status, 200);
    assert.equal(stuDel.body.permanent, true);

    const stuFetch = await request(app)
      .get('/api/students/KAL-S-0008')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(stuFetch.status, 404);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Student registration password, Student Login, read-only Student Dashboard, and strict 403 isolation', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: staffToken } = await loginAs(app, 'staff1', 'Staff@123');
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');

    // Register a Spoken student with custom password set during registration
    const regRes = await request(app)
      .post('/api/students')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        batch: 'Reading',
        fullName: 'Priya Dharshini',
        phone: '9876501234',
        totalFee: 3000,
        password: 'Priya@2026',
      });
    assert.equal(regRes.status, 201);
    const newId = regRes.body.studentId;

    // Student logs in using Student ID (case-insensitive) + registration password
    const stuLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: newId.toLowerCase(), password: 'Priya@2026' });
    assert.equal(stuLogin.status, 200);
    assert.equal(stuLogin.body.user.role, 'student');
    assert.equal(stuLogin.body.user.id, newId);
    const stuToken = stuLogin.body.accessToken;

    // Student can access /api/me/* endpoints
    const myDash = await request(app)
      .get('/api/me/summary')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(myDash.status, 200);
    assert.equal(myDash.body.suspended, false);
    assert.equal(myDash.body.student.studentId, newId);
    assert.equal(myDash.body.student.passwordHash, undefined);
    assert.equal(myDash.body.student.phone, undefined);
    assert.equal(myDash.body.feeSummary.mode, 'spoken');
    assert.equal(myDash.body.feeSummary.paymentType, 'one_time');
    assert.equal(myDash.body.feeSummary.status, 'Not Collected');

    const myAtt = await request(app)
      .get('/api/me/attendance')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(myAtt.status, 200);

    const myPts = await request(app)
      .get('/api/me/points')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(myPts.status, 200);

    const myTests = await request(app)
      .get('/api/me/tests')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(myTests.status, 200);

    const myFees = await request(app)
      .get('/api/me/fees')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(myFees.status, 200);

    // Only Super Admin can change passwords; students get 403
    const pwChange = await request(app)
      .post('/api/me/change-password')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ currentPassword: 'Priya@2026', newPassword: 'StudentChanged1' });
    assert.equal(pwChange.status, 403);

    // Suspended student (KAL-S-0006) sees ONLY stop message + center contact
    const suspLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'KAL-S-0006', password: 'Student@123' });
    assert.equal(suspLogin.status, 200);
    const suspSummary = await request(app)
      .get('/api/me/summary')
      .set('Authorization', `Bearer ${suspLogin.body.accessToken}`);
    assert.equal(suspSummary.status, 200);
    assert.equal(suspSummary.body.suspended, true);
    assert.ok(suspSummary.body.centerContactPhone);
    assert.equal(suspSummary.body.weeklyTests, undefined);

    const suspPts = await request(app)
      .get('/api/me/points')
      .set('Authorization', `Bearer ${suspLogin.body.accessToken}`);
    assert.equal(suspPts.status, 403);

    // Super Admin turning off showBlackMarksToStudents hides blackMarks from /api/me/summary
    await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ showBlackMarksToStudents: false });
    const hiddenBmDash = await request(app)
      .get('/api/me/summary')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(hiddenBmDash.status, 200);
    assert.equal(hiddenBmDash.body.showBlackMarksToStudents, false);
    assert.equal(hiddenBmDash.body.blackMarks.length, 0);

    // Student MUST get 403 Forbidden on ALL admin/staff routes
    const adminRoutes = [
      ['get', '/api/dashboard/summary'],
      ['get', '/api/dashboard/batch/Reading'],
      ['get', '/api/attendance?batch=Reading'],
      ['post', '/api/attendance'],
      ['get', '/api/students'],
      ['get', '/api/students/KAL-S-0001'],
      ['post', '/api/students'],
      ['get', '/api/reports/attendance'],
      ['get', '/api/fees/due'],
      ['get', '/api/fees/pending'],
      ['get', '/api/settings'],
    ];
    for (const [m, u] of adminRoutes) {
      const r = await request(app)[m](u).set('Authorization', `Bearer ${stuToken}`);
      assert.equal(r.status, 403, `Expected 403 for student on ${m.toUpperCase()} ${u}`);
    }

    // Super Admin can reset student password and student can log in with new password
    const resetRes = await request(app)
      .put(`/api/students/${newId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ newPassword: 'NewPass99' });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.student.passwordHash, undefined);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ username: newId, password: 'NewPass99' });
    assert.equal(relogin.status, 200);

    // Super Admin can load dedicated Batch Dashboards for Reading, Spoken, Advance, Normal Tuition
    for (const batchName of ['Reading', 'Spoken', 'Advance', 'Normal Tuition']) {
      const bRes = await request(app)
        .get(`/api/dashboard/batch/${encodeURIComponent(batchName)}`)
        .set('Authorization', `Bearer ${superToken}`);
      assert.equal(bRes.status, 200);
      assert.equal(bRes.body.batch, batchName);
      assert.ok(Array.isArray(bRes.body.students));
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('7. Leave / Holiday days are excluded from all attendance counts, reports, and Student Portal', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');
    const { accessToken: normalToken } = await loginAs(app, 'staff1', 'Staff@123');

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Create a clean student in Reading batch with zero pre-existing attendance in 2025-02
    const createRes = await request(app)
      .post('/api/students')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        fullName: 'Leave Test Student',
        gender: 'Female',
        dob: '2014-05-05',
        phone: '9876501122',
        schoolName: 'Govt High School',
        standard: '6th Std',
        batch: 'Reading',
        joinedDate: '2025-01-15',
        totalFee: 3000,
        password: 'LeaveStu@1',
      });
    assert.equal(createRes.status, 201);
    const stuId = createRes.body.studentId;

    const stuLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: stuId, password: 'LeaveStu@1' });
    assert.equal(stuLogin.status, 200);
    const stuToken = stuLogin.body.accessToken;

    // Record 2 days in 2025-02: 1 Present, 1 Absent -> 50% (total = 2)
    const d1 = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: '2025-02-03', records: [{ studentId: stuId, status: 'P' }] });
    assert.equal(d1.status, 200);

    const d2 = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: '2025-02-04', records: [{ studentId: stuId, status: 'A' }] });
    assert.equal(d2.status, 200);

    const calBefore = await request(app)
      .get(`/api/attendance/calendar?studentId=${stuId}&month=2025-02`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(calBefore.status, 200);
    assert.equal(calBefore.body.summary.total, 2);
    assert.equal(calBefore.body.summary.percentage, 50);

    // Mark 2025-02-04 as Leave for Reading -> clears prior row and excludes from totals
    const markLeave = await request(app)
      .post('/api/attendance/leave')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: '2025-02-04', reason: 'Pongal Holiday' });
    assert.equal(markLeave.status, 201);
    assert.ok(markLeave.body.clearedAttendance >= 1);

    // Submitting attendance on a Leave Day is rejected (400)
    const blockedAtt = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: '2025-02-04', records: [{ studentId: stuId, status: 'P' }] });
    assert.equal(blockedAtt.status, 400);

    // Sheet shows Leave info
    const sheetRes = await request(app)
      .get('/api/attendance?batch=Reading&date=2025-02-04')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(sheetRes.status, 200);
    assert.equal(sheetRes.body.isLeaveDay, true);
    assert.equal(sheetRes.body.leaveInfo.reason, 'Pongal Holiday');

    // Calendar, batch-stats, student profile, and attendance report all exclude 2025-02-04 -> 1/1 (100%)
    const calAfter = await request(app)
      .get(`/api/attendance/calendar?studentId=${stuId}&month=2025-02`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(calAfter.status, 200);
    assert.equal(calAfter.body.summary.total, 1);
    assert.equal(calAfter.body.summary.present, 1);
    assert.equal(calAfter.body.summary.absent, 0);
    assert.equal(calAfter.body.summary.percentage, 100);
    assert.equal(calAfter.body.leaveDays.length, 1);

    const statsAfter = await request(app)
      .get('/api/attendance/batch-stats?batch=Reading&month=2025-02')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(statsAfter.status, 200);
    const stuStat = statsAfter.body.students.find((s) => s.studentId === stuId);
    assert.equal(stuStat.total, 1);
    assert.equal(stuStat.percentage, 100);
    assert.equal(statsAfter.body.leaveDays.length, 1);

    const repRes = await request(app)
      .get('/api/reports/attendance?date=2025-02-04&month=2025-02&batch=Reading')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(repRes.status, 200);
    assert.equal(repRes.body.batchSummary[0].isLeave, true);
    assert.equal(repRes.body.batchSummary[0].leaveReason, 'Pongal Holiday');
    const repStu = repRes.body.students.find((s) => s.studentId === stuId);
    assert.equal(repStu.todayStatus, 'Leave');
    assert.equal(repStu.monthTotalDays, 1);
    assert.equal(repStu.monthPercentage, 100);

    const profileRes = await request(app)
      .get(`/api/students/${stuId}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.attendanceSummary.total, 1);
    assert.equal(profileRes.body.attendanceSummary.percentage, 100);

    // Mark today as Leave across ALL batches -> dashboards and Student Portal show Leave & do not count today
    const allLeave = await request(app)
      .post('/api/attendance/leave')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: today, reason: 'Heavy Rain', applyToAllBatches: true });
    assert.equal(allLeave.status, 201);

    const dashSummary = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(dashSummary.status, 200);
    assert.ok(dashSummary.body.batches.every((b) => b.isLeaveToday === true));

    const spokenDash = await request(app)
      .get('/api/dashboard/batch/Spoken')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(spokenDash.status, 200);
    assert.equal(spokenDash.body.today.isLeaveToday, true);
    assert.equal(spokenDash.body.today.leaveReason, 'Heavy Rain');

    const meSummary = await request(app)
      .get('/api/me/summary')
      .set('Authorization', `Bearer ${stuToken}`);
    assert.equal(meSummary.status, 200);
    assert.equal(meSummary.body.todayAttendance.status, 'LEAVE');
    assert.equal(meSummary.body.todayAttendance.leaveReason, 'Heavy Rain');
    assert.ok(meSummary.body.attendanceSummary.monthLeaveDays.some((l) => l.date === today));
    assert.equal(meSummary.body.attendanceSummary.total, 1);
    assert.equal(meSummary.body.attendanceSummary.percentage, 100);

    // Permissions: Normal Admin gets 403 on past-date leave/cancel; Student gets 403 always
    const normalPastLeave = await request(app)
      .post('/api/attendance/leave')
      .set('Authorization', `Bearer ${normalToken}`)
      .send({ batch: 'Reading', date: '2025-02-10', reason: 'Past' });
    assert.equal(normalPastLeave.status, 403);

    const normalPastCancel = await request(app)
      .delete('/api/attendance/leave?batch=Reading&date=2025-02-04')
      .set('Authorization', `Bearer ${normalToken}`);
    assert.equal(normalPastCancel.status, 403);

    const stuLeavePost = await request(app)
      .post('/api/attendance/leave')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ batch: 'Reading', date: today, reason: 'Fake' });
    assert.equal(stuLeavePost.status, 403);

    // Super Admin cancels Leave for 2025-02-04 -> attendance can be marked & counted again
    const cancelRes = await request(app)
      .delete('/api/attendance/leave?batch=Reading&date=2025-02-04')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.removedCount, 1);

    const d2Again = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ batch: 'Reading', date: '2025-02-04', records: [{ studentId: stuId, status: 'A' }] });
    assert.equal(d2Again.status, 200);

    const calFinal = await request(app)
      .get(`/api/attendance/calendar?studentId=${stuId}&month=2025-02`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(calFinal.status, 200);
    assert.equal(calFinal.body.summary.total, 2);
    assert.equal(calFinal.body.summary.percentage, 50);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('8. Google Apps Script adapter, Settings sync endpoints, and unsigned Cloudinary upload', async () => {
  // 1) AppsScriptAdapter clear error when Google returns blank/HTML script response
  const unreadyAdapter = new AppsScriptAdapter(
    {
      appsScriptUrl: 'https://script.google.com/macros/s/fake/exec',
      spreadsheetId: 'SHEET123',
    },
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => '<html><body>Error The script completed but did not return anything.</body></html>',
      }),
    }
  );
  const badPing = await unreadyAdapter.ping();
  assert.equal(badPing.ok, false);
  assert.match(badPing.error, /Code\.gs/i);

  // 2) Full simulated Apps Script backend: starts unready -> falls back to local -> becomes ready -> syncs & activates
  let scriptReady = false;
  let storedTabs = null;
  const mockScriptFetch = async (_url, opts) => {
    if (!scriptReady) {
      return {
        ok: true,
        status: 200,
        text: async () => 'Error The script completed but did not return anything.',
      };
    }
    const body = JSON.parse(opts.body);
    if (body.action === 'ping') {
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            ok: true,
            spreadsheetId: body.spreadsheetId,
            spreadsheetName: 'Kalai Sheet',
            tabs: ['Students_Spoken', 'Students_Normal', 'Users'],
          }),
      };
    }
    if (body.action === 'writeAll') {
      storedTabs = body.tabs;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, updatedTabs: Object.keys(body.tabs).length }),
      };
    }
    if (body.action === 'readAll') {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, tabs: storedTabs || {} }),
      };
    }
    return {
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ ok: false, error: 'Unknown action' }),
    };
  };

  const { app, db, tempDir } = await setupTestApp({
    driver: 'auto',
    sheetsConfig: {
      spreadsheetId: '15zNFz95SXRIGBY_iosCTp1PwSrepxp1nVZuxdeLhesU',
      appsScriptUrl: 'https://script.google.com/macros/s/fake/exec',
    },
    fetchImpl: mockScriptFetch,
  });

  try {
    // Falls back to local cleanly when Code.gs is not ready yet
    assert.equal(db.driver, 'local');
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');
    const { accessToken: normalToken } = await loginAs(app, 'staff1', 'Staff@123');

    // RBAC: Normal Admin blocked from sheets test & sync
    const normalTest = await request(app)
      .post('/api/settings/sheets/test')
      .set('Authorization', `Bearer ${normalToken}`);
    assert.equal(normalTest.status, 403);

    const normalSync = await request(app)
      .post('/api/settings/sheets/sync')
      .set('Authorization', `Bearer ${normalToken}`);
    assert.equal(normalSync.status, 403);

    // Super Admin sees unready status initially
    const beforeTest = await request(app)
      .post('/api/settings/sheets/test')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(beforeTest.status, 200);
    assert.equal(beforeTest.body.ok, false);

    // Flip Code.gs ready -> sync local DB to simulated Google Sheet & switch active driver
    scriptReady = true;
    const syncRes = await request(app)
      .post('/api/settings/sheets/sync')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.body.ok, true);
    assert.equal(syncRes.body.driver, 'apps_script');
    assert.ok(storedTabs?.Students_Spoken?.length > 1);
    assert.ok(storedTabs?.Holidays);

    // Roundtrip read from simulated Google Sheet preserves data and types
    db.invalidateCache();
    const fromSheet = await db.read();
    assert.ok(fromSheet.Users.some((u) => u.username === 'kalai_owner'));
    assert.ok(fromSheet.Students_Spoken.length >= 6);
    assert.ok(typeof fromSheet.Settings.blackMarkWarnAt === 'number');

    // 3) Unsigned Cloudinary photo upload sends upload_preset & returns secure_url
    let capturedEndpoint = '';
    let capturedPreset = '';
    const photoUrl = await saveStudentPhoto(
      {
        buffer: Buffer.from('fake-image-bytes'),
        mimetype: 'image/png',
        originalname: 'avatar.png',
      },
      {
        forceRemote: true,
        cloudinaryConfig: { cloudName: 'decqoj3bz', uploadPreset: 'decqoj3bz' },
        fetchImpl: async (url, init) => {
          capturedEndpoint = url;
          capturedPreset = init.body.get('upload_preset');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              secure_url: 'https://res.cloudinary.com/decqoj3bz/image/upload/v1/kalai-tuition/students/demo.png',
            }),
          };
        },
      }
    );
    assert.equal(capturedEndpoint, 'https://api.cloudinary.com/v1_1/decqoj3bz/image/upload');
    assert.equal(capturedPreset, 'decqoj3bz');
    assert.equal(
      photoUrl,
      'https://res.cloudinary.com/decqoj3bz/image/upload/v1/kalai-tuition/students/demo.png'
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('9. Security, validation, leave splitting, and regression guards', async () => {
  const { app, tempDir } = await setupTestApp();
  try {
    const { accessToken: superToken } = await loginAs(app, 'kalai_owner', 'Kalai@2026');
    const staffAuth = await loginAs(app, 'staff1', 'Staff@123');

    // Reinstate must never leak passwordHash
    const bm = await request(app)
      .post('/api/blackmarks')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ studentId: 'KAL-S-0005', reason: 'Test suspension' });
    assert.equal(bm.status, 201);
    const rein = await request(app)
      .post('/api/students/KAL-S-0005/reinstate')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Cleared', revokeMarks: true });
    assert.equal(rein.status, 200);
    assert.equal(rein.body.student.passwordHash, undefined);

    // Status filter handles both raw 'Active Suspended' (+ decoded by query parser) and '%2B'
    const bmStudents = await request(app)
      .get('/api/students?status=Active+Suspended')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(bmStudents.status, 200);
    assert.ok(bmStudents.body.students.length >= 8);

    // Fractional fee < 0.5 rejected instead of saving ₹0 receipt
    const tinyFee = await request(app)
      .post('/api/students/KAL-N-0001/fees')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ amount: 0.4, mode: 'Cash' });
    assert.equal(tinyFee.status, 400);

    // Malformed JSON returns 400 instead of 500
    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    assert.equal(badJson.status, 400);

    // Points CSV period filename is strictly whitelisted
    const csvRes = await request(app)
      .get('/api/reports/points?period=foo%22%3Bevil&format=csv')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers['content-disposition'], /kalai-points-month\.csv/);

    // Admin username cannot collide with existing studentId
    const collideAdm = await request(app)
      .post('/api/admins')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: 'Collision', username: 'kal-s-0001', password: 'Password123', role: 'normal_admin' });
    assert.equal(collideAdm.status, 409);

    // Logout revokes both access and refresh tokens immediately
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${staffAuth.accessToken}`);
    assert.equal(logoutRes.status, 200);
    const afterLogoutMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staffAuth.accessToken}`);
    assert.equal(afterLogoutMe.status, 401);
    const afterLogoutRefresh = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: staffAuth.refreshToken });
    assert.equal(afterLogoutRefresh.status, 401);

    // Standard input cleaning & Normal Tuition attendance standard field
    const normCreate = await request(app)
      .post('/api/students')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        batch: 'Normal Tuition',
        fullName: 'Std Normalize Check',
        standard: ' 6 ',
        monthlyFee: 1100,
        password: 'Password123',
      });
    assert.equal(normCreate.status, 201);
    assert.equal(normCreate.body.student.standard, '6th Std');

    const normAttGet = await request(app)
      .get(`/api/attendance?batch=${encodeURIComponent('Normal Tuition')}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(normAttGet.status, 200);
    assert.equal(
      normAttGet.body.students.find((s) => s.studentId === normCreate.body.studentId)?.standard,
      '6th Std'
    );

    // ALL-batch leave cancelled for one batch splits cleanly to keep the other 3 batches on leave
    const today = todayDateStr();
    const markLeaveAll = await request(app)
      .post('/api/attendance/leave')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ date: today, reason: 'Festival', applyToAllBatches: true });
    assert.equal(markLeaveAll.status, 201);
    const cancelReading = await request(app)
      .delete(`/api/attendance/leave?batch=Reading&date=${today}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(cancelReading.status, 200);
    const readingAtt = await request(app)
      .get(`/api/attendance?batch=Reading&date=${today}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(readingAtt.body.isLeaveDay, false);
    const spokenAtt = await request(app)
      .get(`/api/attendance?batch=Spoken&date=${today}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(spokenAtt.body.isLeaveDay, true);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('10. Code.gs bridge matches sheetSchemas and handles setup, writeAll, readAll, readTab, and secret auth', async () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const codeGsPath = path.resolve(__dirname, '../google-apps-script/Code.gs');
  const gsSource = await fs.readFile(codeGsPath, 'utf8');

  const sheetsMap = new Map();
  const makeMockSheet = (name, initialGrid = []) => {
    const grid = initialGrid.map((r) => r.slice());
    const hiddenCols = [];
    return {
      getName: () => name,
      getLastRow: () => grid.length,
      getLastColumn: () => grid.reduce((m, r) => Math.max(m, r.length), 0),
      setFrozenRows: () => {},
      hideColumns: (col) => hiddenCols.push(col),
      deleteRow: (rowNum) => grid.splice(rowNum - 1, 1),
      _getHiddenCols: () => hiddenCols,
      _getGrid: () => grid,
      getRange: (row, col, numRows, numCols) => ({
        setNumberFormat: () => {},
        setBackground: () => {},
        setFontColor: () => {},
        setFontWeight: () => {},
        setVerticalAlignment: () => {},
        clearContent: () => {
          for (let r = row - 1; r < row - 1 + numRows; r++) {
            if (!grid[r]) continue;
            for (let c = col - 1; c < col - 1 + numCols; c++) {
              grid[r][c] = '';
            }
          }
        },
        getDisplayValues: () => {
          const out = [];
          for (let r = row - 1; r < row - 1 + numRows; r++) {
            const src = grid[r] || [];
            const line = [];
            for (let c = col - 1; c < col - 1 + numCols; c++) {
              line.push(src[c] === undefined || src[c] === null ? '' : String(src[c]));
            }
            out.push(line);
          }
          return out;
        },
        setValues: (vals) => {
          for (let r = 0; r < numRows; r++) {
            const targetRow = row - 1 + r;
            if (!grid[targetRow]) grid[targetRow] = [];
            for (let c = 0; c < numCols; c++) {
              grid[targetRow][col - 1 + c] = vals[r]?.[c] ?? '';
            }
          }
        },
      }),
    };
  };

  sheetsMap.set(
    'Points',
    makeMockSheet('Points', [
      ['id', 'date', 'studentId', 'type', 'value', 'reason', 'enteredBy', 'createdAt'],
      ['PTS-1', '2026-12-01', 'KAL-S-0001', 'performance', '9', 'Good', 'kalai_owner', '2026-12-01T00:00:00Z'],
      ['', '', '', '', '', '', '', ''],
    ])
  );

  let scriptProps = {};
  const mockSpreadsheet = {
    getId: () => '15zNFz95SXRIGBY_iosCTp1PwSrepxp1nVZuxdeLhesU',
    getName: () => 'Kalai Sheet',
    getSpreadsheetTimeZone: () => 'Asia/Kolkata',
    getSheets: () => Array.from(sheetsMap.values()),
    getSheetByName: (n) => sheetsMap.get(n) || null,
    insertSheet: (n) => {
      const s = makeMockSheet(n, []);
      sheetsMap.set(n, s);
      return s;
    },
  };

  const exportsObj = vm.runInNewContext(
    `${gsSource}\n;({ TAB_SCHEMAS, DEFAULT_SETTINGS, doGet, doPost })`,
    {
      SpreadsheetApp: {
        openById: () => mockSpreadsheet,
        getActiveSpreadsheet: () => mockSpreadsheet,
        flush: () => {},
      },
      ContentService: {
        MimeType: { JSON: 'application/json' },
        createTextOutput: (text) => ({
          setMimeType: () => ({ getContent: () => text }),
        }),
      },
      LockService: {
        getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }),
      },
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: (k) => scriptProps[k] || '' }),
      },
    }
  );

  assert.deepEqual(Object.keys(exportsObj.TAB_SCHEMAS), Object.keys(TAB_SCHEMAS));
  for (const tab of Object.keys(TAB_SCHEMAS)) {
    assert.deepEqual([...exportsObj.TAB_SCHEMAS[tab]], TAB_SCHEMAS[tab], `Column mismatch on ${tab}`);
  }
  assert.deepEqual(Object.keys(exportsObj.DEFAULT_SETTINGS).sort(), Object.keys(DEFAULT_SETTINGS).sort());

  const parseOut = (res) => JSON.parse(res.getContent());
  const pingRes = parseOut(
    exportsObj.doPost({ postData: { contents: JSON.stringify({ action: 'ping' }) } })
  );
  assert.equal(pingRes.ok, true);
  assert.equal(pingRes.version, '2.0.0');
  assert.equal(pingRes.tabs.length, 12);
  assert.ok(sheetsMap.get('Points')._getGrid()[0].includes('updatedAt'));

  // readAll before writeAll trims trailing empty rows from Points
  const initialRead = parseOut(exportsObj.doGet({ parameter: { action: 'readAll' } }));
  assert.equal(initialRead.ok, true);
  assert.equal(initialRead.tabs.Points.length, 2);

  const badWriteRes = parseOut(
    exportsObj.doPost({ postData: { contents: JSON.stringify({ action: 'writeAll', tabs: null }) } })
  );
  assert.equal(badWriteRes.ok, false);

  const tabGrid = storeToTabRows({
    ...Object.fromEntries(Object.keys(TAB_SCHEMAS).map((k) => [k, []])),
    Users: [{ id: 'USR-1', username: 'kalai_owner', name: 'Owner', phone: '9840112233', role: 'super_admin', passwordHash: 'hash', active: true, createdAt: '2026-12-01', updatedAt: '' }],
    Settings: DEFAULT_SETTINGS,
  });
  const writeRes = parseOut(
    exportsObj.doPost({
      postData: { contents: JSON.stringify({ action: 'writeAll', tabs: tabGrid }) },
    })
  );
  assert.equal(writeRes.ok, true);
  assert.equal(writeRes.updatedTabs, 12);
  assert.equal(writeRes.rowCounts.Users, 1);
  assert.ok(sheetsMap.get('Users')._getHiddenCols().length >= 1);

  const readAllRes = parseOut(exportsObj.doGet({ parameter: { action: 'readAll' } }));
  assert.equal(readAllRes.ok, true);
  assert.equal(readAllRes.tabs.Points.length, 1);

  const readTabRes = parseOut(exportsObj.doGet({ parameter: { action: 'readTab', tab: 'Users' } }));
  assert.equal(readTabRes.ok, true);
  assert.equal(readTabRes.rows.length, 2);

  // test & direct upsertStudent create/update paths
  const testActionRes = parseOut(
    exportsObj.doPost({ postData: { contents: JSON.stringify({ action: 'test' }) } })
  );
  assert.equal(testActionRes.ok, true);

  const createdNorm = parseOut(
    exportsObj.doPost({
      postData: {
        contents: JSON.stringify({
          action: 'upsertStudent',
          student: { fullName: 'Aarav Kumar', batch: 'Normal Tuition', standard: ' 8 ', monthlyFee: 1200 },
        }),
      },
    })
  );
  assert.equal(createdNorm.ok, true, createdNorm.error);
  assert.equal(createdNorm.actionType, 'created');
  assert.equal(createdNorm.studentId, 'KAL-N-0001');
  assert.equal(createdNorm.standard, '8th Std');

  const updatedNorm = parseOut(
    exportsObj.doPost({
      postData: {
        contents: JSON.stringify({
          action: 'upsertStudent',
          student: { studentId: 'KAL-N-0001', monthlyFee: 1500 },
        }),
      },
    })
  );
  assert.equal(updatedNorm.ok, true);
  assert.equal(updatedNorm.actionType, 'updated');
  assert.equal(sheetsMap.get('Students_Normal').getLastRow(), 2);

  scriptProps = { KALAI_SECRET: 'my-secret-key' };
  const unauthRes = parseOut(
    exportsObj.doPost({ postData: { contents: JSON.stringify({ action: 'readAll', secret: 'wrong' }) } })
  );
  assert.equal(unauthRes.ok, false);
  assert.match(unauthRes.error, /Unauthorized/i);
});
