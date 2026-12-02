import { NavLink } from 'react-router-dom';
import {
  Home,
  CheckSquare,
  Award,
  IndianRupee,
  UserCircle,
  Sun,
  Moon,
  LogOut,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatHeaderDate, getInitials } from '../utils/format';

export function StudentPortalLayout({ title, student, children }) {
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();

  const displayName = student?.fullName || user?.name || 'Student';
  const batchName = student?.batch || user?.batch || 'Student';
  const studentCode = student?.studentId || user?.id || '';
  const photoUrl = student?.photoUrl || '';
  const isSpoken = student?.isSpoken ?? user?.isSpoken ?? true;

  const navItems = isSpoken
    ? [
        { to: '/', label: 'Home', icon: Home, exact: true },
        { to: '/my/attendance', label: 'Attendance', mobileLabel: 'Attend', icon: CheckSquare },
        { to: '/my/marks', label: 'Marks & Points', mobileLabel: 'Marks', icon: Award },
        { to: '/my/fees', label: 'Fees', icon: IndianRupee },
        { to: '/my/profile', label: 'Profile', mobileLabel: 'Me', icon: UserCircle },
      ]
    : [
        { to: '/', label: 'Home', icon: Home, exact: true },
        { to: '/my/attendance', label: 'Attendance', mobileLabel: 'Attend', icon: CheckSquare },
        { to: '/my/fees', label: 'Fees', icon: IndianRupee },
        { to: '/my/profile', label: 'Profile', mobileLabel: 'Me', icon: UserCircle },
      ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex">
      {/* Desktop & Tablet Simple Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-slate-200 md:bg-white md:p-4 dark:md:border-slate-800 dark:md:bg-slate-900">
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-1">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
                Kalai Tuition
              </div>
              <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                Student Portal
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center gap-2.5">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={displayName}
                  className="h-10 w-10 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-xs font-black text-white">
                  {getInitials(displayName)}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                  {displayName}
                </div>
                <div className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {batchName} · {studentCode}
                </div>
              </div>
            </div>
          </div>

          <nav aria-label="Student navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.exact}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => logout()}
          className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-8">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 to-indigo-500 text-sm font-black text-white md:hidden">
                K
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-black text-slate-900 dark:text-white">
                  {title || 'Kalai Student Portal'}
                </h1>
                <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                  {formatHeaderDate()} · {batchName}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Toggle dark mode"
              >
                {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 md:hidden"
                aria-label="Logout"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="safe-pb fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <div className="mx-auto flex max-w-2xl items-center justify-around px-1 pt-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `flex min-h-[52px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-bold transition ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.mobileLabel || item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
