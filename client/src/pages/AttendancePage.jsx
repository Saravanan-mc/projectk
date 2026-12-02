import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCheck,
  Phone,
  MessageCircle,
  Calendar,
  Save,
  Lock,
  Ban,
  Trash2,
  X,
  CalendarOff,
  UserX,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  ALL_BATCHES,
  currentMonthStr,
  formatDisplayDate,
  getInitials,
  normalizeStandard,
  sortStandards,
  telUrl,
  todayStr,
  whatsappUrl,
} from '../utils/format';

function getStudentStdLabel(student) {
  return normalizeStandard(student?.standard) || 'Unassigned';
}

function groupStudentsByStd(list = []) {
  const map = new Map();
  for (const item of list) {
    const std = getStudentStdLabel(item);
    if (!map.has(std)) map.set(std, []);
    map.get(std).push(item);
  }
  return sortStandards(Array.from(map.keys())).map((std) => ({
    std,
    students: map.get(std),
  }));
}

export function AttendancePage() {
  const { isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialBatch = ALL_BATCHES.includes(searchParams.get('batch'))
    ? searchParams.get('batch')
    : 'Reading';

  const [tab, setTab] = useState('take'); // 'take' | 'history'
  const [batch, setBatch] = useState(initialBatch);
  const [stdFilter, setStdFilter] = useState('All');
  const [date, setDate] = useState(todayStr());
  const [month, setMonth] = useState(currentMonthStr());

  const [sheet, setSheet] = useState(null);
  const [marks, setMarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [batchStats, setBatchStats] = useState(null);
  const [calendarModal, setCalendarModal] = useState(null);
  const [clearDayModal, setClearDayModal] = useState(false);
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveReason, setLeaveReason] = useState('Holiday');
  const [applyAllBatches, setApplyAllBatches] = useState(false);
  const [leaveSaving, setLeaveSaving] = useState(false);

  const isNormalBatch = batch === 'Normal Tuition';

  const selectBatch = (b) => {
    setBatch(b);
    setStdFilter('All');
    setSearchParams({ batch: b });
  };

  useEffect(() => {
    const paramBatch = searchParams.get('batch');
    if (paramBatch && ALL_BATCHES.includes(paramBatch)) {
      setBatch(paramBatch);
      setStdFilter('All');
    }
  }, [searchParams]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(
        `/api/attendance?batch=${encodeURIComponent(batch)}&date=${encodeURIComponent(date)}`
      );
      setSheet(data);
      const initial = {};
      if (data.canEdit && !data.isLeaveDay) {
        const stdHasSaved =
          batch === 'Normal Tuition'
            ? new Set(
                data.students
                  .filter((s) => s.attendanceStatus)
                  .map((s) => getStudentStdLabel(s))
              )
            : null;
        for (const s of data.students) {
          if (s.attendanceStatus) {
            initial[s.studentId] = s.attendanceStatus;
          } else if (s.studentStatus === 'Active') {
            const shouldDefault =
              batch === 'Normal Tuition'
                ? !stdHasSaved.has(getStudentStdLabel(s))
                : !data.alreadySubmitted;
            if (shouldDefault) initial[s.studentId] = 'A';
          }
        }
      } else {
        for (const s of data.students) {
          if (s.attendanceStatus) initial[s.studentId] = s.attendanceStatus;
        }
      }
      setMarks(initial);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [batch, date, showToast]);

  const loadBatchStats = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(
        `/api/attendance/batch-stats?batch=${encodeURIComponent(batch)}&month=${encodeURIComponent(month)}`
      );
      setBatchStats(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [batch, month, showToast]);

  useEffect(() => {
    if (tab === 'take') loadAttendance();
    else loadBatchStats();
  }, [tab, loadAttendance, loadBatchStats]);

  const setStudentMark = (studentId, status) => {
    if (!sheet?.canEdit || sheet?.isLeaveDay) return;
    setMarks((prev) => ({ ...prev, [studentId]: status }));
  };

  const clearSingleStudent = async (studentId) => {
    if (!isSuperAdmin) return;
    try {
      await api.delete(
        `/api/attendance?batch=${encodeURIComponent(batch)}&date=${encodeURIComponent(date)}&studentId=${encodeURIComponent(studentId)}`
      );
      setMarks((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
      showToast('Attendance cleared for student');
      await loadAttendance();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleClearDay = async () => {
    try {
      const res = await api.delete(
        `/api/attendance?batch=${encodeURIComponent(batch)}&date=${encodeURIComponent(date)}`
      );
      showToast(`Cleared ${res.deletedCount} attendance record(s)`);
      await loadAttendance();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleMarkLeave = async (e) => {
    e.preventDefault();
    if (!sheet?.canEdit) return;
    setLeaveSaving(true);
    try {
      await api.post('/api/attendance/leave', {
        batch,
        date,
        reason: leaveReason.trim() || 'Holiday',
        applyToAllBatches: applyAllBatches,
      });
      setLeaveModal(false);
      showToast(`Marked ${formatDisplayDate(date)} as Leave (not counted)`);
      await loadAttendance();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLeaveSaving(false);
    }
  };

  const handleCancelLeave = async () => {
    if (!sheet?.canEdit) return;
    try {
      const targetBatch = sheet?.leaveInfo?.batch || batch;
      await api.delete(
        `/api/attendance/leave?batch=${encodeURIComponent(targetBatch)}&date=${encodeURIComponent(date)}`
      );
      showToast(`Cancelled leave for ${formatDisplayDate(date)}`);
      await loadAttendance();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const allStudents = sheet?.students || [];
  const takeStdGroups = isNormalBatch ? groupStudentsByStd(allStudents) : [];
  const takeStds = takeStdGroups.map((g) => g.std);
  const effectiveTakeStd = isNormalBatch && takeStds.includes(stdFilter) ? stdFilter : 'All';

  const visibleStudents =
    isNormalBatch && effectiveTakeStd !== 'All'
      ? allStudents.filter((s) => getStudentStdLabel(s) === effectiveTakeStd)
      : allStudents;
  const visibleActiveStudents = visibleStudents.filter((s) => s.studentStatus === 'Active');
  const visibleStdGroups = isNormalBatch ? groupStudentsByStd(visibleStudents) : [];

  const markAll = (status, targetList = visibleActiveStudents) => {
    if (!sheet?.canEdit || sheet?.isLeaveDay) return;
    const next = { ...marks };
    for (const s of targetList) {
      if (s.studentStatus === 'Active') {
        next[s.studentId] = status;
      }
    }
    setMarks(next);
  };

  const handleSubmit = async () => {
    if (!sheet?.canEdit || sheet?.isLeaveDay) return;
    const records = visibleActiveStudents
      .filter((s) => marks[s.studentId])
      .map((s) => ({ studentId: s.studentId, status: marks[s.studentId] }));

    if (records.length === 0) {
      showToast('Tap P, A, or L for at least one active student', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/api/attendance', { batch, date, records });
      const scopeLabel =
        isNormalBatch && effectiveTakeStd !== 'All' ? ` in ${effectiveTakeStd}` : '';
      showToast(
        `Saved ${res.savedCount}${scopeLabel} (${res.counts.P}P, ${res.counts.A}A, ${res.counts.L}L)`
      );
      await loadAttendance();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openStudentCalendar = async (studentId) => {
    try {
      const data = await api.get(
        `/api/attendance/calendar?studentId=${encodeURIComponent(studentId)}&month=${encodeURIComponent(month)}`
      );
      setCalendarModal(data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const pCount = visibleActiveStudents.filter((s) => marks[s.studentId] === 'P').length;
  const aCount = visibleActiveStudents.filter((s) => marks[s.studentId] === 'A').length;
  const lCount = visibleActiveStudents.filter((s) => marks[s.studentId] === 'L').length;

  const monthlyAllStudents = batchStats?.students || [];
  const monthlyStdGroups = isNormalBatch ? groupStudentsByStd(monthlyAllStudents) : [];
  const monthlyStds = monthlyStdGroups.map((g) => g.std);
  const effectiveMonthlyStd = isNormalBatch && monthlyStds.includes(stdFilter) ? stdFilter : 'All';
  const visibleMonthlyStudents =
    isNormalBatch && effectiveMonthlyStd !== 'All'
      ? monthlyAllStudents.filter((s) => getStudentStdLabel(s) === effectiveMonthlyStd)
      : monthlyAllStudents;
  const visibleMonthlyStdGroups = isNormalBatch ? groupStudentsByStd(visibleMonthlyStudents) : [];
  const visibleMonthlyTotals = visibleMonthlyStudents.reduce(
    (acc, s) => ({
      present: acc.present + (s.present || 0) + (s.late || 0),
      total: acc.total + (s.total || 0),
    }),
    { present: 0, total: 0 }
  );
  const displayBatchRate =
    isNormalBatch && effectiveMonthlyStd !== 'All'
      ? visibleMonthlyTotals.total > 0
        ? Math.round((visibleMonthlyTotals.present / visibleMonthlyTotals.total) * 100)
        : 0
      : batchStats?.batchPercentage ?? 0;

  const renderStdFilterBar = (groups, activeFilter, totalCount) => {
    if (!isNormalBatch || groups.length === 0) return null;
    return (
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStdFilter('All')}
          className={`min-h-[38px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
            activeFilter === 'All'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          All Stds ({totalCount})
        </button>
        {groups.map((g) => (
          <button
            key={g.std}
            type="button"
            onClick={() => setStdFilter(g.std)}
            className={`min-h-[38px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeFilter === g.std
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            {g.std} ({g.students.length})
          </button>
        ))}
      </div>
    );
  };

  const renderTakeRow = (s) => {
    const isSuspended = s.studentStatus === 'Suspended';
    const current = marks[s.studentId];
    const stdLabel = isNormalBatch ? getStudentStdLabel(s) : '';

    return (
      <div
        key={s.studentId}
        className={`card p-3 transition ${
          isSuspended ? 'bg-slate-100 opacity-60 dark:bg-slate-900/50' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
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
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {s.fullName}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{s.studentId}</span>
                {stdLabel && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {stdLabel}
                  </span>
                )}
                {isSuspended && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                    <Ban className="h-3 w-3" /> Suspended
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {[
              { code: 'P', active: 'bg-emerald-600 text-white border-emerald-600' },
              { code: 'A', active: 'bg-rose-600 text-white border-rose-600' },
              { code: 'L', active: 'bg-amber-500 text-white border-amber-500' },
            ].map((btn) => {
              const selected = current === btn.code;
              return (
                <button
                  key={btn.code}
                  type="button"
                  disabled={isSuspended || !sheet.canEdit || sheet.isLeaveDay}
                  onClick={() => setStudentMark(s.studentId, btn.code)}
                  className={`flex h-12 w-11 items-center justify-center rounded-xl border text-base font-extrabold transition active:scale-95 disabled:opacity-40 ${
                    selected
                      ? btn.active
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                  aria-label={`Mark ${s.fullName} ${btn.code}`}
                >
                  {btn.code}
                </button>
              );
            })}
            {isSuperAdmin && s.attendanceStatus && (
              <button
                type="button"
                onClick={() => clearSingleStudent(s.studentId)}
                className="flex h-12 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                title="Clear saved mark for this date"
                aria-label={`Clear attendance for ${s.fullName}`}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {isSuperAdmin && s.attendanceStatus !== null && current === 'A' && s.phone && (
          <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <span className="mr-auto text-xs font-semibold text-rose-600 dark:text-rose-400">
              Absent notice:
            </span>
            <a
              href={telUrl(s.phone)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Phone className="h-3.5 w-3.5" /> Call
            </a>
            <a
              href={whatsappUrl(
                s.phone,
                `Vanakkam! ${s.fullName} (${batch} batch) is absent today (${formatDisplayDate(date)}) at Kalai Tuition Center.`
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </a>
          </div>
        )}
      </div>
    );
  };

  const renderStatRow = (st) => (
    <button
      key={st.studentId}
      type="button"
      onClick={() => openStudentCalendar(st.studentId)}
      className="card flex min-h-[60px] w-full items-center justify-between p-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
    >
      <div>
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <span>{st.fullName}</span>
          {isNormalBatch && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {getStudentStdLabel(st)}
            </span>
          )}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {st.present}P · {st.absent}A · {st.late}L ({st.total} days)
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-extrabold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          {st.percentage}%
        </span>
        <Calendar className="h-4 w-4 text-slate-400" />
      </div>
    </button>
  );

  return (
    <AppShell title="Attendance" backTo="/">
      <div className="space-y-4">
        {/* Batch Picker Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {ALL_BATCHES.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => selectBatch(b)}
              className={`min-h-[44px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                batch === b
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('take')}
            className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
              tab === 'take'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Take Attendance
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
              tab === 'history'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Monthly &amp; %
          </button>
        </div>

        {tab === 'take' ? (
          <>
            {/* Date & Bulk Mark Present / Absent */}
            <div className="card space-y-3 p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="min-w-[150px] flex-1">
                  <label className="field-label mb-1">Date</label>
                  <input
                    type="date"
                    value={date}
                    max={isSuperAdmin ? undefined : todayStr()}
                    onChange={(e) => setDate(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-6">
                  <button
                    type="button"
                    disabled={
                      !sheet?.canEdit || sheet?.isLeaveDay || visibleActiveStudents.length === 0
                    }
                    onClick={() => markAll('P')}
                    className="btn-touch bg-emerald-600 text-sm text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <CheckCheck className="h-5 w-5" />
                    {isNormalBatch && effectiveTakeStd !== 'All'
                      ? `All Present (${effectiveTakeStd})`
                      : 'Mark All Present'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      !sheet?.canEdit || sheet?.isLeaveDay || visibleActiveStudents.length === 0
                    }
                    onClick={() => markAll('A')}
                    className="btn-touch bg-rose-600 text-sm text-white hover:bg-rose-700 disabled:opacity-40"
                  >
                    <UserX className="h-5 w-5" />
                    {isNormalBatch && effectiveTakeStd !== 'All'
                      ? `All Absent (${effectiveTakeStd})`
                      : 'Mark All Absent'}
                  </button>
                  {sheet?.canEdit && !sheet?.isLeaveDay && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeaveReason('Holiday');
                        setApplyAllBatches(false);
                        setLeaveModal(true);
                      }}
                      className="btn-touch border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                    >
                      <CalendarOff className="h-4 w-4" />
                      Day Leave
                    </button>
                  )}
                  {isSuperAdmin && sheet?.alreadySubmitted && !sheet?.isLeaveDay && (
                    <button
                      type="button"
                      onClick={() => setClearDayModal(true)}
                      className="btn-touch border border-rose-200 bg-rose-50 px-3 text-xs text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                      title="Delete all attendance records for this batch & date"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {sheet?.isLeaveDay && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                  <div className="flex items-start gap-2">
                    <CalendarOff className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
                    <div>
                      <div className="font-extrabold">
                        Day Marked as Leave · Not Counted in Attendance
                      </div>
                      <div className="opacity-85">
                        Reason: {sheet.leaveInfo?.reason || 'Holiday'}
                        {sheet.leaveInfo?.batch === 'ALL' ? ' · Applies to all batches' : ''}
                      </div>
                    </div>
                  </div>
                  {sheet?.canEdit && (
                    <button
                      type="button"
                      onClick={handleCancelLeave}
                      className="rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-200"
                    >
                      Cancel Leave
                    </button>
                  )}
                </div>
              )}

              {sheet && !sheet.canEdit && !loading && (
                <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    Read-only: Normal Admin can edit today&apos;s attendance only.
                  </span>
                </div>
              )}

              {sheet?.alreadySubmitted ? (
                <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  Attendance already saved for {formatDisplayDate(date)} · Edits update existing records.
                </div>
              ) : (
                sheet?.canEdit &&
                !sheet?.isLeaveDay &&
                visibleActiveStudents.length > 0 && (
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    All active students start as Absent (A) · Tap P for present students, or tap Mark All Present.
                  </div>
                )
              )}

              <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
                <div className="rounded-xl bg-emerald-50 py-2 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  Present: {pCount}
                </div>
                <div className="rounded-xl bg-rose-50 py-2 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  Absent: {aCount}
                </div>
                <div className="rounded-xl bg-amber-50 py-2 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  Late: {lCount}
                </div>
              </div>
            </div>

            {renderStdFilterBar(takeStdGroups, effectiveTakeStd, allStudents.length)}

            {/* Student Rows */}
            {loading ? (
              <ListSkeleton rows={6} />
            ) : allStudents.length === 0 ? (
              <div className="card p-6 text-center text-sm text-slate-500">
                No students in {batch} batch yet.
              </div>
            ) : visibleStudents.length === 0 ? (
              <div className="card p-6 text-center text-sm text-slate-500">
                No students found in {effectiveTakeStd}.
              </div>
            ) : isNormalBatch ? (
              <div className="space-y-4">
                {visibleStdGroups.map((group) => {
                  const groupActive = group.students.filter(
                    (s) => s.studentStatus === 'Active'
                  );
                  const gp = groupActive.filter((s) => marks[s.studentId] === 'P').length;
                  const ga = groupActive.filter((s) => marks[s.studentId] === 'A').length;
                  const gl = groupActive.filter((s) => marks[s.studentId] === 'L').length;
                  return (
                    <div key={group.std} className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50/90 px-3.5 py-2 dark:bg-indigo-950/50">
                        <div>
                          <span className="text-sm font-black text-indigo-900 dark:text-indigo-200">
                            {group.std}
                          </span>
                          <span className="ml-2 text-xs font-bold text-indigo-700/80 dark:text-indigo-300/80">
                            {groupActive.length} active · {gp}P / {ga}A
                            {gl ? ` / ${gl}L` : ''}
                          </span>
                        </div>
                        {sheet?.canEdit && !sheet?.isLeaveDay && groupActive.length > 0 && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => markAll('P', groupActive)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              All P
                            </button>
                            <button
                              type="button"
                              onClick={() => markAll('A', groupActive)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700"
                            >
                              All A
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="space-y-2.5">
                        {group.students.map((s) => renderTakeRow(s))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleStudents.map((s) => renderTakeRow(s))}
              </div>
            )}

            {/* Submit Bar */}
            {sheet?.canEdit && !sheet?.isLeaveDay && visibleActiveStudents.length > 0 && (
              <div className="sticky bottom-20 z-20 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmit}
                  className="btn-touch w-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-700"
                >
                  <Save className="h-5 w-5" />
                  {saving
                    ? 'Saving Attendance...'
                    : `Submit ${isNormalBatch && effectiveTakeStd !== 'All' ? `${effectiveTakeStd} ` : ''}Attendance (${pCount}P · ${aCount}A${lCount ? ` · ${lCount}L` : ''})`}
                </button>
              </div>
            )}
          </>
        ) : (
          /* Monthly & % Tab */
          <div className="space-y-4">
            <div className="card flex items-center justify-between gap-3 p-3.5">
              <div>
                <label className="field-label mb-1">Month</label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="rounded-2xl bg-indigo-50 px-4 py-2.5 text-right dark:bg-indigo-950/60">
                <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {isNormalBatch && effectiveMonthlyStd !== 'All'
                    ? `${effectiveMonthlyStd} Rate`
                    : 'Batch Rate'}
                </div>
                <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300">
                  {displayBatchRate}%
                </div>
              </div>
            </div>

            {renderStdFilterBar(monthlyStdGroups, effectiveMonthlyStd, monthlyAllStudents.length)}

            {(batchStats?.leaveDays || []).length > 0 && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-900 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                Leave days excluded from total ({batchStats.leaveDays.length}):{' '}
                {batchStats.leaveDays
                  .map((l) => `${formatDisplayDate(l.date)} (${l.reason})`)
                  .join(', ')}
              </div>
            )}

            {loading ? (
              <ListSkeleton rows={5} />
            ) : isNormalBatch ? (
              <div className="space-y-4">
                {visibleMonthlyStdGroups.map((group) => {
                  const totals = group.students.reduce(
                    (acc, st) => ({
                      attended: acc.attended + (st.present || 0) + (st.late || 0),
                      days: acc.days + (st.total || 0),
                    }),
                    { attended: 0, days: 0 }
                  );
                  const stdRate =
                    totals.days > 0 ? Math.round((totals.attended / totals.days) * 100) : 0;
                  return (
                    <div key={group.std} className="space-y-2">
                      <div className="flex items-center justify-between rounded-xl bg-indigo-50/90 px-3.5 py-2 text-xs font-extrabold text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
                        <span>
                          {group.std} ({group.students.length} student
                          {group.students.length === 1 ? '' : 's'})
                        </span>
                        <span>{stdRate}% Attendance</span>
                      </div>
                      <div className="space-y-2">
                        {group.students.map((st) => renderStatRow(st))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {visibleMonthlyStudents.map((st) => renderStatRow(st))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Student Monthly Calendar Modal */}
      {calendarModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setCalendarModal(null)}
        >
          <div
            className="card max-h-[85vh] w-full max-w-md overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {calendarModal.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {calendarModal.studentId} · {calendarModal.month} ·{' '}
                  {calendarModal.summary.percentage}% Attendance
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCalendarModal(null)}
                className="btn-touch min-h-[40px] px-3 text-sm text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2 text-center text-xs font-bold sm:grid-cols-4">
              <div className="rounded-xl bg-emerald-50 py-2 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                Present: {calendarModal.summary.present}
              </div>
              <div className="rounded-xl bg-rose-50 py-2 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                Absent: {calendarModal.summary.absent}
              </div>
              <div className="rounded-xl bg-amber-50 py-2 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                Late: {calendarModal.summary.late}
              </div>
              <div className="rounded-xl bg-sky-50 py-2 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                Leave: {(calendarModal.leaveDays || []).length}
              </div>
            </div>

            {calendarModal.days.length === 0 && (calendarModal.leaveDays || []).length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">
                No attendance marked in {calendarModal.month}.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {[
                  ...calendarModal.days.map((d) => ({ ...d, isLeave: false })),
                  ...(calendarModal.leaveDays || []).map((l) => ({
                    date: l.date,
                    status: 'LEAVE',
                    reason: l.reason,
                    isLeave: true,
                  })),
                ]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((d) => (
                    <div
                      key={`${d.date}-${d.status}`}
                      title={d.isLeave ? `Leave (${d.reason}) · Not counted` : undefined}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
                    >
                      <span className="font-medium">{formatDisplayDate(d.date)}</span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                          d.isLeave
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                            : d.status === 'P'
                              ? 'bg-emerald-100 text-emerald-800'
                              : d.status === 'A'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {d.isLeave ? 'LEAVE' : d.status}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mark Day Leave Modal */}
      {leaveModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setLeaveModal(false)}
        >
          <form
            onSubmit={handleMarkLeave}
            onClick={(e) => e.stopPropagation()}
            className="card w-full max-w-md space-y-4 p-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Mark Day as Leave
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDisplayDate(date)} will NOT be counted in total days or %. Any saved attendance on this date for the selected scope will be cleared.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeaveModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="field-label mb-1.5">Reason</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {['Holiday', 'Festival', 'Rain Leave', 'Center Closed'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLeaveReason(preset)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      leaveReason === preset
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Reason (optional)"
                className="input-field"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={applyAllBatches}
                onChange={(e) => setApplyAllBatches(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-sky-600"
              />
              <span>Apply to ALL batches (Reading, Spoken, Advance, Normal Tuition)</span>
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setLeaveModal(false)}
                className="btn-touch flex-1 border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={leaveSaving}
                className="btn-touch flex-1 bg-sky-600 text-white hover:bg-sky-700"
              >
                <CalendarOff className="h-4 w-4" />
                {leaveSaving ? 'Saving...' : 'Confirm Leave'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={clearDayModal}
        title="Delete Day's Attendance?"
        message={`This permanently deletes all saved attendance records for ${batch} on ${formatDisplayDate(date)}.`}
        confirmLabel="Yes, Delete All"
        onConfirm={handleClearDay}
        onClose={() => setClearDayModal(false)}
      />
    </AppShell>
  );
}
