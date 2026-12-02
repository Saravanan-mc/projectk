import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IndianRupee, MessageCircle } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { FeeStatusBadge } from '../components/StatusBadge';
import { formatCurrency, formatDisplayDate, whatsappUrl } from '../utils/format';

export function FeesPendingPage() {
  const navigate = useNavigate();
  const [data, setData] = useState({ due: [], totalDue: 0, count: 0, countingMode: 'calendar' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/fees/due');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load fee due list');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDue();
  }, [loadDue]);

  const list = data.due || data.pending || [];

  return (
    <AppShell title="Fees Due (Normal Tuition)" backTo="/">
      <div className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-r from-rose-600 to-rose-500 p-4 text-white shadow-md">
          <div className="text-xs font-bold uppercase tracking-wider opacity-90">
            Normal Tuition Fees Due ({data.count} Student{data.count === 1 ? '' : 's'})
          </div>
          <div className="mt-1 text-3xl font-black">{formatCurrency(data.totalDue)}</div>
          <div className="mt-1 text-xs opacity-90">
            Counted per {data.countingMode === 'every30days' ? '30 days from joining' : 'calendar month since joining'} · Spoken batches do not track dues.
          </div>
        </div>

        {loading ? (
          <ListSkeleton rows={5} />
        ) : error ? (
          <div className="card space-y-3 p-6 text-center">
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <button
              type="button"
              onClick={loadDue}
              className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        ) : list.length === 0 ? (
          <div className="card p-6 text-center text-sm font-semibold text-emerald-600">
            All Normal Tuition monthly fees are up to date!
          </div>
        ) : (
          <div className="space-y-2.5">
            {list.map((item) => (
              <div key={item.studentId} className="card space-y-3 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/students/${item.studentId}`)}
                    className="text-left"
                  >
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {item.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.studentId} · {item.standard || 'Normal Tuition'} · Joined{' '}
                      {formatDisplayDate(item.joiningDate)}
                    </div>
                  </button>
                  <div className="text-right">
                    <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                      {formatCurrency(item.dueAmount)}
                    </div>
                    <FeeStatusBadge status={item.status} />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {formatCurrency(item.monthlyFee)}/mo × {item.monthsElapsed}m ={' '}
                    {formatCurrency(item.expectedTotal)} · Paid:{' '}
                    {formatCurrency(item.paidAmount)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/students/${item.studentId}/fees`)}
                    className="btn-touch min-h-[44px] bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                  >
                    <IndianRupee className="h-4 w-4" />
                    Collect Fee
                  </button>
                  {item.phone && (
                    <a
                      href={whatsappUrl(
                        item.phone,
                        `Vanakkam! Monthly tuition fee reminder from Kalai Tuition Center for ${item.fullName} (Normal Tuition). Due amount: ${formatCurrency(item.dueAmount)}. Thank you.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-touch min-h-[44px] bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Remind Parent
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
