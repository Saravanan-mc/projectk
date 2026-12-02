import { BookOpen, Mic, Sparkles, GraduationCap, ChevronRight } from 'lucide-react';

const BATCH_STYLES = {
  Reading: {
    icon: BookOpen,
    badge: 'Spoken English',
    ring: 'border-indigo-200 dark:border-indigo-900/60',
    iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  },
  Spoken: {
    icon: Mic,
    badge: 'Spoken English',
    ring: 'border-emerald-200 dark:border-emerald-900/60',
    iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  Advance: {
    icon: Sparkles,
    badge: 'Spoken English',
    ring: 'border-violet-200 dark:border-violet-900/60',
    iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  },
  'Normal Tuition': {
    icon: GraduationCap,
    badge: 'School Subjects',
    ring: 'border-amber-200 dark:border-amber-900/60',
    iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
};

export function BatchCard({ batchInfo, onClick }) {
  const style = BATCH_STYLES[batchInfo.batch] || BATCH_STYLES.Reading;
  const Icon = style.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`card w-full border-2 ${style.ring} p-4 text-left transition hover:shadow-md active:scale-[0.99]`}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {batchInfo.batch}
              </h3>
              {batchInfo.isLeaveToday && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-extrabold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                  Leave Today
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {style.badge} · {batchInfo.focus}
            </p>
          </div>
        </div>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-400" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/70">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total</div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white">
            {batchInfo.totalStudents}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 px-2.5 py-2 dark:bg-emerald-950/40">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Present</div>
          <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
            {batchInfo.presentToday + batchInfo.lateToday}
          </div>
        </div>
        <div className="rounded-xl bg-rose-50 px-2.5 py-2 dark:bg-rose-950/40">
          <div className="text-xs font-medium text-rose-700 dark:text-rose-300">Absent</div>
          <div className="text-lg font-extrabold text-rose-700 dark:text-rose-300">
            {batchInfo.absentToday}
          </div>
        </div>
      </div>

      {batchInfo.isLeaveToday && (
        <div className="mt-2.5 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
          Leave: {batchInfo.leaveReason || 'Holiday'} (not counted)
        </div>
      )}

      {batchInfo.suspendedCount > 0 && (
        <div className="mt-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
          {batchInfo.suspendedCount} suspended student{batchInfo.suspendedCount > 1 ? 's' : ''}
        </div>
      )}
    </button>
  );
}
