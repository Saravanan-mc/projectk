import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, Lock, MessageCircle, Phone } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { StudentPortalLayout } from '../components/StudentPortalLayout';
import { ListSkeleton } from '../components/Skeletons';
import {
  AttendanceCalendar,
  FeeCard,
  NoticesCard,
  PointsCard,
  StatusBanner,
  TestChart,
  TodayCard,
} from '../components/StudentDashboardCards';
import { FeeStatusBadge } from '../components/StatusBadge';
import {
  currentMonthStr,
  formatCurrency,
  formatDisplayDate,
  getInitials,
  telUrl,
  whatsappUrl,
} from '../utils/format';

const TITLE_MAP = {
  overview: 'Student Dashboard',
  attendance: 'My Attendance',
  marks: 'My Marks & Points',
  fees: 'My Fees',
  profile: 'My Profile',
};

export function StudentDashboardPage({ section = 'overview' }) {
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [month, setMonth] = useState(currentMonthStr());
  const [monthAtt, setMonthAtt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/me/summary');
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMonthAttendance = useCallback(async () => {
    try {
      const res = await api.get(
        `/api/me/attendance?month=${encodeURIComponent(month)}`
      );
      setMonthAtt(res);
    } catch {
      // handled cleanly if suspended
    }
  }, [month]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (section === 'attendance') {
      loadMonthAttendance();
    }
  }, [section, loadMonthAttendance]);

  if (loading || !data) {
    return (
      <StudentPortalLayout title={TITLE_MAP[section] || 'Student Portal'}>
        {error ? (
          <div className="card space-y-3 p-5 text-sm font-semibold text-rose-600">
            <div>{error}</div>
            <button
              type="button"
              onClick={loadSummary}
              className="btn-touch min-h-[40px] bg-indigo-600 px-4 text-xs text-white"
            >
              Retry
            </button>
          </div>
        ) : (
          <ListSkeleton rows={5} />
        )}
      </StudentPortalLayout>
    );
  }

  // Suspended Student Rule: sees ONLY the stop message + center's contact number
  if (data.suspended) {
    return (
      <AppShell title="Kalai Tuition Center">
        <div className="card space-y-4 border-2 border-rose-300 bg-rose-50/60 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white">
            <Ban className="h-9 w-9" />
          </div>
          <div>
            <h2 className="text-xl font-black text-rose-800 dark:text-rose-200">
              Account Stopped / Suspended
            </h2>
            <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {data.student.fullName} ({data.student.studentId} · {data.student.batch})
            </p>
          </div>
          <p className="text-sm text-rose-900 dark:text-rose-200">{data.stopMessage}</p>

          {data.centerContactPhone && (
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <a
                href={telUrl(data.centerContactPhone)}
                className="btn-touch bg-indigo-600 text-sm text-white hover:bg-indigo-700"
              >
                <Phone className="h-4 w-4" />
                Call {data.centerContactPhone}
              </a>
              <a
                href={whatsappUrl(
                  data.centerContactPhone,
                  `Vanakkam! Calling regarding suspended student ${data.student.fullName} (${data.student.studentId}).`
                )}
                target="_blank"
                rel="noreferrer"
                className="btn-touch bg-emerald-600 text-sm text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp Center
              </a>
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  const {
    student,
    todayAttendance,
    attendanceSummary,
    feeSummary,
    payments = [],
    pointsSummary,
    showBlackMarksToStudents,
    blackMarks = [],
    activeBlackMarks = 0,
    settings = {},
    weeklyTests = [],
    notices = [],
  } = data;

  return (
    <StudentPortalLayout title={TITLE_MAP[section] || 'Student Dashboard'} student={student}>
      <div className="space-y-4">
        {/* HOME OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-4">
            {/* Simple Student Card */}
            <div className="card flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                {student.photoUrl ? (
                  <img
                    src={student.photoUrl}
                    alt={student.fullName}
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-lg font-black text-white">
                    {getInitials(student.fullName)}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold text-slate-900 dark:text-white">
                    {student.fullName}
                  </h2>
                  <p className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {student.batch} Batch · {student.studentId}
                  </p>
                </div>
              </div>
              <div className="hidden text-right sm:block">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Attendance
                </div>
                <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">
                  {attendanceSummary.percentage}%
                </div>
              </div>
            </div>

            <StatusBanner
              activeBlackMarks={activeBlackMarks}
              warnAt={settings.blackMarkWarnAt}
              limit={settings.blackMarkSuspendAbove}
              showBlackMarks={showBlackMarksToStudents}
              feeSummary={feeSummary}
              onFeesClick={() => navigate('/my/fees')}
            />

            {/* Clean 2-Column Desktop / Single-Column Mobile Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-4">
                <TodayCard todayAttendance={todayAttendance} />

                <AttendanceCalendar
                  month={attendanceSummary.month}
                  days={attendanceSummary.monthDays}
                  leaveDays={attendanceSummary.monthLeaveDays || []}
                  summary={{
                    present: attendanceSummary.monthPresent,
                    absent: attendanceSummary.monthAbsent,
                    late: attendanceSummary.monthLate,
                    total: attendanceSummary.monthTotal,
                    percentage: attendanceSummary.monthPercentage,
                  }}
                  onOpenFull={() => navigate('/my/attendance')}
                />
              </div>

              <div className="space-y-4">
                {student.isSpoken && (
                  <>
                    <PointsCard
                      pointsSummary={pointsSummary}
                      onOpenDetails={() => navigate('/my/marks')}
                    />
                    <TestChart
                      weeklyTests={weeklyTests}
                      onOpenDetails={() => navigate('/my/marks')}
                    />
                  </>
                )}

                <FeeCard
                  feeSummary={feeSummary}
                  onViewReceipts={() => navigate('/my/fees')}
                />

                {notices.length > 0 && <NoticesCard notices={notices} />}
              </div>
            </div>
          </div>
        )}

        {/* ATTENDANCE TAB */}
        {section === 'attendance' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <TodayCard todayAttendance={todayAttendance} />

              <div className="card space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="field-label mb-1">Select Month</label>
                    <input
                      type="month"
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div className="rounded-2xl bg-indigo-50 px-4 py-2.5 text-right dark:bg-indigo-950/60">
                    <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      Overall
                    </div>
                    <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300">
                      {monthAtt?.overall?.percentage ?? attendanceSummary.percentage}%
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                    <div className="text-emerald-700 dark:text-emerald-300">Present</div>
                    <div className="text-base font-black text-emerald-800 dark:text-emerald-200">
                      {monthAtt?.overall?.present ?? attendanceSummary.present}
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5 dark:bg-amber-950/50">
                    <div className="text-amber-700 dark:text-amber-300">Late</div>
                    <div className="text-base font-black text-amber-800 dark:text-amber-200">
                      {monthAtt?.overall?.late ?? attendanceSummary.late}
                    </div>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2.5 dark:bg-rose-950/50">
                    <div className="text-rose-700 dark:text-rose-300">Absent</div>
                    <div className="text-base font-black text-rose-800 dark:text-rose-200">
                      {monthAtt?.overall?.absent ?? attendanceSummary.absent}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              {monthAtt && (
                <AttendanceCalendar
                  month={monthAtt.month}
                  days={monthAtt.days}
                  leaveDays={monthAtt.leaveDays || []}
                  summary={monthAtt.summary}
                />
              )}
            </div>
          </div>
        )}

        {/* MARKS, POINTS & BLACK MARKS TAB */}
        {section === 'marks' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pointsSummary && (
                <div className="card space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Points Breakdown
                    </h3>
                    {pointsSummary.weeklyBatchRank && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        Week Rank #{pointsSummary.weeklyBatchRank}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/40">
                      <div className="font-bold text-indigo-800 dark:text-indigo-200">
                        Performance
                      </div>
                      <div className="mt-1.5 space-y-1">
                        <div className="flex justify-between">
                          <span>Today</span>
                          <strong>{pointsSummary.performance.today}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>This Week</span>
                          <strong>{pointsSummary.performance.week}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>This Month</span>
                          <strong>{pointsSummary.performance.month}</strong>
                        </div>
                        <div className="flex justify-between border-t border-indigo-200 pt-1 dark:border-indigo-800">
                          <span>Overall</span>
                          <strong>{pointsSummary.performance.overall}</strong>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                      <div className="font-bold text-emerald-800 dark:text-emerald-200">
                        Discipline
                      </div>
                      <div className="mt-1.5 space-y-1">
                        <div className="flex justify-between">
                          <span>Today</span>
                          <strong>{pointsSummary.discipline.today}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>This Week</span>
                          <strong>{pointsSummary.discipline.week}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>This Month</span>
                          <strong>{pointsSummary.discipline.month}</strong>
                        </div>
                        <div className="flex justify-between border-t border-emerald-200 pt-1 dark:border-emerald-800">
                          <span>Overall</span>
                          <strong>{pointsSummary.discipline.overall}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <TestChart weeklyTests={weeklyTests} />
            </div>

            {weeklyTests.length > 0 && (
              <div className="card space-y-2 p-4">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Test History
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {weeklyTests
                    .slice()
                    .reverse()
                    .map((t) => (
                      <div
                        key={t.testId}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-800"
                      >
                        <div>
                          <div className="font-bold">{t.name}</div>
                          <div className="text-slate-500">
                            {formatDisplayDate(t.date)} · Class Avg: {t.classAverage}/{t.maxMarks}
                          </div>
                        </div>
                        <div className="text-right font-extrabold text-indigo-700 dark:text-indigo-300">
                          {t.marks === 'AB' ? (
                            <span className="text-rose-600">AB</span>
                          ) : (
                            <>
                              <div>
                                {t.marks}/{t.maxMarks} ({t.percentage}%)
                              </div>
                              {t.rank && (
                                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                  Rank #{t.rank}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {showBlackMarksToStudents && (
              <div className="card space-y-2.5 p-4">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Black Marks ({activeBlackMarks} of {settings.blackMarkSuspendAbove})
                </h3>
                {blackMarks.length === 0 ? (
                  <p className="text-sm text-emerald-600">Clean record — zero black marks.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {blackMarks.map((bm) => (
                      <div
                        key={bm.id}
                        className={`rounded-xl border p-3 text-xs ${
                          bm.revoked
                            ? 'border-slate-200 bg-slate-50 opacity-65 dark:border-slate-800 dark:bg-slate-800'
                            : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30'
                        }`}
                      >
                        <div className="font-bold">{bm.reason}</div>
                        <div className="mt-0.5 text-slate-500">
                          {formatDisplayDate(bm.date)}
                          {bm.revoked ? ` · Revoked (${bm.revokeReason})` : ' · Active'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* FEES TAB */}
        {section === 'fees' && feeSummary && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {feeSummary.mode === 'normal_due' ? 'Monthly Fee & Due' : 'One-Time Payment'}
                </h3>
                <FeeStatusBadge status={feeSummary.status} />
              </div>

              {feeSummary.mode === 'normal_due' ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                    <div className="text-xs text-slate-500">
                      Monthly ({feeSummary.monthsElapsed}m)
                    </div>
                    <div className="text-base font-extrabold">
                      {formatCurrency(feeSummary.monthlyFee)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                    <div className="text-xs text-emerald-700 dark:text-emerald-300">Paid</div>
                    <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(feeSummary.paidAmount)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2.5 dark:bg-rose-950/50">
                    <div className="text-xs text-rose-700 dark:text-rose-300">Due</div>
                    <div className="text-base font-extrabold text-rose-700 dark:text-rose-300">
                      {formatCurrency(feeSummary.dueAmount)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                    <div className="text-xs text-slate-500">One-Time Course Fee</div>
                    <div className="text-base font-extrabold">
                      {formatCurrency(feeSummary.referenceTotalFee)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                    <div className="text-xs text-emerald-700 dark:text-emerald-300">
                      Collected
                    </div>
                    <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(feeSummary.paidAmount)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="card space-y-2.5 p-4">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Payment Receipts ({payments.length})
              </h3>
              {payments.length === 0 ? (
                <p className="text-sm text-slate-500">No fee payments recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {payments.map((p) => (
                    <div
                      key={p.receiptNo}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"
                    >
                      <div>
                        <div className="font-bold">
                          {p.receiptNo} · {p.mode}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatDisplayDate(p.date)}
                          {p.note ? ` · ${p.note}` : ''}
                        </div>
                      </div>
                      <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(p.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PROFILE ("Me") — Read-Only, No Parent Phone, No Student Password Change */}
        {section === 'profile' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="card space-y-2.5 p-4 text-sm">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                My Profile (Read-Only)
              </h3>
              <div className="grid grid-cols-2 gap-y-2 text-xs sm:text-sm">
                <span className="text-slate-500">Name</span>
                <span className="font-bold">{student.fullName}</span>
                <span className="text-slate-500">Student ID</span>
                <span className="font-bold">{student.studentId}</span>
                <span className="text-slate-500">Batch</span>
                <span className="font-semibold">{student.batch}</span>
                <span className="text-slate-500">Joining Date</span>
                <span className="font-semibold">{formatDisplayDate(student.joiningDate)}</span>
                <span className="text-slate-500">Education</span>
                <span className="font-semibold">
                  {student.educationType === 'College'
                    ? student.degreeName || 'College'
                    : student.standard || '—'}
                </span>
                {student.fatherName && (
                  <>
                    <span className="text-slate-500">Father</span>
                    <span className="font-semibold">{student.fatherName}</span>
                  </>
                )}
                {student.motherName && (
                  <>
                    <span className="text-slate-500">Mother</span>
                    <span className="font-semibold">{student.motherName}</span>
                  </>
                )}
              </div>
            </div>

            <div className="card flex flex-col justify-center space-y-2 p-4 text-sm">
              <div className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
                <Lock className="h-4 w-4 text-indigo-600" />
                Account Security
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Your profile details are read-only. Only the Kalai Tuition Center Super Admin can reset or change your login password.
              </p>
            </div>
          </div>
        )}
      </div>
    </StudentPortalLayout>
  );
}
