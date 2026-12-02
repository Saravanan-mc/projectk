export function StudentStatusBadge({ status }) {
  if (status === 'Suspended') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
        Suspended
      </span>
    );
  }
  if (status === 'Removed') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        Removed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
      Active
    </span>
  );
}

export function FeeStatusBadge({ status }) {
  if (status === 'Paid' || status === 'Collected') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
        {status}
      </span>
    );
  }
  if (status === 'Partial') {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
      {status || 'Not Paid'}
    </span>
  );
}

export function BlackMarkBadge({ count, warnAt = 3, alertAt = 5, status }) {
  if (status === 'Suspended' || count > alertAt) {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">
        {count} Black Marks · Stopped
      </span>
    );
  }
  if (count >= alertAt) {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
        {count} Black Marks · Red Alert
      </span>
    );
  }
  if (count >= warnAt) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        {count} Black Marks · Warning
      </span>
    );
  }
  if (count > 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {count} Black Mark{count > 1 ? 's' : ''}
      </span>
    );
  }
  return null;
}
