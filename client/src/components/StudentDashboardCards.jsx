import {
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Star,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FeeStatusBadge } from './StatusBadge';
import { formatCurrency, formatDisplayDate } from '../utils/format';

export function StatusBanner({
  activeBlackMarks = 0,
  warnAt = 3,
  limit = 5,
  showBlackMarks = true,
  feeSummary,
  onFeesClick,
}) {
  const showWarning = showBlackMarks && activeBlackMarks >= warnAt;
  const showDue = feeSummary?.mode === 'normal_due' && feeSummary.dueAmount > 0;

  if (!showWarning && !showDue) return null;

  return (
    <div className="space-y-2">
      {showWarning && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Black Mark Warning: {activeBlackMarks} of {limit} max marks. Exceeding {limit} suspends access.
          </span>
        </div>
      )}
      {showDue && (
        <button
          type="button"
          onClick={onFeesClick}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-left text-xs font-bold text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <span className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 shrink-0 text-rose-600" />
            Tuition Fee Due: {formatCurrency(feeSummary.dueAmount)}
          </span>
          <span className="underline">View</span>
        </button>
      )}
    </div>
  );
}

export function TodayCard({ todayAttendance }) {
  const status = todayAttendance?.status;
  const map = {
    P: {
      label: 'Present',
      icon: CheckCircle2,
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-900',
    },
    A: {
      label: 'Absent',
      icon: XCircle,
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-900',
    },
    L: {
      label: 'Late',
      icon: Clock,
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-900',
    },
    LEAVE: {
      label: todayAttendance?.leaveReason
        ? `Leave (${todayAttendance.leaveReason}) · Not counted`
        : 'Holiday / Leave · Not counted',
      icon: Calendar,
      cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-900',
    },
  };

  const info = map[status] || {
    label: 'Not marked yet',
    icon: Clock,
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  };
  const Icon = info.icon;

  return (
    <div className={`flex items-center justify-between rounded-2xl border p-4 ${info.cls}`}>
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-wider opacity-75">
          Today ({formatDisplayDate(todayAttendance?.date)})
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-lg font-black">
          <Icon className="h-5 w-5 shrink-0" />
          {info.label}
        </div>
      </div>
    </div>
  );
}

export function AttendanceCalendar({ month, days = [], leaveDays = [], summary, onOpenFull }) {
  const [y, m] = (month || '2026-11').split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun
  const statusMap = new Map(days.map((d) => [Number(d.date.slice(8, 10)), d.status]));
  const leaveMap = new Map(
    leaveDays.map((l) => [Number(l.date.slice(8, 10)), l.reason || 'Leave'])
  );

  const cells = [];
  for (let i = 0; i < firstDow; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);

  const presentOrLate = (summary?.present ?? 0) + (summary?.late ?? 0);
  const total = summary?.total ?? 0;

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            This Month ({month})
          </div>
          <div className="text-base font-extrabold text-slate-900 dark:text-white">
            Attendance {summary?.percentage ?? 0}%{' '}
            <span className="text-xs font-semibold text-slate-500">
              ({presentOrLate}/{total})
            </span>
          </div>
        </div>
        {onOpenFull && (
          <button
            type="button"
            onClick={onOpenFull}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400"
          >
            <Calendar className="h-4 w-4" /> Full View
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
          <div key={idx}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold">
        {cells.map((day, idx) => {
          if (!day) return <div key={`e-${idx}`} />;
          const st = statusMap.get(day);
          const lv = leaveMap.get(day);
          const pillCls = lv
            ? 'bg-sky-500 text-white'
            : st === 'P'
              ? 'bg-emerald-500 text-white'
              : st === 'A'
                ? 'bg-rose-500 text-white'
                : st === 'L'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';

          return (
            <div
              key={day}
              title={lv ? `${day}: Leave (${lv}) · Not counted` : st ? `${day}: ${st}` : String(day)}
              className={`flex h-8 items-center justify-center rounded-lg ${pillCls}`}
            >
              {day}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-between gap-2 text-[11px] font-semibold text-slate-500">
        <span>🟢 Present: {summary?.present ?? 0}</span>
        <span>🔴 Absent: {summary?.absent ?? 0}</span>
        <span>🟡 Late: {summary?.late ?? 0}</span>
        {leaveDays.length > 0 && <span>🔵 Leave: {leaveDays.length}</span>}
      </div>
    </div>
  );
}

export function PointsCard({ pointsSummary, onOpenDetails }) {
  if (!pointsSummary) return null;
  return (
    <div className="card space-y-2.5 p-4">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Points (This Week)
        </div>
        {onOpenDetails && (
          <button
            type="button"
            onClick={onOpenDetails}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
          >
            Details
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-indigo-50 p-2.5 dark:bg-indigo-950/50">
          <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            <Star className="h-3.5 w-3.5" /> Perf
          </div>
          <div className="mt-0.5 text-xl font-black text-indigo-800 dark:text-indigo-200">
            {pointsSummary.performance.week}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            Discipline
          </div>
          <div className="mt-0.5 text-xl font-black text-emerald-800 dark:text-emerald-200">
            {pointsSummary.discipline.week > 0
              ? `+${pointsSummary.discipline.week}`
              : pointsSummary.discipline.week}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50 p-2.5 dark:bg-amber-950/50">
          <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" /> Rank
          </div>
          <div className="mt-0.5 text-xl font-black text-amber-800 dark:text-amber-200">
            {pointsSummary.weeklyBatchRank ? `#${pointsSummary.weeklyBatchRank}` : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TestChart({ weeklyTests = [], onOpenDetails }) {
  const latest = weeklyTests.length > 0 ? weeklyTests[weeklyTests.length - 1] : null;
  const recent8 = weeklyTests.slice(-8);

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Weekly Test (Last 8)
          </div>
          <div className="flex items-center gap-1.5 text-base font-extrabold text-slate-900 dark:text-white">
            <Award className="h-4 w-4 text-indigo-600" />
            {latest
              ? latest.marks === 'AB'
                ? `Latest: AB (${latest.name})`
                : `Latest: ${latest.marks}/${latest.maxMarks} (${latest.percentage}%)`
              : 'No tests yet'}
          </div>
        </div>
        {onOpenDetails && (
          <button
            type="button"
            onClick={onOpenDetails}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
          >
            All Tests
          </button>
        )}
      </div>

      {recent8.length > 0 && (
        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={recent8.map((t) => ({
                label: formatDisplayDate(t.date).slice(0, 6),
                pct: t.percentage ?? 0,
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="pct"
                name="Score %"
                stroke="#4F46E5"
                strokeWidth={3}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function FeeCard({ feeSummary, onViewReceipts }) {
  if (!feeSummary) return null;
  const isNormal = feeSummary.mode === 'normal_due';

  return (
    <div className="card space-y-2.5 p-4">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          {isNormal ? 'Monthly Fee' : 'One-Time Payment'}
        </div>
        <FeeStatusBadge status={feeSummary.status} />
      </div>

      {isNormal ? (
        <div className="flex items-center justify-between text-sm font-bold">
          <span className="text-emerald-700 dark:text-emerald-300">
            Paid {formatCurrency(feeSummary.paidAmount)}
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            Due {formatCurrency(feeSummary.dueAmount)}
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between text-sm font-bold">
          <span className="text-slate-600 dark:text-slate-300">
            Course Fee {formatCurrency(feeSummary.referenceTotalFee)}
          </span>
          <span className="text-emerald-700 dark:text-emerald-300">
            Collected {formatCurrency(feeSummary.paidAmount)}
          </span>
        </div>
      )}

      {onViewReceipts && (
        <button
          type="button"
          onClick={onViewReceipts}
          className="btn-touch min-h-[42px] w-full border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
        >
          View Receipts
        </button>
      )}
    </div>
  );
}

export function NoticesCard({ notices = [] }) {
  return (
    <div className="card space-y-2 p-4">
      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
        <Bell className="h-4 w-4 text-indigo-600" /> Notices
      </div>
      {notices.length === 0 ? (
        <p className="text-xs text-slate-500">
          No active notices right now. Holiday and test alerts will appear here.
        </p>
      ) : (
        <div className="space-y-1.5 text-xs">
          {notices.map((n, idx) => (
            <div key={n.id || idx} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
              {n.title ? (
                <>
                  <div className="font-bold text-slate-900 dark:text-white">{n.title}</div>
                  {n.body && <div className="mt-0.5 text-slate-500 dark:text-slate-400">{n.body}</div>}
                </>
              ) : (
                n.text
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
