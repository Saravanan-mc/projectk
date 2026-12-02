import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Phone,
  MessageCircle,
  Edit3,
  Trash2,
  IndianRupee,
  RotateCcw,
  AlertTriangle,
  Star,
  Calendar,
  KeyRound,
  X,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  BlackMarkBadge,
  FeeStatusBadge,
  StudentStatusBadge,
} from '../components/StatusBadge';
import {
  formatCurrency,
  formatDisplayDate,
  getInitials,
  telUrl,
  todayStr,
  whatsappUrl,
} from '../utils/format';

export function StudentProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [removeModal, setRemoveModal] = useState(false);
  const [permanentDeleteModal, setPermanentDeleteModal] = useState(false);
  const [reinstateModal, setReinstateModal] = useState(false);
  const [bmModal, setBmModal] = useState(false);
  const [revokeModal, setRevokeModal] = useState(null);

  const [editBmModal, setEditBmModal] = useState(null);
  const [deleteBmModal, setDeleteBmModal] = useState(null);

  const [editPointModal, setEditPointModal] = useState(null);
  const [deletePointModal, setDeletePointModal] = useState(null);
  const [resetPwModal, setResetPwModal] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/students/${encodeURIComponent(id)}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleRemove = async () => {
    try {
      await api.delete(`/api/students/${encodeURIComponent(id)}`);
      showToast('Student moved to Removed archive');
      navigate('/students');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handlePermanentDelete = async () => {
    try {
      await api.delete(`/api/students/${encodeURIComponent(id)}?permanent=true`);
      showToast('Student and all records permanently deleted');
      navigate('/students');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResetPassword = async ({ reason: newPassword }) => {
    if (String(newPassword || '').length < 4) {
      const msg = 'Password must be at least 4 characters';
      showToast(msg, 'error');
      throw new Error(msg);
    }
    try {
      await api.put(`/api/students/${encodeURIComponent(id)}`, { newPassword });
      showToast('Student login password updated');
    } catch (err) {
      showToast(err.message, 'error');
      throw err;
    }
  };

  const handleReinstate = async ({ reason, checked }) => {
    try {
      await api.post(`/api/students/${encodeURIComponent(id)}/reinstate`, {
        reason,
        revokeMarks: checked,
      });
      showToast('Student reinstated to Active');
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddBlackMark = async ({ reason }) => {
    try {
      const res = await api.post('/api/blackmarks', {
        studentId: id,
        date: todayStr(),
        reason,
      });
      if (res.autoSuspended) {
        showToast('Black mark added · Student auto-suspended!', 'error');
      } else {
        showToast('Black mark recorded');
      }
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRevokeBlackMark = async ({ reason }) => {
    if (!revokeModal) return;
    try {
      await api.post(`/api/blackmarks/${encodeURIComponent(revokeModal.id)}/revoke`, {
        revokeReason: reason || 'Forgiven by Super Admin',
      });
      showToast('Black mark revoked');
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveEditBm = async (e) => {
    e.preventDefault();
    if (!editBmModal) return;
    try {
      await api.put(`/api/blackmarks/${encodeURIComponent(editBmModal.id)}`, {
        reason: editBmModal.reason,
        date: editBmModal.date,
      });
      showToast('Black mark updated');
      setEditBmModal(null);
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteBm = async () => {
    if (!deleteBmModal) return;
    try {
      await api.delete(`/api/blackmarks/${encodeURIComponent(deleteBmModal.id)}`);
      showToast('Black mark deleted');
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveEditPoint = async (e) => {
    e.preventDefault();
    if (!editPointModal) return;
    try {
      await api.put(`/api/points/${encodeURIComponent(editPointModal.id)}`, {
        type: editPointModal.type,
        value: Number(editPointModal.value),
        date: editPointModal.date,
        reason: editPointModal.reason,
      });
      showToast('Point entry updated');
      setEditPointModal(null);
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeletePoint = async () => {
    if (!deletePointModal) return;
    try {
      await api.delete(`/api/points/${encodeURIComponent(deletePointModal.id)}`);
      showToast('Point entry deleted');
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <AppShell title="Student Profile" backTo="/students">
        <ListSkeleton rows={5} />
      </AppShell>
    );
  }

  if (error || !data) {
    return (
      <AppShell title="Student Profile" backTo="/students">
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sm font-semibold text-rose-600">
            {error || 'Student not found'}
          </p>
          <button
            type="button"
            onClick={loadProfile}
            className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const {
    student,
    feeSummary,
    payments,
    attendanceSummary,
    pointsSummary,
    blackMarks,
    activeBlackMarks,
    settings,
    weeklyTests,
  } = data;

  return (
    <AppShell
      title={student.fullName}
      backTo="/students"
      rightAction={
        <button
          type="button"
          onClick={() => navigate(`/students/${student.studentId}/edit`)}
          className="flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
        >
          <Edit3 className="h-4 w-4" /> Edit
        </button>
      }
    >
      <div className="space-y-4">
        {/* Profile Header Card */}
        <div className="card p-4">
          <div className="flex items-start gap-3.5">
            {student.photoUrl ? (
              <img
                src={student.photoUrl}
                alt={student.fullName}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl font-black text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                {getInitials(student.fullName)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {student.fullName}
                </h2>
                <StudentStatusBadge status={student.status} />
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {student.studentId} · {student.batch}
                {student.age !== null && student.age !== undefined ? ` · Age ${student.age}` : ''}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {feeSummary && <FeeStatusBadge status={feeSummary.status} />}
                <BlackMarkBadge
                  count={activeBlackMarks}
                  warnAt={settings.blackMarkWarnAt}
                  alertAt={settings.blackMarkAlertAt}
                  status={student.status}
                />
              </div>
            </div>
          </div>

          {/* Call / WhatsApp / Reinstate */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {student.phone && (
              <>
                <a
                  href={telUrl(student.phone)}
                  className="btn-touch border border-slate-300 bg-white text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Phone className="h-4 w-4 text-indigo-600" />
                  Call {student.phone}
                </a>
                <a
                  href={whatsappUrl(
                    student.phone,
                    `Vanakkam! Message from Kalai Tuition Center regarding ${student.fullName} (${student.studentId}).`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-touch bg-emerald-600 text-sm text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp Parent
                </a>
              </>
            )}
          </div>

          {student.status !== 'Active' && (
            <button
              type="button"
              onClick={() => setReinstateModal(true)}
              className="btn-touch mt-2.5 w-full bg-indigo-600 text-sm text-white hover:bg-indigo-700"
            >
              <RotateCcw className="h-4 w-4" />
              Reinstate Student to Active
            </button>
          )}
        </div>

        {/* Fee Summary (Spoken = One-Time Payment, Normal = Monthly Payment Due) */}
        {feeSummary && (
          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {feeSummary.mode === 'spoken' ? 'One-Time Fee Collection' : 'Monthly Fee & Due'}
              </h3>
              <FeeStatusBadge status={feeSummary.status} />
            </div>

            {feeSummary.mode === 'spoken' ? (
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                  <div className="text-xs text-slate-500">One-Time Course Fee</div>
                  <div className="text-base font-extrabold">
                    {formatCurrency(feeSummary.referenceTotalFee)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                  <div className="text-xs text-emerald-700 dark:text-emerald-300">
                    Total Collected
                  </div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(feeSummary.paidAmount)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                  <div className="text-xs text-slate-500">
                    Monthly ({feeSummary.monthsElapsed}m)
                  </div>
                  <div className="text-base font-extrabold">
                    {formatCurrency(feeSummary.monthlyFee)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                  <div className="text-xs text-emerald-700 dark:text-emerald-300">Paid</div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(feeSummary.paidAmount)}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5 dark:bg-rose-950/50">
                  <div className="text-xs text-rose-700 dark:text-rose-300">Due</div>
                  <div className="text-base font-extrabold text-rose-700 dark:text-rose-300">
                    {formatCurrency(feeSummary.dueAmount)}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate(`/students/${student.studentId}/fees`)}
              className="btn-touch w-full bg-emerald-600 text-sm text-white hover:bg-emerald-700"
            >
              <IndianRupee className="h-4 w-4" />
              {feeSummary.mode === 'spoken'
                ? payments.length > 0
                  ? `View One-Time Receipt (${payments.length})`
                  : 'Collect One-Time Fee'
                : `Collect Monthly Fee / Receipts (${payments.length})`}
            </button>
          </div>
        )}

        {/* Attendance Summary */}
        <div className="card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Attendance
            </h3>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-extrabold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {attendanceSummary.percentage}%
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
            <div className="rounded-xl bg-emerald-50 py-2 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              Present: {attendanceSummary.present}
            </div>
            <div className="rounded-xl bg-rose-50 py-2 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              Absent: {attendanceSummary.absent}
            </div>
            <div className="rounded-xl bg-amber-50 py-2 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              Late: {attendanceSummary.late}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate(`/attendance?batch=${encodeURIComponent(student.batch)}`)
            }
            className="btn-touch w-full border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            <Calendar className="h-4 w-4" />
            Open Batch Attendance
          </button>
        </div>

        {/* Daily Points (Spoken English) with Edit/Delete */}
        {student.isSpoken && (
          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Daily Points
              </h3>
              <button
                type="button"
                onClick={() => navigate(`/points?batch=${encodeURIComponent(student.batch)}`)}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400"
              >
                <Star className="h-4 w-4" /> Add Points
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/40">
                <div className="font-bold text-indigo-800 dark:text-indigo-200">
                  Performance
                </div>
                <div className="mt-1.5 space-y-1 text-slate-700 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>Today</span>
                    <strong>{pointsSummary.performance.today}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>This Week</span>
                    <strong>{pointsSummary.performance.week}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>This Month</span>
                    <strong>{pointsSummary.performance.month}</strong>
                  </div>
                  <div className="flex justify-between border-t border-indigo-200 pt-1 dark:border-indigo-800">
                    <span>Overall</span>
                    <strong>{pointsSummary.performance.overall}</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                <div className="font-bold text-emerald-800 dark:text-emerald-200">
                  Discipline
                </div>
                <div className="mt-1.5 space-y-1 text-slate-700 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>Today</span>
                    <strong>{pointsSummary.discipline.today}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>This Week</span>
                    <strong>{pointsSummary.discipline.week}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>This Month</span>
                    <strong>{pointsSummary.discipline.month}</strong>
                  </div>
                  <div className="flex justify-between border-t border-emerald-200 pt-1 dark:border-emerald-800">
                    <span>Overall</span>
                    <strong>{pointsSummary.discipline.overall}</strong>
                  </div>
                </div>
              </div>
            </div>

            {pointsSummary.entries?.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Recent Entries
                </div>
                {pointsSummary.entries.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold capitalize">{entry.type} </span>
                      <span
                        className={`font-black ${
                          entry.value >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {entry.value > 0 && entry.type === 'discipline'
                          ? `+${entry.value}`
                          : entry.value}
                      </span>
                      <span className="text-slate-500">
                        {' '}
                        · {formatDisplayDate(entry.date)}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditPointModal({
                            id: entry.id,
                            type: entry.type,
                            value: String(entry.value),
                            date: entry.date,
                            reason: entry.reason || '',
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                        title="Edit point"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePointModal(entry)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50"
                        title="Delete point"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Weekly Test Progress Chart (Last 8 Weeks) */}
        {student.isSpoken && (
          <div className="card space-y-3 p-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Weekly Test Progress (Last 8 Tests)
            </h3>
            {weeklyTests.length === 0 ? (
              <p className="text-sm text-slate-500">No weekly test marks recorded yet.</p>
            ) : (
              <>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={weeklyTests.map((t) => ({
                        label: formatDisplayDate(t.date).slice(0, 6),
                        pct: t.percentage ?? 0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="pct"
                        name="Score %"
                        stroke="#4F46E5"
                        strokeWidth={3}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5">
                  {weeklyTests
                    .slice()
                    .reverse()
                    .map((t) => (
                      <div
                        key={t.testId}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                      >
                        <div>
                          <div className="font-bold">{t.name}</div>
                          <div className="text-slate-500">{formatDisplayDate(t.date)}</div>
                        </div>
                        <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                          {t.marks === 'AB'
                            ? 'AB (Absent)'
                            : `${t.marks}/${t.maxMarks} (${t.percentage}%)`}
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Black Marks (Edit / Revoke / Delete) */}
        <div className="card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Black Marks ({activeBlackMarks} active)
            </h3>
            <button
              type="button"
              onClick={() => setBmModal(true)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700"
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Add Black Mark
            </button>
          </div>

          {blackMarks.length === 0 ? (
            <p className="text-sm text-slate-500">Clean record — zero black marks.</p>
          ) : (
            <div className="space-y-2">
              {blackMarks.map((bm) => (
                <div
                  key={bm.id}
                  className={`space-y-2 rounded-xl border p-3 text-xs ${
                    bm.revoked
                      ? 'border-slate-200 bg-slate-50 opacity-65 dark:border-slate-800 dark:bg-slate-800/50'
                      : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {bm.reason}
                    </div>
                    <div className="mt-0.5 text-slate-500">
                      {formatDisplayDate(bm.date)} · by {bm.enteredBy}
                    </div>
                    {bm.revoked && (
                      <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-300">
                        Revoked by {bm.revokedBy}: {bm.revokeReason}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                    {!bm.revoked && (
                      <button
                        type="button"
                        onClick={() => setRevokeModal(bm)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Revoke
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setEditBmModal({ id: bm.id, reason: bm.reason, date: bm.date })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteBmModal(bm)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1.5 font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Personal & Parent Info */}
        <div className="card space-y-2.5 p-4 text-sm">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Student &amp; Parent Details
          </h3>
          <div className="grid grid-cols-2 gap-y-2 text-xs sm:text-sm">
            <span className="text-slate-500">Joining Date</span>
            <span className="font-semibold">{formatDisplayDate(student.joiningDate)}</span>
            <span className="text-slate-500">Gender</span>
            <span className="font-semibold">{student.gender || '—'}</span>
            {student.dob && (
              <>
                <span className="text-slate-500">Date of Birth</span>
                <span className="font-semibold">
                  {formatDisplayDate(student.dob)} ({student.age} yrs)
                </span>
              </>
            )}
            <span className="text-slate-500">Education</span>
            <span className="font-semibold">
              {student.educationType === 'College'
                ? student.degreeName || 'College'
                : student.standard || '—'}
            </span>
            {student.isSpoken && (
              <>
                <span className="text-slate-500">Father</span>
                <span className="font-semibold">
                  {student.fatherName || '—'}
                  {student.fatherOccupation ? ` (${student.fatherOccupation})` : ''}
                </span>
                <span className="text-slate-500">Mother</span>
                <span className="font-semibold">
                  {student.motherName || '—'}
                  {student.motherOccupation ? ` (${student.motherOccupation})` : ''}
                </span>
              </>
            )}
            <span className="text-slate-500">Address</span>
            <span className="font-semibold">{student.address || '—'}</span>
            {student.notes && (
              <>
                <span className="text-slate-500">Notes</span>
                <span className="font-semibold">{student.notes}</span>
              </>
            )}
          </div>
        </div>

        {/* Super Admin Password Reset & Soft Remove / Permanent Delete */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setResetPwModal(true)}
            className="btn-touch w-full border border-indigo-200 bg-indigo-50 text-sm text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300"
          >
            <KeyRound className="h-4 w-4" />
            Reset Student Login Password (Super Admin)
          </button>
          {student.status !== 'Removed' && (
            <button
              type="button"
              onClick={() => setRemoveModal(true)}
              className="btn-touch w-full border border-rose-200 bg-rose-50 text-sm text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
              Remove Student (Soft Delete · Keep History)
            </button>
          )}
          <button
            type="button"
            onClick={() => setPermanentDeleteModal(true)}
            className="btn-touch w-full bg-rose-600 text-sm text-white hover:bg-rose-700"
          >
            <Trash2 className="h-4 w-4" />
            Permanently Delete Student &amp; All Records
          </button>
        </div>
      </div>

      {/* Edit Point Modal */}
      {editPointModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditPointModal(null)}
        >
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Point Entry
              </h3>
              <button
                type="button"
                onClick={() => setEditPointModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditPoint} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Type</label>
                  <select
                    value={editPointModal.type}
                    onChange={(e) =>
                      setEditPointModal((p) => ({ ...p, type: e.target.value }))
                    }
                    className="input-field"
                  >
                    <option value="performance">Performance (0–10)</option>
                    <option value="discipline">Discipline (-10..+10)</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Value *</label>
                  <input
                    type="number"
                    required
                    value={editPointModal.value}
                    onChange={(e) =>
                      setEditPointModal((p) => ({ ...p, value: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Date</label>
                <input
                  type="date"
                  required
                  value={editPointModal.date}
                  onChange={(e) =>
                    setEditPointModal((p) => ({ ...p, date: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Remark</label>
                <input
                  type="text"
                  value={editPointModal.reason}
                  onChange={(e) =>
                    setEditPointModal((p) => ({ ...p, reason: e.target.value }))
                  }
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

      {/* Edit Black Mark Modal */}
      {editBmModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditBmModal(null)}
        >
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Black Mark
              </h3>
              <button
                type="button"
                onClick={() => setEditBmModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditBm} className="space-y-3.5">
              <div>
                <label className="field-label">Date</label>
                <input
                  type="date"
                  required
                  value={editBmModal.date}
                  onChange={(e) =>
                    setEditBmModal((p) => ({ ...p, date: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={editBmModal.reason}
                  onChange={(e) =>
                    setEditBmModal((p) => ({ ...p, reason: e.target.value }))
                  }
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

      {/* Confirmation Modals */}
      <ConfirmModal
        open={removeModal}
        title="Remove Student?"
        message={`This marks ${student.fullName} (${student.studentId}) as Removed and hides them from active lists while preserving attendance, fee, and test history.`}
        confirmLabel="Yes, Soft Remove"
        onConfirm={handleRemove}
        onClose={() => setRemoveModal(false)}
      />

      <ConfirmModal
        open={permanentDeleteModal}
        title="Permanently Delete Student?"
        message={`This will permanently erase ${student.fullName} (${student.studentId}) along with all their attendance, fees, points, black marks, and test marks. This cannot be undone.`}
        confirmLabel="Yes, Delete Forever"
        onConfirm={handlePermanentDelete}
        onClose={() => setPermanentDeleteModal(false)}
      />

      <ConfirmModal
        open={reinstateModal}
        title="Reinstate Student"
        message={`Reinstate ${student.fullName} back to Active status.`}
        confirmLabel="Reinstate"
        confirmTone="primary"
        requireReason
        reasonLabel="Reinstatement Reason"
        reasonPlaceholder="e.g. Parent met head teacher and promised improvement"
        extraCheckboxLabel="Also revoke all active black marks for this student"
        onConfirm={handleReinstate}
        onClose={() => setReinstateModal(false)}
      />

      <ConfirmModal
        open={bmModal}
        title="Add Black Mark"
        message={`Record a serious discipline black mark for ${student.fullName}. Auto-suspends if active marks exceed ${settings.blackMarkSuspendAbove}.`}
        confirmLabel="Issue Black Mark"
        requireReason
        reasonLabel="Reason"
        reasonPlaceholder="Describe the behavior incident..."
        onConfirm={handleAddBlackMark}
        onClose={() => setBmModal(false)}
      />

      <ConfirmModal
        open={Boolean(revokeModal)}
        title="Revoke Black Mark"
        message={revokeModal ? `Forgive black mark: "${revokeModal.reason}"` : ''}
        confirmLabel="Revoke Mark"
        confirmTone="primary"
        requireReason
        reasonLabel="Revoke Reason"
        reasonPlaceholder="Reason for forgiving this black mark..."
        onConfirm={handleRevokeBlackMark}
        onClose={() => setRevokeModal(null)}
      />

      <ConfirmModal
        open={Boolean(deleteBmModal)}
        title="Delete Black Mark?"
        message={deleteBmModal ? `Permanently delete black mark: "${deleteBmModal.reason}"?` : ''}
        confirmLabel="Delete"
        onConfirm={handleDeleteBm}
        onClose={() => setDeleteBmModal(null)}
      />

      <ConfirmModal
        open={resetPwModal}
        title="Reset Student Password"
        message={`Enter a new login password for ${student.fullName} (${student.studentId}).`}
        confirmLabel="Update Password"
        confirmTone="primary"
        requireReason
        trimReason={false}
        reasonLabel="New Password (min 4 chars)"
        reasonPlaceholder="Enter new login password..."
        onConfirm={handleResetPassword}
        onClose={() => setResetPwModal(false)}
      />

      <ConfirmModal
        open={Boolean(deletePointModal)}
        title="Delete Point Entry?"
        message={
          deletePointModal
            ? `Delete this ${deletePointModal.type} point entry (${deletePointModal.value})?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={handleDeletePoint}
        onClose={() => setDeletePointModal(null)}
      />
    </AppShell>
  );
}
