import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, UserPlus, CheckSquare, ChevronRight } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import {
  BlackMarkBadge,
  FeeStatusBadge,
  StudentStatusBadge,
} from '../components/StatusBadge';
import { ALL_BATCHES, formatCurrency, getInitials } from '../utils/format';

export function StudentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialBatch = searchParams.get('batch') || 'All';
  const [batch, setBatch] = useState(initialBatch);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active+Suspended');
  const [feeFilter, setFeeFilter] = useState('');
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const paramBatch = searchParams.get('batch') || 'All';
    setBatch(paramBatch);
  }, [searchParams]);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (batch !== 'All') params.set('batch', batch);
      if (search.trim()) params.set('search', search.trim());
      params.set('status', statusFilter);
      if (feeFilter) params.set('feeStatus', feeFilter);

      const data = await api.get(`/api/students?${params.toString()}`);
      setStudents(data.students || []);
    } catch (err) {
      setError(err.message || 'Could not load students');
    } finally {
      setLoading(false);
    }
  }, [batch, search, statusFilter, feeFilter]);

  useEffect(() => {
    const timer = setTimeout(loadStudents, 150);
    return () => clearTimeout(timer);
  }, [loadStudents]);

  const changeBatch = (b) => {
    setBatch(b);
    if (b === 'All') setSearchParams({});
    else setSearchParams({ batch: b });
  };

  return (
    <AppShell
      title="Students"
      backTo="/"
      rightAction={
        <button
          type="button"
          onClick={() => navigate('/students/new')}
          className="flex h-11 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <UserPlus className="h-4 w-4" /> Add
        </button>
      }
    >
      <div className="space-y-3.5">
        {/* Batch Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...ALL_BATCHES].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => changeBatch(b)}
              className={`min-h-[42px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                batch === b
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        {/* Take Attendance Quick Banner when batch is selected */}
        {batch !== 'All' && (
          <button
            type="button"
            onClick={() => navigate(`/attendance?batch=${encodeURIComponent(batch)}`)}
            className="btn-touch w-full bg-emerald-600 text-sm text-white hover:bg-emerald-700"
          >
            <CheckSquare className="h-5 w-5" />
            Take Today&apos;s Attendance for {batch}
          </button>
        )}

        {/* Search + Filter Bar */}
        <div className="card space-y-2.5 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID (KAL-S-0001), or phone..."
              className="input-field pl-11"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field min-h-[42px] text-sm"
            >
              <option value="Active+Suspended">Active &amp; Suspended</option>
              <option value="Active">Active Only</option>
              <option value="Suspended">Suspended Only</option>
              <option value="Removed">Removed (Archived)</option>
            </select>

            <select
              value={feeFilter}
              onChange={(e) => setFeeFilter(e.target.value)}
              className="input-field min-h-[42px] text-sm"
            >
              <option value="">All Fee Statuses</option>
              <option value="Due">Fees Due (Normal)</option>
              <option value="Paid">Paid (Normal)</option>
              <option value="Partial">Partial (Normal)</option>
              <option value="Not Paid">Not Paid (Normal)</option>
              <option value="Collected">Collected (Spoken)</option>
              <option value="Not Collected">Not Collected (Spoken)</option>
            </select>
          </div>
        </div>

        {/* Count */}
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {students.length} Student{students.length === 1 ? '' : 's'}
        </div>

        {loading ? (
          <ListSkeleton rows={6} />
        ) : error ? (
          <div className="card space-y-3 p-6 text-center">
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <button
              type="button"
              onClick={loadStudents}
              className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        ) : students.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">
            No matching students found.
          </div>
        ) : (
          <div className="space-y-2.5">
            {students.map((s) => (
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
                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-extrabold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                    {getInitials(s.fullName)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold text-slate-900 dark:text-white">
                      {s.fullName}
                    </span>
                    {s.status !== 'Active' && <StudentStatusBadge status={s.status} />}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {s.studentId} · {s.batch} · {s.attendancePercentage}% att.
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {s.feeSummary && (
                      <>
                        <FeeStatusBadge status={s.feeSummary.status} />
                        {s.feeSummary.mode === 'normal_due' && s.feeSummary.dueAmount > 0 && (
                          <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            Due {formatCurrency(s.feeSummary.dueAmount)}
                          </span>
                        )}
                      </>
                    )}
                    <BlackMarkBadge count={s.activeBlackMarks} status={s.status} />
                  </div>
                </div>

                <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
