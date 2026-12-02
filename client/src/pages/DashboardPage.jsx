import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  IndianRupee,
  Award,
  AlertTriangle,
  ShieldCheck,
  Star,
  BarChart3,
  Settings,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';
import { BatchCard } from '../components/BatchCard';
import { CardGridSkeleton } from '../components/Skeletons';
import { formatCurrency } from '../utils/format';

export function DashboardPage() {
  const { isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/dashboard/summary')
      .then((data) => setSummary(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleBatchTap = (batchName) => {
    if (isSuperAdmin) {
      navigate(`/batches/${encodeURIComponent(batchName)}`);
    } else {
      navigate(`/attendance?batch=${encodeURIComponent(batchName)}`);
    }
  };

  const quickTiles = isSuperAdmin
    ? [
        {
          label: 'Add Student',
          sub: 'New admission',
          to: '/students/new',
          icon: UserPlus,
          tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900',
        },
        {
          label: 'Fees Due',
          sub: summary?.tiles
            ? `${summary.tiles.feesDueCount ?? summary.tiles.feesPendingCount ?? 0} Normal due · ${formatCurrency(summary.tiles.totalDueBalance ?? summary.tiles.totalPendingBalance ?? 0)}`
            : 'Normal tuition dues',
          to: '/fees/due',
          icon: IndianRupee,
          tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900',
        },
        {
          label: 'Weekly Tests',
          sub: summary?.tiles ? `${summary.tiles.weeklyTestsCount} tests` : 'Enter marks',
          to: '/tests',
          icon: Award,
          tone: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900',
        },
        {
          label: 'Black-Marked',
          sub: summary?.tiles
            ? `${summary.tiles.blackMarkedWarningCount} flagged · ${summary.tiles.suspendedCount} stopped`
            : 'Discipline log',
          to: '/blackmarks',
          icon: AlertTriangle,
          tone: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900',
        },
        {
          label: 'Daily Points',
          sub: 'Perf & discipline',
          to: '/points',
          icon: Star,
          tone: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
        },
        {
          label: 'Manage Admins',
          sub: summary?.tiles ? `${summary.tiles.normalAdminsCount} active staff` : 'Staff & logs',
          to: '/admins',
          icon: ShieldCheck,
          tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900',
        },
        {
          label: 'Reports',
          sub: 'CSV & PDF exports',
          to: '/reports',
          icon: BarChart3,
          tone: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
        },
        {
          label: 'Settings',
          sub: 'Rules & backup',
          to: '/settings',
          icon: Settings,
          tone: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
        },
      ]
    : [
        {
          label: 'Add Student',
          sub: 'Registration form',
          to: '/students/new',
          icon: UserPlus,
          tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900',
        },
        {
          label: 'Attendance Reports',
          sub: 'Daily & monthly %',
          to: '/reports',
          icon: BarChart3,
          tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900',
        },
      ];

  return (
    <AppShell title="Kalai Tuition Center">
      <div className="space-y-5">
        {/* Role Notice for Normal Admin */}
        {!isSuperAdmin && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            Staff Attendance Mode · Tap any batch card below to mark today&apos;s attendance.
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* 4 Batch Boxes */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Programs &amp; Batches
            </h2>
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {isSuperAdmin ? 'Tap batch for dashboard' : 'Tap batch for attendance'}
            </span>
          </div>

          {loading ? (
            <CardGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(summary?.batches || []).map((b) => (
                <BatchCard
                  key={b.batch}
                  batchInfo={b}
                  onClick={() => handleBatchTap(b.batch)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Quick Action Tiles */}
        <section>
          <h2 className="mb-2.5 text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {quickTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.to}
                  type="button"
                  onClick={() => navigate(tile.to)}
                  className={`flex min-h-[72px] items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.98] ${tile.tone}`}
                >
                  <Icon className="h-6 w-6 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold">{tile.label}</div>
                    <div className="truncate text-xs opacity-80">{tile.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
