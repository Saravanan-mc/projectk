import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, RotateCcw, RefreshCw, Edit3, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import { BlackMarkBadge, StudentStatusBadge } from '../components/StatusBadge';
import { ALL_BATCHES, formatDisplayDate, todayStr } from '../utils/format';

export function BlackMarksPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const batchParam = searchParams.get('batch');
  const initialBatch = ALL_BATCHES.includes(batchParam) ? batchParam : 'All';
  const { showToast } = useToast();

  const [tab, setTab] = useState('flagged'); // 'flagged' | 'issue' | 'history'
  const [batchFilter, setBatchFilter] = useState(initialBatch);
  const [data, setData] = useState({
    records: [],
    suspendedStudents: [],
    flaggedStudents: [],
    thresholds: { warnAt: 3, alertAt: 5, suspendAbove: 5 },
  });
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reinstateTarget, setReinstateTarget] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resetModal, setResetModal] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const stuParams = new URLSearchParams({ status: 'Active+Suspended' });
      if (batchFilter !== 'All') stuParams.set('batch', batchFilter);
      const [bmRes, stuRes] = await Promise.all([
        api.get(`/api/blackmarks?batch=${encodeURIComponent(batchFilter)}`),
        api.get(`/api/students?${stuParams.toString()}`),
      ]);
      setData(bmRes);
      const list = stuRes.students || [];
      setStudents(list);
      setSelectedStudentId((prev) =>
        list.length === 0
          ? ''
          : list.some((s) => s.studentId === prev)
            ? prev
            : list[0].studentId
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, batchFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleIssue = async (e) => {
    e.preventDefault();
    if (!selectedStudentId || !reason.trim()) {
      showToast('Select a student and enter a reason', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/api/blackmarks', {
        studentId: selectedStudentId,
        date,
        reason: reason.trim(),
      });
      if (res.autoSuspended) {
        showToast('Black mark added · Student AUTO-SUSPENDED!', 'error');
      } else {
        showToast(`Black mark recorded (${res.activeBlackMarks} active)`);
      }
      setReason('');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReinstate = async ({ reason: r, checked }) => {
    if (!reinstateTarget) return;
    try {
      await api.post(`/api/students/${encodeURIComponent(reinstateTarget.studentId)}/reinstate`, {
        reason: r,
        revokeMarks: checked,
      });
      showToast(`${reinstateTarget.fullName} reinstated`);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRevoke = async ({ reason: r }) => {
    if (!revokeTarget) return;
    try {
      await api.post(`/api/blackmarks/${encodeURIComponent(revokeTarget.id)}/revoke`, {
        revokeReason: r || 'Forgiven by Super Admin',
      });
      showToast('Black mark revoked');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.put(`/api/blackmarks/${encodeURIComponent(editTarget.id)}`, {
        reason: editTarget.reason,
        date: editTarget.date,
      });
      showToast('Black mark updated');
      setEditTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/api/blackmarks/${encodeURIComponent(deleteTarget.id)}`);
      showToast('Black mark permanently deleted');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleTermReset = async ({ reason: r, checked }) => {
    try {
      const res = await api.post('/api/blackmarks/reset-term', {
        reason: r || 'Academic term reset',
        reinstateSuspended: checked,
      });
      showToast(`Reset ${res.revokedCount} black marks`);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <AppShell title="Black Marks" backTo="/">
      <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...ALL_BATCHES].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBatchFilter(b)}
              className={`min-h-[40px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                batchFilter === b
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Rules: {data.thresholds.warnAt} marks = Yellow Warning · {data.thresholds.alertAt} marks =
          Red Alert · &gt;{data.thresholds.suspendAbove} marks = Automatic Suspension.
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {[
            { id: 'flagged', label: `Flagged (${data.flaggedStudents.length})` },
            { id: 'issue', label: 'Add Mark' },
            { id: 'history', label: 'All Log' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] rounded-xl text-xs font-bold ${
                tab === t.id
                  ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <ListSkeleton rows={5} />
        ) : tab === 'flagged' ? (
          <div className="space-y-3">
            {data.flaggedStudents.length === 0 ? (
              <div className="card p-6 text-center text-sm text-emerald-600">
                No students currently flagged or suspended.
              </div>
            ) : (
              data.flaggedStudents.map((s) => (
                <div key={s.studentId} className="card space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/students/${s.studentId}`)}
                      className="text-left"
                    >
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {s.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {s.studentId} · {s.batch}
                      </div>
                    </button>
                    <StudentStatusBadge status={s.status} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <BlackMarkBadge
                      count={s.activeBlackMarks}
                      warnAt={data.thresholds.warnAt}
                      alertAt={data.thresholds.alertAt}
                      status={s.status}
                    />
                    {s.status === 'Suspended' && (
                      <button
                        type="button"
                        onClick={() => setReinstateTarget(s)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reinstate
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}

            <button
              type="button"
              onClick={() => setResetModal(true)}
              className="btn-touch w-full border border-slate-300 bg-white text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className="h-4 w-4" />
              Term Reset (Clear Active Black Marks)
            </button>
          </div>
        ) : tab === 'issue' ? (
          <form onSubmit={handleIssue} className="card space-y-4 p-4">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Record Black Mark
            </h2>

            <div>
              <label className="field-label">Select Student *</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="input-field"
              >
                {students.map((s) => (
                  <option key={s.studentId} value={s.studentId}>
                    {s.fullName} ({s.studentId} · {s.batch}) [{s.activeBlackMarks} BM]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="field-label">Reason (Required) *</label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe serious behavior issue..."
                className="input-field min-h-[84px]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-touch w-full bg-rose-600 text-white hover:bg-rose-700"
            >
              <AlertTriangle className="h-5 w-5" />
              {submitting ? 'Submitting...' : 'Submit Black Mark'}
            </button>
          </form>
        ) : (
          <div className="space-y-2.5">
            {data.records.map((bm) => (
              <div
                key={bm.id}
                className={`card space-y-2 p-3.5 text-sm ${bm.revoked ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/students/${bm.studentId}`)}
                      className="font-extrabold text-slate-900 hover:underline dark:text-white"
                    >
                      {bm.studentName} ({bm.studentId})
                    </button>
                    <p className="mt-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      {bm.reason}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDisplayDate(bm.date)} · {bm.batch} · Entered by {bm.enteredBy}
                    </p>
                    {bm.revoked && (
                      <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Revoked by {bm.revokedBy}: {bm.revokeReason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                  {!bm.revoked && (
                    <button
                      type="button"
                      onClick={() => setRevokeTarget(bm)}
                      className="inline-flex min-h-[36px] items-center rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      Revoke
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setEditTarget({ id: bm.id, reason: bm.reason, date: bm.date })
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(bm)}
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

      {/* Edit Black Mark Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditTarget(null)}
        >
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Black Mark
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="field-label">Date</label>
                <input
                  type="date"
                  required
                  value={editTarget.date}
                  onChange={(e) => setEditTarget((p) => ({ ...p, date: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={editTarget.reason}
                  onChange={(e) => setEditTarget((p) => ({ ...p, reason: e.target.value }))}
                  className="input-field min-h-[84px]"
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
        open={Boolean(reinstateTarget)}
        title="Reinstate Student"
        message={reinstateTarget ? `Reinstate ${reinstateTarget.fullName} to Active?` : ''}
        confirmLabel="Reinstate"
        confirmTone="primary"
        requireReason
        reasonLabel="Reason"
        extraCheckboxLabel="Also revoke all active black marks for this student"
        onConfirm={handleReinstate}
        onClose={() => setReinstateTarget(null)}
      />

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Black Mark"
        message={revokeTarget ? `Forgive "${revokeTarget.reason}" for ${revokeTarget.studentName}?` : ''}
        confirmLabel="Revoke"
        confirmTone="primary"
        requireReason
        reasonLabel="Revoke Reason"
        onConfirm={handleRevoke}
        onClose={() => setRevokeTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Black Mark?"
        message={
          deleteTarget
            ? `Permanently delete black mark "${deleteTarget.reason}" for ${deleteTarget.studentName}?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={resetModal}
        title="Academic Term Reset"
        message="This revokes all active black marks across all students and logs it in the audit trail."
        confirmLabel="Reset Active Marks"
        confirmTone="primary"
        requireReason
        reasonLabel="Term Reset Label"
        reasonPlaceholder="e.g. Term 2 Reset 2026"
        extraCheckboxLabel="Also reinstate all currently suspended students"
        onConfirm={handleTermReset}
        onClose={() => setResetModal(false)}
      />
    </AppShell>
  );
}
