import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import {
  ALL_BATCHES,
  currentMonthStr,
  formatCurrency,
  formatDisplayDate,
  todayStr,
} from '../utils/format';
import { downloadElementAsPdf } from '../utils/export';

export function ReportsPage() {
  const { isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const reportAreaRef = useRef(null);

  const [tab, setTab] = useState('attendance');
  const [date, setDate] = useState(todayStr());
  const [month, setMonth] = useState(currentMonthStr());
  const [batch, setBatch] = useState('All');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectTab = (nextTab) => {
    setData(null);
    setError('');
    setLoading(true);
    setTab(nextTab);
  };

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let res;
      if (tab === 'attendance') {
        res = await api.get(
          `/api/reports/attendance?date=${encodeURIComponent(date)}&month=${encodeURIComponent(month)}&batch=${encodeURIComponent(batch)}`
        );
      } else if (tab === 'fees') {
        res = await api.get(`/api/reports/fees?month=${encodeURIComponent(month)}`);
      } else if (tab === 'tests') {
        res = await api.get('/api/reports/tests');
      } else if (tab === 'points') {
        res = await api.get('/api/reports/points?period=month');
      } else {
        res = await api.get('/api/reports/blackmarks');
      }
      setData(res);
    } catch (err) {
      setData(null);
      setError(err.message || 'Could not load report');
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, date, month, batch, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    try {
      if (tab === 'attendance') {
        await api.download(
          `/api/reports/attendance?date=${date}&month=${month}&batch=${encodeURIComponent(batch)}&format=csv`,
          `kalai-attendance-${month}.csv`
        );
      } else if (tab === 'fees') {
        await api.download(
          `/api/reports/fees?month=${month}&format=csv`,
          `kalai-fees-${month}.csv`
        );
      } else if (tab === 'points') {
        await api.download(
          '/api/reports/points?period=month&format=csv',
          'kalai-points-month.csv'
        );
      } else if (tab === 'blackmarks') {
        await api.download('/api/reports/blackmarks?format=csv', 'kalai-blackmarks.csv');
      }
      showToast('CSV downloaded');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const tabs = isSuperAdmin
    ? [
        { id: 'attendance', label: 'Attendance' },
        { id: 'fees', label: 'Fees' },
        { id: 'tests', label: 'Tests' },
        { id: 'points', label: 'Points' },
        { id: 'blackmarks', label: 'Black Marks' },
      ]
    : [{ id: 'attendance', label: 'Attendance' }];

  return (
    <AppShell title="Reports & Export" backTo="/">
      <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              className={`min-h-[42px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold ${
                tab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        {(tab === 'attendance' || tab === 'fees') && (
          <div className="card grid grid-cols-2 gap-2.5 p-3">
            <div>
              <label className="field-label mb-1">Month</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="input-field"
              />
            </div>
            {tab === 'attendance' && (
              <div>
                <label className="field-label mb-1">Batch</label>
                <select
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="input-field"
                >
                  <option value="All">All Batches</option>
                  {ALL_BATCHES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {tab === 'attendance' && (
              <div className="col-span-2">
                <label className="field-label mb-1">Daily Summary Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-field"
                />
              </div>
            )}
          </div>
        )}

        {/* Export Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          {tab !== 'tests' && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-touch bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel / CSV
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                if (reportAreaRef.current) {
                  await downloadElementAsPdf(reportAreaRef.current, `kalai-${tab}-report.pdf`);
                }
              } catch (err) {
                showToast(err.message || 'Could not export PDF', 'error');
              }
            }}
            className={`btn-touch bg-indigo-600 text-xs text-white hover:bg-indigo-700 ${
              tab === 'tests' ? 'col-span-2' : ''
            }`}
          >
            <Download className="h-4 w-4" />
            Export PDF
          </button>
        </div>

        {/* Printable Report Content */}
        {loading ? (
          <ListSkeleton rows={5} />
        ) : error || !data ? (
          <div className="card space-y-3 p-6 text-center">
            <p className="text-sm font-semibold text-rose-600">
              {error || 'Report data unavailable'}
            </p>
            <button
              type="button"
              onClick={loadReport}
              className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        ) : (
          <div
            ref={reportAreaRef}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900"
          >
            <div className="border-b border-slate-200 pb-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                Kalai Tuition Center
              </div>
              <h2 className="text-base font-black capitalize">{tab} Report</h2>
            </div>

            {tab === 'attendance' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {(data.batchSummary || []).map((b) => (
                    <div
                      key={b.batch}
                      className={`rounded-xl p-2.5 text-xs ${
                        b.isLeave ? 'bg-sky-50 text-sky-900' : 'bg-slate-50'
                      }`}
                    >
                      <div className="font-extrabold">{b.batch}</div>
                      <div className={b.isLeave ? 'font-semibold text-sky-700' : 'text-slate-600'}>
                        {b.isLeave
                          ? `Leave (${b.leaveReason || 'Holiday'}) · Not counted`
                          : `${b.P}P · ${b.A}A · ${b.L}L (${b.percentage}%)`}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  {(data.students || []).map((s) => (
                    <div
                      key={s.studentId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-bold">{s.fullName}</div>
                        <div className="text-slate-500">
                          {s.studentId} · {s.batch} · {s.monthPresent}P/{s.monthAbsent}A/
                          {s.monthLate}L
                        </div>
                      </div>
                      <span className="font-black text-indigo-700">
                        {s.monthPercentage}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'fees' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <div className="text-emerald-700">Collected ({data.month})</div>
                    <div className="text-lg font-black text-emerald-800">
                      {formatCurrency(data.monthTotal)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-3">
                    <div className="text-rose-700">Normal Tuition Fees Due</div>
                    <div className="text-lg font-black text-rose-800">
                      {formatCurrency(data.totalDue ?? data.totalPending ?? 0)}
                    </div>
                  </div>
                </div>
                {(data.dueList || data.pendingList || []).map((p) => (
                  <div
                    key={p.studentId}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <div className="font-bold">{p.fullName}</div>
                      <div className="text-slate-500">
                        {p.batch} · {formatCurrency(p.monthlyFee)}/mo × {p.monthsElapsed}m · Paid{' '}
                        {formatCurrency(p.paidAmount)}
                      </div>
                    </div>
                    <div className="font-black text-rose-600">
                      Due {formatCurrency(p.dueAmount ?? p.balance ?? 0)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'tests' && (
              <div className="space-y-2 text-xs">
                {(data.tests || []).map((t) => (
                  <div
                    key={t.testId}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <div className="font-bold">{t.name}</div>
                      <div className="text-slate-500">
                        {t.batch} · {formatDisplayDate(t.date)} · {t.appeared} appeared
                      </div>
                    </div>
                    <div className="font-black text-indigo-700">
                      Avg {t.average}/{t.maxMarks}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'points' && (
              <div className="space-y-1.5 text-xs">
                {(data.rows || []).map((r, i) => (
                  <div
                    key={r.studentId}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <div className="font-bold">
                        #{i + 1} {r.fullName}
                      </div>
                      <div className="text-slate-500">
                        {r.batch} · Perf {r.performance} · Disc {r.discipline}
                      </div>
                    </div>
                    <div className="font-black text-indigo-700">{r.total} pts</div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'blackmarks' && (
              <div className="space-y-1.5 text-xs">
                {(data.students || []).map((s) => (
                  <div
                    key={s.studentId}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <div className="font-bold">{s.fullName}</div>
                      <div className="text-slate-500">
                        {s.studentId} · {s.batch} · {s.status}
                      </div>
                    </div>
                    <div className="font-black text-rose-600">
                      {s.activeBlackMarks} active
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
