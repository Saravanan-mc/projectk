import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmTone = 'danger',
  requireReason = false,
  trimReason = true,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter reason...',
  extraCheckboxLabel = '',
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('');
      setChecked(false);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const isReasonValid = trimReason ? Boolean(reason.trim()) : reason.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (requireReason && !isReasonValid) return;
    setSubmitting(true);
    try {
      await onConfirm({ reason: trimReason ? reason.trim() : reason, checked });
      onClose();
    } catch {
      // Caller displays toast; keep modal open so user can correct input
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center">
      <div className="card w-full max-w-md p-5 shadow-xl">
        <div className="mb-3 flex items-start justify-between gap-2">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {message && (
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{message}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {requireReason && (
            <div>
              <label className="field-label">{reasonLabel} *</label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="input-field min-h-[76px]"
              />
            </div>
          )}

          {extraCheckboxLabel && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{extraCheckboxLabel}</span>
            </label>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-touch flex-1 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (requireReason && !isReasonValid)}
              className={`btn-touch flex-1 text-white ${
                confirmTone === 'primary'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {submitting ? 'Please wait...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
