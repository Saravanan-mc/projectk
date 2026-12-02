import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IndianRupee,
  Download,
  Share2,
  MessageCircle,
  CheckCircle2,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import { FeeStatusBadge } from '../components/StatusBadge';
import {
  formatCurrency,
  formatDisplayDate,
  todayStr,
  whatsappUrl,
} from '../utils/format';
import { downloadElementAsPdf, shareOrDownloadImage } from '../utils/export';

export function FeePaymentPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const receiptRef = useRef(null);

  const [feeData, setFeeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [mode, setMode] = useState('Cash');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState(null);

  const [editingPayment, setEditingPayment] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadFees = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.get(`/api/students/${encodeURIComponent(id)}/fees`);
      setFeeData(data);
      if (data.summary.mode === 'normal_due' && data.summary.dueAmount > 0) {
        setAmount(String(data.summary.dueAmount));
      } else if (data.summary.mode === 'spoken' && data.summary.referenceTotalFee > 0 && data.payments.length === 0) {
        setAmount(String(data.summary.referenceTotalFee));
      } else {
        setAmount('');
      }
      setActiveReceipt((prev) => {
        if (prev) {
          const refreshed = data.payments.find((p) => p.receiptNo === prev.receiptNo);
          if (refreshed) return refreshed;
        }
        return data.payments[0] || null;
      });
    } catch (err) {
      setLoadError(err.message || 'Could not load fee details');
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadFees();
  }, [loadFees]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) {
      showToast('Enter a valid amount', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/api/students/${encodeURIComponent(id)}/fees`, {
        amount: num,
        date,
        mode,
        note,
      });
      showToast(`Fee recorded · Receipt ${res.receipt.receiptNo}`);
      setActiveReceipt(res.receipt);
      setNote('');
      await loadFees();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingPayment) return;
    setSavingEdit(true);
    try {
      const res = await api.put(
        `/api/fees/${encodeURIComponent(editingPayment.receiptNo)}`,
        {
          amount: Number(editingPayment.amount),
          date: editingPayment.date,
          mode: editingPayment.mode,
          note: editingPayment.note,
        }
      );
      showToast(`Updated receipt ${res.receipt.receiptNo}`);
      setActiveReceipt(res.receipt);
      setEditingPayment(null);
      await loadFees();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/api/fees/${encodeURIComponent(deleteTarget.receiptNo)}`);
      showToast(`Deleted receipt ${deleteTarget.receiptNo}`);
      if (activeReceipt?.receiptNo === deleteTarget.receiptNo) {
        setActiveReceipt(null);
      }
      await loadFees();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <AppShell title="Fee Collection" backTo={`/students/${id}`}>
        <ListSkeleton rows={4} />
      </AppShell>
    );
  }

  if (loadError || !feeData) {
    return (
      <AppShell title="Fee Collection" backTo={`/students/${id}`}>
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sm font-semibold text-rose-600">
            {loadError || 'Fee details could not be loaded'}
          </p>
          <button
            type="button"
            onClick={loadFees}
            className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const { student, summary, payments } = feeData;
  const isNormalDue = summary.mode === 'normal_due';

  return (
    <AppShell title="Fee Collection" backTo={`/students/${id}`}>
      <div className="space-y-4">
        {/* Student Fee Summary */}
        <div className="card space-y-3 p-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {student.fullName}
              </h2>
              <p className="text-xs text-slate-500">
                {student.studentId} · {student.batch} ·{' '}
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {isNormalDue ? 'Monthly Payment' : 'One-Time Payment'}
                </span>
              </p>
            </div>
            <FeeStatusBadge status={summary.status} />
          </div>

          {isNormalDue ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-xs text-slate-500">
                  Monthly ({summary.monthsElapsed}m)
                </div>
                <div className="text-base font-extrabold">
                  {formatCurrency(summary.monthlyFee)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                <div className="text-xs text-emerald-700 dark:text-emerald-300">Paid</div>
                <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(summary.paidAmount)}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 p-2.5 dark:bg-rose-950/50">
                <div className="text-xs text-rose-700 dark:text-rose-300">Due</div>
                <div className="text-base font-extrabold text-rose-700 dark:text-rose-300">
                  {formatCurrency(summary.dueAmount)}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-xs text-slate-500">One-Time Course Fee</div>
                <div className="text-base font-extrabold">
                  {formatCurrency(summary.referenceTotalFee)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/50">
                <div className="text-xs text-emerald-700 dark:text-emerald-300">
                  Total Collected
                </div>
                <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(summary.paidAmount)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Record Payment Form (or Collected state for One-Time batches) */}
        {!isNormalDue && payments.length > 0 ? (
          <div className="card flex items-start gap-3 border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-xs text-emerald-900 dark:text-emerald-200">
              <div className="text-sm font-extrabold">One-Time Payment Collected</div>
              <p className="mt-0.5 opacity-85">
                {student.batch} batch uses a one-time payment. Use Edit or Delete on the receipt below if you need to adjust the collected amount.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card space-y-4 p-4">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {isNormalDue ? 'Record Monthly Fee Payment' : 'Collect One-Time Fee'}
            </h3>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="field-label mb-0">Amount (₹) *</label>
                {isNormalDue && summary.dueAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(summary.dueAmount))}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
                  >
                    Fill Full Due ({formatCurrency(summary.dueAmount)})
                  </button>
                )}
                {!isNormalDue && summary.referenceTotalFee > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(summary.referenceTotalFee))}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400"
                  >
                    Fill One-Time Fee ({formatCurrency(summary.referenceTotalFee)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min="1"
                required
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Enter amount"
                className="input-field text-lg font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Payment Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Payment Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="input-field"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="field-label">Note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isNormalDue
                    ? 'e.g. Monthly tuition fee, GPay ref...'
                    : 'e.g. One-time course fee, GPay ref...'
                }
                className="input-field"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-touch w-full bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <IndianRupee className="h-5 w-5" />
              {submitting
                ? 'Submitting...'
                : isNormalDue
                  ? 'Submit Monthly Fee Collected'
                  : 'Submit One-Time Payment'}
            </button>
          </form>
        )}

        {/* Printable / Shareable Receipt */}
        {activeReceipt && (
          <div className="space-y-2.5">
            <div
              ref={receiptRef}
              className="rounded-2xl border-2 border-indigo-200 bg-white p-5 text-slate-900 shadow-sm"
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                    Kalai Tuition Center
                  </div>
                  <div className="text-lg font-black text-slate-900">FEE RECEIPT</div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-extrabold text-slate-900">
                    {activeReceipt.receiptNo}
                  </div>
                  <div className="text-slate-500">{formatDisplayDate(activeReceipt.date)}</div>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student Name</span>
                  <span className="font-bold">{student.fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Student ID / Batch</span>
                  <span className="font-bold">
                    {student.studentId} · {student.batch}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Mode</span>
                  <span className="font-bold">{activeReceipt.mode}</span>
                </div>
                {activeReceipt.note && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Note</span>
                    <span className="font-medium">{activeReceipt.note}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3">
                <span className="flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" /> Amount Collected
                </span>
                <span className="text-xl font-black text-emerald-700">
                  {formatCurrency(activeReceipt.amount)}
                </span>
              </div>

              <div className="mt-3 flex justify-between text-xs font-semibold text-slate-500">
                <span>
                  {isNormalDue
                    ? `Remaining Due: ${formatCurrency(summary.dueAmount)}`
                    : `Status: ${summary.status}`}
                </span>
                <span>Received by: {activeReceipt.enteredBy}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (receiptRef.current) {
                      await shareOrDownloadImage(
                        receiptRef.current,
                        `${activeReceipt.receiptNo}.png`,
                        `Fee Receipt ${activeReceipt.receiptNo} for ${student.fullName}`
                      );
                    }
                  } catch (err) {
                    showToast(err.message || 'Could not export receipt image', 'error');
                  }
                }}
                className="btn-touch bg-indigo-600 px-2 text-xs text-white hover:bg-indigo-700"
              >
                <Share2 className="h-4 w-4" /> Image
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (receiptRef.current) {
                      await downloadElementAsPdf(
                        receiptRef.current,
                        `${activeReceipt.receiptNo}.pdf`
                      );
                    }
                  } catch (err) {
                    showToast(err.message || 'Could not export receipt PDF', 'error');
                  }
                }}
                className="btn-touch border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-4 w-4" /> PDF
              </button>
              {student.phone && (
                <a
                  href={whatsappUrl(
                    student.phone,
                    `Vanakkam! Fee Receipt ${activeReceipt.receiptNo} from Kalai Tuition Center:\nStudent: ${student.fullName} (${student.studentId})\nCollected: ${formatCurrency(activeReceipt.amount)} (${activeReceipt.mode}) on ${formatDisplayDate(activeReceipt.date)}${isNormalDue ? `\nRemaining Due: ${formatCurrency(summary.dueAmount)}` : ''}.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-touch bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {/* Payment History (with Edit & Delete) */}
        <div className="card space-y-2.5 p-4">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Payment History ({payments.length})
          </h3>
          {payments.length === 0 ? (
            <p className="text-sm text-slate-500">No fee payments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {payments.map((p) => (
                <div
                  key={p.receiptNo}
                  className={`rounded-xl border p-3 text-sm transition ${
                    activeReceipt?.receiptNo === p.receiptNo
                      ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(p)}
                      className="flex-1 text-left"
                    >
                      <div className="font-bold">
                        {p.receiptNo} · {p.mode}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDisplayDate(p.date)}
                        {p.note ? ` · ${p.note}` : ''}
                      </div>
                    </button>
                    <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(p.amount)}
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPayment({
                          receiptNo: p.receiptNo,
                          amount: String(p.amount),
                          date: p.date,
                          mode: p.mode,
                          note: p.note || '',
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Fee Payment Modal */}
      {editingPayment && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditingPayment(null)}
        >
          <div
            className="card w-full max-w-md p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Receipt {editingPayment.receiptNo}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPayment(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="field-label">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editingPayment.amount}
                  onChange={(e) =>
                    setEditingPayment((p) => ({ ...p, amount: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Date</label>
                  <input
                    type="date"
                    required
                    value={editingPayment.date}
                    onChange={(e) =>
                      setEditingPayment((p) => ({ ...p, date: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Mode</label>
                  <select
                    value={editingPayment.mode}
                    onChange={(e) =>
                      setEditingPayment((p) => ({ ...p, mode: e.target.value }))
                    }
                    className="input-field"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label">Note</label>
                <input
                  type="text"
                  value={editingPayment.note}
                  onChange={(e) =>
                    setEditingPayment((p) => ({ ...p, note: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <button
                type="submit"
                disabled={savingEdit}
                className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Fee Receipt?"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.receiptNo} (${formatCurrency(deleteTarget.amount)})?`
            : ''
        }
        confirmLabel="Delete Receipt"
        onConfirm={handleDeletePayment}
        onClose={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
