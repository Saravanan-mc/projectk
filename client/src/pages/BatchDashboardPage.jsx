import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckSquare,
  UserPlus,
  Users,
  Star,
  Award,
  AlertTriangle,
  IndianRupee,
  BarChart3,
  Trophy,
  Search,
  ChevronRight,
} from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import {
  BlackMarkBadge,
  FeeStatusBadge,
  StudentStatusBadge,
} from '../components/StatusBadge';
import {
  ALL_BATCHES,
  formatCurrency,
  formatDisplayDate,
  getInitials,
} from '../utils/format';

export function BatchDashboardPage() {
  const { batch: batchParam } = useParams();
  const navigate = useNavigate();
  const rawBatch = String(batchParam || '').trim();
  const batchName = ALL_BATCHES.includes(rawBatch) ? rawBatch : 'Reading';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const loadBatch = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(
        `/api/dashboard/batch/${encodeURIComponent(batchName)}`
      );
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [batchName]);

  useEffect(() => {
    loadBatch();
  }, [loadBatch]);

  const filteredStudents = (data?.students || []).filter((s) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      String(s.phone || '').includes(q)
    );
  });

  return (
    <AppShell
      title={`${batchName} Dashboard`}
      backTo="/"
      rightAction={
        <button
          type="button"
          onClick={() =>
            navigate(`/students/new?batch=${encodeURIComponent(batchName)}`)
          }
          className="flex h-10 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <UserPlus className="h-4 w-4" /> Add
        </button>
      }
    >
      <div className="space-y-4">
        {/* Batch Switcher Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {ALL_BATCHES.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => navigate(`/batches/${encodeURIComponent(b)}`)}
              className={`min-h-[42px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                batchName === b
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        {loading ? (
          <ListSkeleton rows={5} />
        ) : error || !data ? (
          <div className="card p-5 text-sm font-semibold text-rose-600">
            {error || 'Could not load batch dashboard'}
          </div>
        ) : (
          <>
            {/* Batch Overview Hero Card */}
            <div className="card space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {data.type}
                  </span>
                  <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white">
                    {data.batch} Batch
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {data.focus}
                  </p>
                </div>
                <div className="rounded-2xl bg-indigo-50 px-3 py-2 text-right dark:bg-indigo-950/60">
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                    Month Att.
                  </div>
                  <div className="text-xl font-black text-indigo-700 dark:text-indigo-300">
                    {data.today.monthlyAttendancePct}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800">
                  <div className="text-slate-500">Total</div>
                  <div className="text-lg font-black">{data.today.totalStudents}</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/50">
                  <div className="text-emerald-700 dark:text-emerald-300">Present</div>
                  <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                    {data.today.presentToday + data.today.lateToday}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/50">
                  <div className="text-rose-700 dark:text-rose-300">Absent</div>
                  <div className="text-lg font-black text-rose-700 dark:text-rose-300">
                    {data.today.absentToday}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/50">
                  <div className="text-amber-700 dark:text-amber-300">Stopped</div>
                  <div className="text-lg font-black text-amber-700 dark:text-amber-300">
                    {data.today.suspendedCount}
                  </div>
                </div>
              </div>

              {data.today.isLeaveToday && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                  Today is a Leave Day ({data.today.leaveReason || 'Holiday'}) · Not counted in attendance %.
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  navigate(`/attendance?batch=${encodeURIComponent(data.batch)}`)
                }
                className="btn-touch w-full bg-emerald-600 text-sm text-white hover:bg-emerald-700"
              >
                <CheckSquare className="h-5 w-5" />
                {data.today.isLeaveToday
                  ? `View / Manage Today's Leave (${data.batch})`
                  : `Take Today's Attendance (${data.batch})`}
              </button>
            </div>

            {/* Batch Quick Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  navigate(`/students/new?batch=${encodeURIComponent(data.batch)}`)
                }
                className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-3 text-left text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
              >
                <UserPlus className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Add Student</div>
                  <div className="text-xs opacity-80">To {data.batch}</div>
                </div>
              </button>

              {data.isSpoken ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/points?batch=${encodeURIComponent(data.batch)}`)
                    }
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-left text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <Star className="h-5 w-5 shrink-0" />
                    <div>
                      <div className="text-sm font-extrabold">Daily Points</div>
                      <div className="text-xs opacity-80">Perf &amp; discipline</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/tests?batch=${encodeURIComponent(data.batch)}`)
                    }
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3 text-left text-violet-800 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200"
                  >
                    <Award className="h-5 w-5 shrink-0" />
                    <div>
                      <div className="text-sm font-extrabold">Weekly Tests</div>
                      <div className="text-xs opacity-80">
                        {data.recentTests.length} recent tests
                      </div>
                    </div>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/fees/due')}
                  className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-left text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                >
                  <IndianRupee className="h-5 w-5 shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold">Fees Due</div>
                    <div className="text-xs opacity-80">
                      {data.feeStats.dueStudentsCount} due ·{' '}
                      {formatCurrency(data.feeStats.totalDueAmount)}
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  navigate(`/blackmarks?batch=${encodeURIComponent(data.batch)}`)
                }
                className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-left text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Black Marks</div>
                  <div className="text-xs opacity-80">{data.flaggedCount} flagged</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate(`/students?batch=${encodeURIComponent(data.batch)}`)
                }
                className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <Users className="h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <div className="text-sm font-extrabold">Filter List</div>
                  <div className="text-xs opacity-75">Search &amp; filters</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/reports')}
                className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <BarChart3 className="h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-sm font-extrabold">Reports</div>
                  <div className="text-xs opacity-75">PDF &amp; Excel/CSV</div>
                </div>
              </button>
            </div>

            {/* Fee Summary Strip */}
            <div className="card flex items-center justify-between p-4">
              {data.isSpoken ? (
                <>
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-400">
                      {data.batch} Fee Collection
                    </div>
                    <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      {data.feeStats.collectedCount} Collected ·{' '}
                      {data.feeStats.notCollectedCount} Not Collected
                    </div>
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white">
                    {formatCurrency(data.feeStats.totalCollectedAmount)}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-400">
                      Normal Tuition Dues
                    </div>
                    <div className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                      {data.feeStats.dueStudentsCount} Students Due
                    </div>
                  </div>
                  <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                    {formatCurrency(data.feeStats.totalDueAmount)}
                  </div>
                </>
              )}
            </div>

            {/* Star of the Week & Weekly Leaderboard (Spoken batches) */}
            {data.isSpoken && data.topPoints.length > 0 && (
              <div className="card space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Trophy className="h-4 w-4 text-amber-500" /> This Week&apos;s Top Points
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/points?batch=${encodeURIComponent(data.batch)}`)
                    }
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
                  >
                    Open Leaderboard
                  </button>
                </div>
                {data.starOfTheWeek && (
                  <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    ⭐ Star of the Week: {data.starOfTheWeek.fullName} (
                    {data.starOfTheWeek.total} pts)
                  </div>
                )}
                <div className="space-y-1.5">
                  {data.topPoints.map((p, idx) => (
                    <div
                      key={p.studentId}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                    >
                      <span className="font-bold">
                        #{idx + 1} {p.fullName}
                      </span>
                      <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                        {p.total} pts (P:{p.performance} · D:{p.discipline})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Weekly Tests (Spoken batches) */}
            {data.isSpoken && data.recentTests.length > 0 && (
              <div className="card space-y-2.5 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Award className="h-4 w-4 text-indigo-600" /> Recent Weekly Tests
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/tests?batch=${encodeURIComponent(data.batch)}`)
                    }
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
                  >
                    All Tests
                  </button>
                </div>
                <div className="space-y-1.5">
                  {data.recentTests.map((t) => (
                    <div
                      key={t.testId}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                    >
                      <div>
                        <div className="font-bold">{t.name}</div>
                        <div className="text-slate-500">{formatDisplayDate(t.date)}</div>
                      </div>
                      <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                        Avg {t.average}/{t.maxMarks}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Students in Batch */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {data.batch} Students ({filteredStudents.length})
                </h3>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search in ${data.batch}...`}
                  className="input-field pl-11"
                />
              </div>

              {filteredStudents.length === 0 ? (
                <div className="card p-5 text-center text-sm text-slate-500">
                  No students in {data.batch} batch yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredStudents.map((s) => (
                    <button
                      key={s.studentId}
                      type="button"
                      onClick={() => navigate(`/students/${s.studentId}`)}
                      className="card flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-slate-50 active:scale-[0.99] dark:hover:bg-slate-800/70"
                    >
                      {s.photoUrl ? (
                        <img
                          src={s.photoUrl}
                          alt={s.fullName}
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-extrabold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                          {getInitials(s.fullName)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-bold text-slate-900 dark:text-white">
                            {s.fullName}
                          </span>
                          {s.status !== 'Active' && (
                            <StudentStatusBadge status={s.status} />
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.studentId} · {s.attendancePercentage}% att.
                          {s.todayStatus ? ` · Today: ${s.todayStatus}` : ''}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <FeeStatusBadge status={s.feeSummary.status} />
                          {s.feeSummary.mode === 'normal_due' &&
                            s.feeSummary.dueAmount > 0 && (
                              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                                Due {formatCurrency(s.feeSummary.dueAmount)}
                              </span>
                            )}
                          <BlackMarkBadge
                            count={s.activeBlackMarks}
                            status={s.status}
                          />
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
