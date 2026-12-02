import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Save,
  Download,
  Share2,
  FileSpreadsheet,
  Trophy,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import { SPOKEN_BATCHES, formatDisplayDate, todayStr } from '../utils/format';
import { downloadElementAsPdf, shareOrDownloadImage } from '../utils/export';

export function WeeklyTestsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialBatch = SPOKEN_BATCHES.includes(searchParams.get('batch'))
    ? searchParams.get('batch')
    : 'All';
  const resultCardRef = useRef(null);

  const [batchFilter, setBatchFilter] = useState(initialBatch);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [newTest, setNewTest] = useState({
    batch: initialBatch !== 'All' ? initialBatch : 'Reading',
    name: '',
    date: todayStr(),
    maxMarks: '50',
  });

  const [activeTestData, setActiveTestData] = useState(null);
  const [markInputs, setMarkInputs] = useState({});
  const [savingMarks, setSavingMarks] = useState(false);

  const [editTest, setEditTest] = useState(null);
  const [deleteTestTarget, setDeleteTestTarget] = useState(null);

  const loadTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/tests?batch=${encodeURIComponent(batchFilter)}`);
      setTests(res.tests || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [batchFilter, showToast]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const openTestMarks = async (testId) => {
    try {
      const data = await api.get(`/api/tests/${encodeURIComponent(testId)}/marks`);
      setActiveTestData(data);
      const map = {};
      for (const r of data.rows) {
        map[r.studentId] = r.marks !== null && r.marks !== undefined ? String(r.marks) : '';
      }
      setMarkInputs(map);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateTest = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/tests', {
        ...newTest,
        maxMarks: Number(newTest.maxMarks),
      });
      showToast('Weekly test created');
      setShowCreate(false);
      setNewTest({ batch: 'Reading', name: '', date: todayStr(), maxMarks: '50' });
      await loadTests();
      await openTestMarks(res.test.testId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveEditTest = async (e) => {
    e.preventDefault();
    if (!editTest) return;
    try {
      await api.put(`/api/tests/${encodeURIComponent(editTest.testId)}`, {
        batch: editTest.batch,
        name: editTest.name,
        date: editTest.date,
        maxMarks: Number(editTest.maxMarks),
      });
      showToast('Weekly test updated');
      const updatedId = editTest.testId;
      setEditTest(null);
      await loadTests();
      if (activeTestData?.test.testId === updatedId) {
        await openTestMarks(updatedId);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteTest = async () => {
    if (!deleteTestTarget) return;
    try {
      await api.delete(`/api/tests/${encodeURIComponent(deleteTestTarget.testId)}`);
      showToast('Weekly test deleted');
      if (activeTestData?.test.testId === deleteTestTarget.testId) {
        setActiveTestData(null);
      }
      await loadTests();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleClearSingleMark = async (studentId) => {
    if (!activeTestData) return;
    try {
      const res = await api.delete(
        `/api/tests/${encodeURIComponent(activeTestData.test.testId)}/marks/${encodeURIComponent(studentId)}`
      );
      setActiveTestData(res);
      setMarkInputs((prev) => ({ ...prev, [studentId]: '' }));
      showToast('Mark cleared');
      await loadTests();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveMarks = async () => {
    if (!activeTestData) return;
    const entries = Object.entries(markInputs)
      .filter(([, val]) => String(val).trim() !== '')
      .map(([studentId, val]) => ({
        studentId,
        marks: String(val).trim().toUpperCase(),
      }));

    if (entries.length === 0) {
      showToast('Enter at least one student mark or AB', 'error');
      return;
    }

    setSavingMarks(true);
    try {
      const res = await api.post(
        `/api/tests/${encodeURIComponent(activeTestData.test.testId)}/marks`,
        { entries }
      );
      setActiveTestData(res);
      showToast('Marks saved & ranks updated');
      await loadTests();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingMarks(false);
    }
  };

  if (activeTestData) {
    const { test, rows, stats } = activeTestData;
    return (
      <AppShell
        title={test.name}
        backTo={null}
        rightAction={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setEditTest({
                  testId: test.testId,
                  batch: test.batch,
                  name: test.name,
                  date: test.date,
                  maxMarks: String(test.maxMarks),
                })
              }
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              title="Edit test"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTestTarget(test)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
              title="Delete test"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTestData(null)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              All
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Summary Card (Printable/Shareable Target) */}
          <div
            ref={resultCardRef}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                  Kalai Tuition Center · Weekly Test
                </div>
                <h2 className="text-lg font-black">{test.name}</h2>
                <p className="text-xs text-slate-500">
                  {test.batch} · {formatDisplayDate(test.date)} · Max {test.maxMarks}
                </p>
              </div>
              <div className="rounded-xl bg-indigo-50 px-3 py-1.5 text-right">
                <div className="text-[11px] font-bold text-indigo-700">Class Avg</div>
                <div className="text-base font-black text-indigo-700">
                  {stats.classAverage}/{test.maxMarks} ({stats.averagePct}%)
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1.5">
              {rows.map((r) => (
                <div
                  key={r.studentId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 font-black text-indigo-800">
                      {r.rank ? `#${r.rank}` : '—'}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">{r.fullName}</div>
                      <div className="text-[11px] text-slate-500">{r.studentId}</div>
                    </div>
                  </div>
                  <div className="text-right font-extrabold">
                    {r.isAbsent ? (
                      <span className="text-rose-600">AB</span>
                    ) : r.marks !== null ? (
                      <span className="text-emerald-700">
                        {r.marks}/{test.maxMarks} ({r.percentage}%)
                      </span>
                    ) : (
                      <span className="text-slate-400">Pending</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Export Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  if (resultCardRef.current) {
                    await shareOrDownloadImage(
                      resultCardRef.current,
                      `${test.testId}-results.png`,
                      `${test.name} (${test.batch}) Results`
                    );
                  }
                } catch (err) {
                  showToast(err.message || 'Could not export image', 'error');
                }
              }}
              className="btn-touch bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700"
            >
              <Share2 className="h-4 w-4" /> WhatsApp Img
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  if (resultCardRef.current) {
                    await downloadElementAsPdf(resultCardRef.current, `${test.testId}-results.pdf`);
                  }
                } catch (err) {
                  showToast(err.message || 'Could not export PDF', 'error');
                }
              }}
              className="btn-touch bg-indigo-600 px-2 text-xs text-white hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" /> PDF
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await api.download(
                    `/api/reports/tests?testId=${encodeURIComponent(test.testId)}&format=csv`,
                    `${test.testId}.csv`
                  );
                } catch (err) {
                  showToast(err.message || 'Could not download CSV', 'error');
                }
              }}
              className="btn-touch border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel/CSV
            </button>
          </div>

          {/* Fast Marks Entry */}
          <div className="card space-y-3 p-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Enter / Edit Marks (Max {test.maxMarks})
            </h3>
            <div className="space-y-2.5">
              {rows.map((r) => {
                const val = markInputs[r.studentId] ?? '';
                const isAB = String(val).toUpperCase() === 'AB';
                return (
                  <div
                    key={r.studentId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{r.fullName}</div>
                      <div className="text-xs text-slate-500">{r.studentId}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={val}
                        onChange={(e) =>
                          setMarkInputs((prev) => ({
                            ...prev,
                            [r.studentId]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className="input-field min-h-[44px] w-16 text-center font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMarkInputs((prev) => ({
                            ...prev,
                            [r.studentId]: isAB ? '' : 'AB',
                          }))
                        }
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold ${
                          isAB
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        AB
                      </button>
                      {r.marks !== null && (
                        <button
                          type="button"
                          onClick={() => handleClearSingleMark(r.studentId)}
                          className="flex h-11 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          title="Clear saved mark"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={savingMarks}
              onClick={handleSaveMarks}
              className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Save className="h-5 w-5" />
              {savingMarks ? 'Saving...' : 'Save Marks & Calculate Ranks'}
            </button>
          </div>
        </div>

        {/* Edit Test Modal */}
        {editTest && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
            onClick={() => setEditTest(null)}
          >
            <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Edit Weekly Test
                </h3>
                <button
                  type="button"
                  onClick={() => setEditTest(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSaveEditTest} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="field-label">Batch</label>
                    <select
                      value={editTest.batch}
                      onChange={(e) => setEditTest((p) => ({ ...p, batch: e.target.value }))}
                      className="input-field"
                    >
                      {SPOKEN_BATCHES.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Max Marks *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={editTest.maxMarks}
                      onChange={(e) =>
                        setEditTest((p) => ({ ...p, maxMarks: e.target.value }))
                      }
                      className="input-field"
                    />
                  </div>
                </div>
                <div>
                  <label className="field-label">Test Name *</label>
                  <input
                    type="text"
                    required
                    value={editTest.name}
                    onChange={(e) => setEditTest((p) => ({ ...p, name: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Date</label>
                  <input
                    type="date"
                    required
                    value={editTest.date}
                    onChange={(e) => setEditTest((p) => ({ ...p, date: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <button
                  type="submit"
                  className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Save Changes
                </button>
              </form>
            </div>
          </div>
        )}

        <ConfirmModal
          open={Boolean(deleteTestTarget)}
          title="Delete Weekly Test?"
          message={
            deleteTestTarget
              ? `Permanently delete "${deleteTestTarget.name}" and all student marks recorded for it?`
              : ''
          }
          confirmLabel="Delete Test"
          onConfirm={handleDeleteTest}
          onClose={() => setDeleteTestTarget(null)}
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Weekly Tests"
      backTo="/"
      rightAction={
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="flex h-11 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New Test
        </button>
      }
    >
      <div className="space-y-4">
        {showCreate && (
          <form onSubmit={handleCreateTest} className="card space-y-3.5 p-4">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Create Weekly Test
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Batch *</label>
                <select
                  value={newTest.batch}
                  onChange={(e) => setNewTest((p) => ({ ...p, batch: e.target.value }))}
                  className="input-field"
                >
                  {SPOKEN_BATCHES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Max Marks *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={newTest.maxMarks}
                  onChange={(e) => setNewTest((p) => ({ ...p, maxMarks: e.target.value }))}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="field-label">Test Name *</label>
              <input
                type="text"
                required
                value={newTest.name}
                onChange={(e) => setNewTest((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Week 4 Vocabulary & Speaking"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Test Date</label>
              <input
                type="date"
                value={newTest.date}
                onChange={(e) => setNewTest((p) => ({ ...p, date: e.target.value }))}
                className="input-field"
              />
            </div>
            <button
              type="submit"
              className="btn-touch w-full bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Create &amp; Enter Marks
            </button>
          </form>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...SPOKEN_BATCHES].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBatchFilter(b)}
              className={`min-h-[42px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold ${
                batchFilter === b
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        {loading ? (
          <ListSkeleton rows={4} />
        ) : tests.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">
            No weekly tests created yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {tests.map((t) => (
              <div key={t.testId} className="card space-y-2 p-4">
                <button
                  type="button"
                  onClick={() => openTestMarks(t.testId)}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {t.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {t.batch} · {formatDisplayDate(t.date)} · Max {t.maxMarks}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      <span>Avg: {t.stats.classAverage}/{t.maxMarks}</span>
                      <span>·</span>
                      <span>{t.stats.appeared} appeared</span>
                      {t.stats.absent > 0 && <span>· {t.stats.absent} AB</span>}
                    </div>
                  </div>
                  <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
                </button>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      setEditTest({
                        testId: t.testId,
                        batch: t.batch,
                        name: t.name,
                        date: t.date,
                        maxMarks: String(t.maxMarks),
                      })
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTestTarget(t)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Test Modal (from list view) */}
      {editTest && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditTest(null)}
        >
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Weekly Test
              </h3>
              <button
                type="button"
                onClick={() => setEditTest(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditTest} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Batch</label>
                  <select
                    value={editTest.batch}
                    onChange={(e) => setEditTest((p) => ({ ...p, batch: e.target.value }))}
                    className="input-field"
                  >
                    {SPOKEN_BATCHES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Max Marks *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editTest.maxMarks}
                    onChange={(e) =>
                      setEditTest((p) => ({ ...p, maxMarks: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Test Name *</label>
                <input
                  type="text"
                  required
                  value={editTest.name}
                  onChange={(e) => setEditTest((p) => ({ ...p, name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Date</label>
                <input
                  type="date"
                  required
                  value={editTest.date}
                  onChange={(e) => setEditTest((p) => ({ ...p, date: e.target.value }))}
                  className="input-field"
                />
              </div>
              <button
                type="submit"
                className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
              >
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTestTarget)}
        title="Delete Weekly Test?"
        message={
          deleteTestTarget
            ? `Permanently delete "${deleteTestTarget.name}" and all student marks recorded for it?`
            : ''
        }
        confirmLabel="Delete Test"
        onConfirm={handleDeleteTest}
        onClose={() => setDeleteTestTarget(null)}
      />
    </AppShell>
  );
}
