import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Star, Trophy, Plus, Minus, X, Edit3, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import { SPOKEN_BATCHES, todayStr } from '../utils/format';

export function DailyPointsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialBatch = SPOKEN_BATCHES.includes(searchParams.get('batch'))
    ? searchParams.get('batch')
    : 'Reading';

  const [tab, setTab] = useState('entry'); // 'entry' | 'leaderboard'
  const [batch, setBatch] = useState(initialBatch);
  const [date, setDate] = useState(todayStr());
  const [period, setPeriod] = useState('week');

  const [students, setStudents] = useState([]);
  const [leaderboard, setLeaderboard] = useState({ leaderboard: [], starOfTheWeek: null });
  const [loading, setLoading] = useState(true);

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [editingPointId, setEditingPointId] = useState(null);
  const [pointType, setPointType] = useState('performance');
  const [value, setValue] = useState(5);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadEntry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(
        `/api/points?batch=${encodeURIComponent(batch)}&date=${encodeURIComponent(date)}`
      );
      setStudents(res.students || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [batch, date, showToast]);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(
        `/api/points/leaderboard?batch=${encodeURIComponent(batch)}&period=${encodeURIComponent(period)}`
      );
      setLeaderboard(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [batch, period, showToast]);

  useEffect(() => {
    if (tab === 'entry') loadEntry();
    else loadLeaderboard();
  }, [tab, loadEntry, loadLeaderboard]);

  const openModal = (student, defaultType = 'performance') => {
    setEditingPointId(null);
    setSelectedStudent(student);
    setPointType(defaultType);
    setValue(defaultType === 'performance' ? 8 : 2);
    setReason('');
  };

  const openEditModal = (student, entry) => {
    setEditingPointId(entry.id);
    setSelectedStudent(student);
    setPointType(entry.type);
    setValue(Number(entry.value));
    setReason(entry.reason || '');
  };

  const switchType = (t) => {
    setPointType(t);
    setValue(t === 'performance' ? 8 : 2);
  };

  const adjustValue = (delta) => {
    setValue((prev) => {
      const next = prev + delta;
      if (pointType === 'performance') return Math.max(0, Math.min(10, next));
      const clamped = Math.max(-10, Math.min(10, next));
      return clamped === 0 ? (delta > 0 ? 1 : -1) : clamped;
    });
  };

  const handleSavePoint = async (e) => {
    e.preventDefault();
    if (!selectedStudent) return;
    setSaving(true);
    try {
      if (editingPointId) {
        await api.put(`/api/points/${encodeURIComponent(editingPointId)}`, {
          type: pointType,
          value,
          date,
          reason,
        });
        showToast('Point entry updated');
      } else {
        await api.post('/api/points', {
          studentId: selectedStudent.studentId,
          date,
          type: pointType,
          value,
          reason,
        });
        showToast(`Saved ${value > 0 ? `+${value}` : value} ${pointType} points`);
      }
      setSelectedStudent(null);
      setEditingPointId(null);
      await loadEntry();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePoint = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/api/points/${encodeURIComponent(deleteTarget.id)}`);
      showToast('Point entry deleted');
      await loadEntry();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <AppShell title="Daily Points" backTo="/">
      <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SPOKEN_BATCHES.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBatch(b)}
              className={`min-h-[42px] shrink-0 rounded-xl px-4 py-2 text-sm font-bold ${
                batch === b
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('entry')}
            className={`min-h-[44px] rounded-xl text-sm font-bold ${
              tab === 'entry'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Quick Entry
          </button>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`min-h-[44px] rounded-xl text-sm font-bold ${
              tab === 'leaderboard'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Leaderboard
          </button>
        </div>

        {tab === 'entry' ? (
          <>
            <div className="card p-3.5">
              <label className="field-label mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-field"
              />
            </div>

            {loading ? (
              <ListSkeleton rows={5} />
            ) : (
              <div className="space-y-2.5">
                {students.map((s) => (
                  <div
                    key={s.studentId}
                    className={`card space-y-2.5 p-3.5 ${
                      s.status !== 'Active' ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {s.fullName}
                        </div>
                        <div className="text-xs text-slate-500">{s.studentId}</div>
                      </div>
                      <button
                        type="button"
                        disabled={s.status !== 'Active'}
                        onClick={() => openModal(s)}
                        className="min-h-[40px] rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 dark:bg-indigo-950 dark:text-indigo-300"
                      >
                        + Tap to Add
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-indigo-50/70 px-3 py-2 dark:bg-indigo-950/40">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Perf:
                        </span>{' '}
                        Today <strong>{s.performance.today}</strong> · Wk{' '}
                        <strong>{s.performance.week}</strong> · All{' '}
                        <strong>{s.performance.overall}</strong>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 px-3 py-2 dark:bg-emerald-950/40">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          Disc:
                        </span>{' '}
                        Today <strong>{s.discipline.today}</strong> · Wk{' '}
                        <strong>{s.discipline.week}</strong> · All{' '}
                        <strong>{s.discipline.overall}</strong>
                      </div>
                    </div>

                    {s.todayEntries?.length > 0 && (
                      <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                        {s.todayEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-bold capitalize">{entry.type}: </span>
                              <span
                                className={`font-black ${
                                  entry.value >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {entry.value > 0 && entry.type === 'discipline'
                                  ? `+${entry.value}`
                                  : entry.value}
                              </span>
                              {entry.reason && (
                                <span className="text-slate-500"> · {entry.reason}</span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(s, entry)}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                                title="Edit point entry"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(entry)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50"
                                title="Delete point entry"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'overall', label: 'Overall' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`min-h-[42px] rounded-xl text-xs font-bold ${
                    period === p.id
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {leaderboard.starOfTheWeek && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 p-4 text-white shadow-md">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                  <Trophy className="h-4 w-4" /> Star of the{' '}
                  {period === 'week' ? 'Week' : period === 'month' ? 'Month' : 'Batch'}
                </div>
                <div className="mt-1 text-xl font-black">
                  {leaderboard.starOfTheWeek.fullName}
                </div>
                <div className="text-xs font-semibold opacity-95">
                  {leaderboard.starOfTheWeek.total} Total Points (Perf:{' '}
                  {leaderboard.starOfTheWeek.performance} · Disc:{' '}
                  {leaderboard.starOfTheWeek.discipline})
                </div>
              </div>
            )}

            {loading ? (
              <ListSkeleton rows={5} />
            ) : (
              <div className="space-y-2">
                {leaderboard.leaderboard.map((row) => (
                  <div
                    key={row.studentId}
                    className="card flex items-center justify-between p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-black text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        #{row.rank}
                      </div>
                      <div>
                        <div className="font-bold">{row.fullName}</div>
                        <div className="text-xs text-slate-500">
                          Perf {row.performance} · Disc {row.discipline}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-lg font-black text-indigo-700 dark:text-indigo-300">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      {row.total}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stepper Point Entry / Edit Sheet */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="card w-full max-w-md p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {editingPointId ? 'Edit Points · ' : ''}
                  {selectedStudent.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedStudent.studentId} · {batch}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePoint} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchType('performance')}
                  className={`min-h-[48px] rounded-xl border-2 text-xs font-extrabold ${
                    pointType === 'performance'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  Performance (0–10)
                </button>
                <button
                  type="button"
                  onClick={() => switchType('discipline')}
                  className={`min-h-[48px] rounded-xl border-2 text-xs font-extrabold ${
                    pointType === 'discipline'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  Discipline (−10 to +10)
                </button>
              </div>

              {/* Big Stepper */}
              <div className="flex items-center justify-center gap-4 py-2">
                <button
                  type="button"
                  onClick={() => adjustValue(-1)}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-300 bg-slate-50 text-slate-800 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <Minus className="h-6 w-6" />
                </button>
                <div className="min-w-[80px] text-center text-4xl font-black text-indigo-700 dark:text-indigo-300">
                  {value > 0 && pointType === 'discipline' ? `+${value}` : value}
                </div>
                <button
                  type="button"
                  onClick={() => adjustValue(1)}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-300 bg-slate-50 text-slate-800 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <Plus className="h-6 w-6" />
                </button>
              </div>

              <div>
                <label className="field-label">Remark (Optional)</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    pointType === 'performance'
                      ? 'e.g. Reading drill, fluency'
                      : 'e.g. Helped peer / Talking in class'
                  }
                  className="input-field"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {saving
                  ? 'Saving...'
                  : editingPointId
                    ? 'Update Points'
                    : 'Save Points'}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Point Entry?"
        message={
          deleteTarget
            ? `Delete this ${deleteTarget.type} point entry (${deleteTarget.value})?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={handleDeletePoint}
        onClose={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
