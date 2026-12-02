import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function LoginPage() {
  const { login, logoutReason, clearLogoutReason } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearLogoutReason();
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-b from-indigo-950 via-indigo-900 to-slate-900 px-4 py-8">
      <div className="mx-auto w-full max-w-sm">
        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-3xl font-black text-white shadow-lg shadow-emerald-900/30">
            K
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Kalai Tuition Center
          </h1>
          <p className="mt-1 text-sm font-medium text-indigo-200">
            Spoken English &amp; Regular Tuition Portal
          </p>
        </div>

        {/* Login Card */}
        <div className="card border-0 p-5 shadow-2xl">
          {(error || logoutReason) && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error || logoutReason}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="field-label" htmlFor="username">
                Username or Student ID
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username or Student ID (e.g. KAL-S-0001)"
                  className="input-field pl-11"
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="input-field pl-11 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-1.5 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-touch w-full bg-indigo-600 text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {/* Quick Demo Access */}
          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Demo Accounts
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('kalai_owner', 'Kalai@2026')}
                className="min-h-[44px] rounded-xl border border-indigo-200 bg-indigo-50 px-2 py-2 text-left text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <div className="font-bold">Super</div>
                <div className="truncate opacity-75">kalai_owner</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('staff1', 'Staff@123')}
                className="min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-2 text-left text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <div className="font-bold">Staff</div>
                <div className="truncate opacity-75">staff1</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('KAL-S-0001', 'Student@123')}
                className="min-h-[44px] rounded-xl border border-amber-200 bg-amber-50 px-2 py-2 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <div className="font-bold">Student</div>
                <div className="truncate opacity-75">KAL-S-0001</div>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-indigo-200/80">
          <span>Mobile-First PWA · v1.0</span>
          <button type="button" onClick={toggleTheme} className="underline">
            {dark ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      </div>
    </div>
  );
}
