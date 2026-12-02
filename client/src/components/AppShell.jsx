import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  CheckSquare,
  Users,
  Award,
  MoreHorizontal,
  UserPlus,
  Sun,
  Moon,
  LogOut,
  ArrowLeft,
  Star,
  AlertTriangle,
  IndianRupee,
  BarChart3,
  ShieldCheck,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatHeaderDate } from '../utils/format';

export function AppShell({ title, backTo, children, rightAction }) {
  const { user, isSuperAdmin, isStudent, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const superAdminNav = [
    { to: '/', label: 'Home', icon: Home, exact: true },
    { to: '/attendance', label: 'Attendance', icon: CheckSquare },
    { to: '/students', label: 'Students', icon: Users, exact: true },
    { to: '/tests', label: 'Marks', icon: Award },
  ];

  const normalAdminNav = [
    { to: '/', label: 'Home', icon: Home, exact: true },
    { to: '/attendance', label: 'Attendance', icon: CheckSquare },
    { to: '/students/new', label: 'Add Student', icon: UserPlus },
  ];

  const studentNav =
    user?.status === 'Suspended'
      ? []
      : user?.isSpoken
        ? [
            { to: '/', label: 'Home', icon: Home, exact: true },
            { to: '/my/attendance', label: 'Attend', icon: CheckSquare },
            { to: '/my/marks', label: 'Marks', icon: Award },
            { to: '/my/fees', label: 'Fees', icon: IndianRupee },
            { to: '/my/profile', label: 'Me', icon: Users },
          ]
        : [
            { to: '/', label: 'Home', icon: Home, exact: true },
            { to: '/my/attendance', label: 'Attend', icon: CheckSquare },
            { to: '/my/fees', label: 'Fees', icon: IndianRupee },
            { to: '/my/profile', label: 'Me', icon: Users },
          ];

  const navItems = isStudent ? studentNav : isSuperAdmin ? superAdminNav : normalAdminNav;

  const moreItems = [
    { to: '/students/new', label: 'Add Student', desc: 'Register Spoken or Normal student', icon: UserPlus, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { to: '/fees/due', label: 'Fees Due', desc: 'Normal Tuition monthly dues', icon: IndianRupee, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { to: '/points', label: 'Daily Points', desc: 'Performance, discipline & leaderboard', icon: Star, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' },
    { to: '/blackmarks', label: 'Black Marks', desc: 'Serious discipline & suspensions', icon: AlertTriangle, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300' },
    { to: '/reports', label: 'Reports & Export', desc: 'Attendance, fees, tests CSV/PDF', icon: BarChart3, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-300' },
    { to: '/admins', label: 'Manage Admins', desc: 'Staff accounts & activity log', icon: ShieldCheck, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300' },
    { to: '/settings', label: 'Settings & Backup', desc: 'Rules, academic year & export', icon: Settings, color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300' },
  ];

  const isMoreRouteActive = [
    '/points',
    '/blackmarks',
    '/fees/due',
    '/fees/pending',
    '/reports',
    '/admins',
    '/settings',
    '/students/new',
  ].some((p) => location.pathname.startsWith(p));

  return (
    <div className="min-h-screen bg-slate-50 pb-24 dark:bg-slate-950">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {backTo ? (
              <button
                type="button"
                onClick={() => (backTo === -1 ? navigate(-1) : navigate(backTo))}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Back"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-900 to-indigo-600 text-lg font-extrabold text-white shadow-sm">
                K
              </div>
            )}

            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold text-slate-900 dark:text-white">
                {title || 'Kalai Tuition Center'}
              </h1>
              <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatHeaderDate()} · {user?.name}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {rightAction}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle dark mode"
              title="Toggle light/dark mode"
            >
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              aria-label="Logout"
              title="Logout"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-3 py-4">{children}</main>

      {/* Super Admin "More" Bottom Sheet */}
      {isSuperAdmin && moreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl border-t border-slate-200 bg-white p-4 pb-8 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                More Tools
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {moreItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate(item.to);
                    }}
                    className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:bg-slate-50 active:scale-[0.99] dark:border-slate-800 dark:hover:bg-slate-800/70"
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.label}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar */}
      <nav className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-2xl items-stretch justify-around px-1 pt-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition ${
                    isActive
                      ? 'text-indigo-700 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`rounded-full px-3 py-1 ${
                        isActive ? 'bg-indigo-100 dark:bg-indigo-950' : ''
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition ${
                moreOpen || isMoreRouteActive
                  ? 'text-indigo-700 dark:text-indigo-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`rounded-full px-3 py-1 ${
                  moreOpen || isMoreRouteActive ? 'bg-indigo-100 dark:bg-indigo-950' : ''
                }`}
              >
                <MoreHorizontal className="h-5 w-5" />
              </div>
              <span>More</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
