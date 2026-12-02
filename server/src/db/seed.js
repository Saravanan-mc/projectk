import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'url';
import { db as defaultDb } from './index.js';
import { todayDateStr } from '../utils/validation.js';

function daysAgo(n) {
  const dt = new Date();
  dt.setDate(dt.getDate() - n);
  return todayDateStr(dt);
}

export async function ensureSeeded(database = defaultDb, { force = false } = {}) {
  const current = await database.read();
  if (!force && current.Users.length > 0) {
    // Backfill missing passwordHash or monthlyFee on existing records
    const missingPass = [
      ...current.Students_Spoken,
      ...current.Students_Normal,
    ].some((s) => !s.passwordHash);
    const missingMonthlyFee = current.Students_Normal.some(
      (s) => s.monthlyFee === undefined
    );
    if (missingPass || missingMonthlyFee) {
      const studentHash = missingPass ? await bcrypt.hash('Student@123', 10) : '';
      await database.transact((draft) => {
        for (const s of draft.Students_Spoken) {
          if (!s.passwordHash) s.passwordHash = studentHash;
        }
        for (const s of draft.Students_Normal) {
          if (!s.passwordHash) s.passwordHash = studentHash;
          if (s.monthlyFee === undefined) s.monthlyFee = 1200;
        }
      });
    }
    return false;
  }

  const nowIso = new Date().toISOString();
  const superHash = await bcrypt.hash('Kalai@2026', 10);
  const staffHash = await bcrypt.hash('Staff@123', 10);
  const studentHash = await bcrypt.hash('Student@123', 10);

  await database.transact((draft) => {
    draft.Users = [
      {
        id: 'USR-SUPER-1',
        username: 'kalai_owner',
        name: 'Kalaiselvan M',
        phone: '9840112233',
        role: 'super_admin',
        passwordHash: superHash,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'USR-STAFF-1',
        username: 'staff1',
        name: 'Divya Priya',
        phone: '9840223344',
        role: 'normal_admin',
        passwordHash: staffHash,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    draft.Students_Spoken = [
      {
        studentId: 'KAL-S-0001',
        fullName: 'Aarav Sundaram',
        gender: 'Male',
        dob: '2013-05-14',
        batch: 'Reading',
        educationType: 'School',
        standard: '7th Std',
        degreeName: '',
        joiningDate: daysAgo(60),
        fatherName: 'Sundaram R',
        fatherOccupation: 'Accountant',
        motherName: 'Lakshmi S',
        motherOccupation: 'Homemaker',
        phone: '9841001001',
        address: '12 Gandhi Nagar, Madurai',
        totalFee: 3000,
        notes: 'Good reading pace, improving pronunciation.',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0002',
        fullName: 'Keerthana Balaji',
        gender: 'Female',
        dob: '2012-11-02',
        batch: 'Reading',
        educationType: 'School',
        standard: '8th Std',
        degreeName: '',
        joiningDate: daysAgo(55),
        fatherName: 'Balaji K',
        fatherOccupation: 'Textiles',
        motherName: 'Meena B',
        motherOccupation: 'Tailor',
        phone: '9841001002',
        address: '45 Anna Salai, Madurai',
        totalFee: 3000,
        notes: '',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0003',
        fullName: 'Harish Kumar',
        gender: 'Male',
        dob: '2014-02-21',
        batch: 'Reading',
        educationType: 'School',
        standard: '6th Std',
        degreeName: '',
        joiningDate: daysAgo(40),
        fatherName: 'Kumar P',
        fatherOccupation: 'Electrician',
        motherName: 'Selvi K',
        motherOccupation: 'Homemaker',
        phone: '9841001003',
        address: '8 Kamarajar Street, Madurai',
        totalFee: 3000,
        notes: 'Needs reminder on homework regularity.',
        photoUrl: '',
        status: 'Active',
        createdBy: 'staff1',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0004',
        fullName: 'Nithya Srikanth',
        gender: 'Female',
        dob: '2010-08-19',
        batch: 'Spoken',
        educationType: 'School',
        standard: '10th Std',
        degreeName: '',
        joiningDate: daysAgo(75),
        fatherName: 'Srikanth V',
        fatherOccupation: 'Bank Clerk',
        motherName: 'Revathi S',
        motherOccupation: 'Teacher',
        phone: '9841001004',
        address: '21 KK Nagar, Madurai',
        totalFee: 4500,
        notes: 'Confident speaker, leads group talks.',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0005',
        fullName: 'Praveen Raj',
        gender: 'Male',
        dob: '2009-04-09',
        batch: 'Spoken',
        educationType: 'School',
        standard: '11th Std',
        degreeName: '',
        joiningDate: daysAgo(70),
        fatherName: 'Rajendran M',
        fatherOccupation: 'Driver',
        motherName: 'Valli R',
        motherOccupation: 'Homemaker',
        phone: '9841001005',
        address: '3 Nehru Colony, Madurai',
        totalFee: 4500,
        notes: 'Warning: repeated disruption in class.',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0006',
        fullName: 'Santhosh Murugan',
        gender: 'Male',
        dob: '2007-01-25',
        batch: 'Spoken',
        educationType: 'College',
        standard: '',
        degreeName: 'B.Com 1st Year',
        joiningDate: daysAgo(85),
        fatherName: 'Murugan S',
        fatherOccupation: 'Shop Owner',
        motherName: 'Anitha M',
        motherOccupation: 'Homemaker',
        phone: '9841001006',
        address: '78 Periyar Bus Stand Rd, Madurai',
        totalFee: 4500,
        notes: 'Auto-suspended after 6 black marks.',
        photoUrl: '',
        status: 'Suspended',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0007',
        fullName: 'Dharshini Natarajan',
        gender: 'Female',
        dob: '2006-07-11',
        batch: 'Advance',
        educationType: 'College',
        standard: '',
        degreeName: 'B.Sc Computer Science',
        joiningDate: daysAgo(90),
        fatherName: 'Natarajan T',
        fatherOccupation: 'Engineer',
        motherName: 'Geetha N',
        motherOccupation: 'Nurse',
        phone: '9841001007',
        address: '19 Anna Nagar, Madurai',
        totalFee: 6000,
        notes: 'Preparing for campus interviews.',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-S-0008',
        fullName: 'Vigneshwaran P',
        gender: 'Male',
        dob: '2005-12-03',
        batch: 'Advance',
        educationType: 'College',
        standard: '',
        degreeName: 'B.A English',
        joiningDate: daysAgo(50),
        fatherName: 'Palanisamy R',
        fatherOccupation: 'Farmer',
        motherName: 'Kala P',
        motherOccupation: 'Homemaker',
        phone: '9841001008',
        address: '54 Thirunagar, Madurai',
        totalFee: 6000,
        notes: '',
        photoUrl: '',
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    draft.Students_Normal = [
      {
        studentId: 'KAL-N-0001',
        fullName: 'Monika Devi',
        standard: '9th Std',
        joiningDate: daysAgo(45),
        gender: 'Female',
        phone: '9842002001',
        address: '10 West Masi St, Madurai',
        monthlyFee: 1200,
        status: 'Active',
        createdBy: 'staff1',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-N-0002',
        fullName: 'Karthik Selvam',
        standard: '10th Std',
        joiningDate: daysAgo(45),
        gender: 'Male',
        phone: '9842002002',
        address: '32 South Veli St, Madurai',
        monthlyFee: 1500,
        status: 'Active',
        createdBy: 'staff1',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        studentId: 'KAL-N-0003',
        fullName: 'Kavya Ramesh',
        standard: '8th Std',
        joiningDate: daysAgo(30),
        gender: 'Female',
        phone: '9842002003',
        address: '6 Simmakkal, Madurai',
        monthlyFee: 1000,
        status: 'Active',
        createdBy: 'kalai_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    for (const s of draft.Students_Spoken) s.passwordHash = studentHash;
    for (const s of draft.Students_Normal) s.passwordHash = studentHash;

    // Attendance history (yesterday & 2 days ago, leaving today fresh/partial so user can mark!)
    const yesterday = daysAgo(1);
    const twoDaysAgo = daysAgo(2);
    draft.Attendance = [
      { date: twoDaysAgo, batch: 'Reading', studentId: 'KAL-S-0001', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: twoDaysAgo, batch: 'Reading', studentId: 'KAL-S-0002', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: twoDaysAgo, batch: 'Reading', studentId: 'KAL-S-0003', status: 'A', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Reading', studentId: 'KAL-S-0001', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Reading', studentId: 'KAL-S-0002', status: 'L', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Reading', studentId: 'KAL-S-0003', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Spoken', studentId: 'KAL-S-0004', status: 'P', markedBy: 'kalai_owner', markedAt: nowIso },
      { date: yesterday, batch: 'Spoken', studentId: 'KAL-S-0005', status: 'A', markedBy: 'kalai_owner', markedAt: nowIso },
      { date: yesterday, batch: 'Advance', studentId: 'KAL-S-0007', status: 'P', markedBy: 'kalai_owner', markedAt: nowIso },
      { date: yesterday, batch: 'Advance', studentId: 'KAL-S-0008', status: 'P', markedBy: 'kalai_owner', markedAt: nowIso },
      { date: yesterday, batch: 'Normal Tuition', studentId: 'KAL-N-0001', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Normal Tuition', studentId: 'KAL-N-0002', status: 'P', markedBy: 'staff1', markedAt: nowIso },
      { date: yesterday, batch: 'Normal Tuition', studentId: 'KAL-N-0003', status: 'A', markedBy: 'staff1', markedAt: nowIso },
    ];

    // Fees: Paid (KAL-S-0001, KAL-S-0007), Partial (KAL-S-0002, KAL-S-0004, KAL-S-0008), Not Paid (KAL-S-0003, KAL-S-0005, KAL-S-0006)
    draft.Fees = [
      { receiptNo: 'KAL-REC-0001', studentId: 'KAL-S-0001', amount: 3000, date: daysAgo(55), mode: 'UPI', note: 'Full term fee', enteredBy: 'kalai_owner', createdAt: nowIso },
      { receiptNo: 'KAL-REC-0002', studentId: 'KAL-S-0002', amount: 1500, date: daysAgo(50), mode: 'Cash', note: '1st instalment', enteredBy: 'kalai_owner', createdAt: nowIso },
      { receiptNo: 'KAL-REC-0003', studentId: 'KAL-S-0004', amount: 2500, date: daysAgo(30), mode: 'UPI', note: '1st instalment', enteredBy: 'kalai_owner', createdAt: nowIso },
      { receiptNo: 'KAL-REC-0004', studentId: 'KAL-S-0007', amount: 6000, date: daysAgo(60), mode: 'UPI', note: 'Paid in full', enteredBy: 'kalai_owner', createdAt: nowIso },
      { receiptNo: 'KAL-REC-0005', studentId: 'KAL-S-0008', amount: 2000, date: daysAgo(20), mode: 'Cash', note: 'Advance booking', enteredBy: 'kalai_owner', createdAt: nowIso },
      { receiptNo: 'KAL-REC-0006', studentId: 'KAL-N-0001', amount: 1200, date: daysAgo(20), mode: 'Cash', note: 'Month 1 tuition fee', enteredBy: 'kalai_owner', createdAt: nowIso },
    ];

    // Daily Points
    draft.Points = [
      { id: 'PTS-1', date: yesterday, studentId: 'KAL-S-0001', type: 'performance', value: 9, reason: 'Fluency reading drill', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-2', date: yesterday, studentId: 'KAL-S-0001', type: 'discipline', value: 3, reason: 'Helped peers', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-3', date: yesterday, studentId: 'KAL-S-0002', type: 'performance', value: 8, reason: 'Story reading', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-4', date: yesterday, studentId: 'KAL-S-0004', type: 'performance', value: 10, reason: 'Roleplay leadership', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-5', date: yesterday, studentId: 'KAL-S-0004', type: 'discipline', value: 4, reason: 'Punctual & helpful', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-6', date: yesterday, studentId: 'KAL-S-0005', type: 'discipline', value: -2, reason: 'Interrupted speaker', enteredBy: 'kalai_owner', createdAt: nowIso },
      { id: 'PTS-7', date: yesterday, studentId: 'KAL-S-0007', type: 'performance', value: 9, reason: 'Mock interview', enteredBy: 'kalai_owner', createdAt: nowIso },
    ];

    // Black Marks: Harish (3 -> Yellow Warning), Praveen (5 -> Red Alert), Santhosh (6 -> Auto-Suspended)
    draft.BlackMarks = [
      { id: 'BM-1', date: daysAgo(25), studentId: 'KAL-S-0003', reason: 'Repeatedly skipped reading practice', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-2', date: daysAgo(15), studentId: 'KAL-S-0003', reason: 'Used phone during class', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-3', date: daysAgo(4), studentId: 'KAL-S-0003', reason: 'Unprepared for oral drill', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },

      { id: 'BM-4', date: daysAgo(30), studentId: 'KAL-S-0005', reason: 'Disrespectful tone', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-5', date: daysAgo(22), studentId: 'KAL-S-0005', reason: 'Disturbed batchmates', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-6', date: daysAgo(14), studentId: 'KAL-S-0005', reason: 'Refused speaking activity', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-7', date: daysAgo(8), studentId: 'KAL-S-0005', reason: 'Left early without permission', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-8', date: daysAgo(2), studentId: 'KAL-S-0005', reason: 'Argument during group work', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },

      { id: 'BM-9', date: daysAgo(40), studentId: 'KAL-S-0006', reason: 'Continuous absence without notice', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-10', date: daysAgo(33), studentId: 'KAL-S-0006', reason: 'Using mobile inside hall', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-11', date: daysAgo(26), studentId: 'KAL-S-0006', reason: 'Disrupted class twice', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-12', date: daysAgo(18), studentId: 'KAL-S-0006', reason: 'Misbehaved with staff', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-13', date: daysAgo(11), studentId: 'KAL-S-0006', reason: 'Skipped test intentionally', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
      { id: 'BM-14', date: daysAgo(5), studentId: 'KAL-S-0006', reason: 'Final warning breach', enteredBy: 'kalai_owner', revoked: false, revokedBy: '', revokedAt: '', revokeReason: '', createdAt: nowIso },
    ];

    // Weekly Tests across weeks for progress chart
    draft.Tests = [
      { testId: 'KAL-TST-0001', batch: 'Reading', name: 'Week 1 Phonics & Reading', date: daysAgo(21), maxMarks: 50, createdBy: 'kalai_owner', createdAt: nowIso },
      { testId: 'KAL-TST-0002', batch: 'Reading', name: 'Week 2 Comprehension', date: daysAgo(14), maxMarks: 50, createdBy: 'kalai_owner', createdAt: nowIso },
      { testId: 'KAL-TST-0003', batch: 'Reading', name: 'Week 3 Vocabulary & Fluency', date: daysAgo(7), maxMarks: 50, createdBy: 'kalai_owner', createdAt: nowIso },
      { testId: 'KAL-TST-0004', batch: 'Spoken', name: 'Grammar & Tenses Test', date: daysAgo(7), maxMarks: 50, createdBy: 'kalai_owner', createdAt: nowIso },
    ];

    draft.TestMarks = [
      { testId: 'KAL-TST-0001', studentId: 'KAL-S-0001', marks: 41, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0001', studentId: 'KAL-S-0002', marks: 44, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0001', studentId: 'KAL-S-0003', marks: 32, enteredBy: 'kalai_owner', updatedAt: nowIso },

      { testId: 'KAL-TST-0002', studentId: 'KAL-S-0001', marks: 44, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0002', studentId: 'KAL-S-0002', marks: 42, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0002', studentId: 'KAL-S-0003', marks: 'AB', enteredBy: 'kalai_owner', updatedAt: nowIso },

      { testId: 'KAL-TST-0003', studentId: 'KAL-S-0001', marks: 47, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0003', studentId: 'KAL-S-0002', marks: 45, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0003', studentId: 'KAL-S-0003', marks: 36, enteredBy: 'kalai_owner', updatedAt: nowIso },

      { testId: 'KAL-TST-0004', studentId: 'KAL-S-0004', marks: 46, enteredBy: 'kalai_owner', updatedAt: nowIso },
      { testId: 'KAL-TST-0004', studentId: 'KAL-S-0005', marks: 34, enteredBy: 'kalai_owner', updatedAt: nowIso },
    ];

    draft.Holidays = [];
    draft.Settings = {
      ...draft.Settings,
      spokenIdCounter: 8,
      normalIdCounter: 3,
      receiptCounter: 6,
      testCounter: 4,
      blackMarkWarnAt: 3,
      blackMarkAlertAt: 5,
      blackMarkSuspendAbove: 5,
      allowNormalAdminPastAttendance: false,
      showBlackMarksToStudents: true,
      normalFeeCountingMode: 'calendar',
      centerContactPhone: '9840112233',
      academicYear: '2026-2027',
      autoLogoutMinutes: 30,
    };

    draft.AuditLog = [
      {
        id: 'AUD-SEED-1',
        timestamp: nowIso,
        user: 'kalai_owner',
        action: 'SYSTEM_SEEDED',
        target: 'Database',
        details: 'Initialized Kalai Tuition Center demo records',
      },
    ];
  });

  return true;
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  defaultDb
    .init()
    .then(() => ensureSeeded(defaultDb, { force: true }))
    .then(() => {
      console.log('[Kalai Seed] Database seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Kalai Seed] Failed:', err);
      process.exit(1);
    });
}
