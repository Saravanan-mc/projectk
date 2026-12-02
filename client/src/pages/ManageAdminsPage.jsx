import { useCallback, useEffect, useState } from 'react';
import { UserPlus, KeyRound, Power, Trash2, Activity, Edit3, X, Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';

export function ManageAdminsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [admins, setAdmins] = useState([]);
  const [activityLog, setActivityLog] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    username: '',
    password: '',
    role: 'normal_admin',
  });
  const [creating, setCreating] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/admins');
      setAdmins(res.admins || []);
      setActivityLog(res.activityLog || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/api/admins', form);
      showToast('Admin account created');
      setForm({ name: '', phone: '', username: '', password: '', role: 'normal_admin' });
      await loadAdmins();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.patch(`/api/admins/${editTarget.id}`, {
        name: editTarget.name,
        phone: editTarget.phone,
        username: editTarget.username,
        role: editTarget.role,
      });
      showToast('Admin account updated');
      setEditTarget(null);
      await loadAdmins();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleActive = async (admin) => {
    try {
      await api.patch(`/api/admins/${admin.id}`, { active: !admin.active });
      showToast(`${admin.name} ${admin.active ? 'disabled' : 'enabled'}`);
      await loadAdmins();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResetPassword = async ({ reason: newPassword }) => {
    if (!resetTarget) return;
    try {
      await api.patch(`/api/admins/${resetTarget.id}`, { newPassword });
      showToast(`Password reset for ${resetTarget.username}`);
    } catch (err) {
      showToast(err.message, 'error');
      throw err;
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/api/admins/${deleteTarget.id}`);
      showToast(`Removed ${deleteTarget.name}`);
      await loadAdmins();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <AppShell title="Manage Admins" backTo="/">
      <div className="space-y-4">
        {/* Add Admin */}
        <form onSubmit={handleCreate} className="card space-y-3.5 p-4">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Add Admin Account
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Meenakshi S"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Phone (10 digits)</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="9840000000"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Username *</label>
              <input
                type="text"
                required
                autoCapitalize="none"
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                placeholder="e.g. staff2"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Password *</label>
              <div className="relative">
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Min 4 characters"
                  className="input-field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((s) => !s)}
                  className="absolute right-1.5 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                  aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                >
                  {showCreatePassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="field-label">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                className="input-field"
              >
                <option value="normal_admin">Normal Admin (Attendance &amp; Register Only)</option>
                <option value="super_admin">Super Admin (Full Access)</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <UserPlus className="h-5 w-5" />
            {creating ? 'Creating...' : 'Create Admin Account'}
          </button>
        </form>

        {/* Admin List */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Admin Accounts ({admins.length})
          </h3>
          {loading ? (
            <ListSkeleton rows={3} />
          ) : (
            admins.map((a) => (
              <div key={a.id} className="card space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {a.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          a.role === 'super_admin'
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                        }`}
                      >
                        {a.role === 'super_admin' ? 'Super Admin' : 'Normal Admin'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      @{a.username}
                      {a.phone ? ` · ${a.phone}` : ''} ·{' '}
                      <span className={a.active ? 'text-emerald-600' : 'text-rose-600'}>
                        {a.active ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditTarget({
                        id: a.id,
                        name: a.name,
                        phone: a.phone || '',
                        username: a.username,
                        role: a.role,
                        isSelf: a.id === user?.id,
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => setResetTarget(a)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Reset Password
                  </button>

                  {a.id !== user?.id && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleActive(a)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {a.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Activity Log */}
        <div className="card space-y-2.5 p-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Staff &amp; Attendance Activity Log
            </h3>
          </div>
          {activityLog.length === 0 ? (
            <p className="text-xs text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {activityLog.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                >
                  <div className="font-bold">
                    @{log.user} · {log.action} · {log.target}
                  </div>
                  <div className="text-slate-500">
                    {log.details} · {new Date(log.timestamp).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Admin Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setEditTarget(null)}
        >
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Edit Admin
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
                <label className="field-label">Name *</label>
                <input
                  type="text"
                  required
                  value={editTarget.name}
                  onChange={(e) => setEditTarget((p) => ({ ...p, name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Username *</label>
                <input
                  type="text"
                  required
                  value={editTarget.username}
                  onChange={(e) =>
                    setEditTarget((p) => ({ ...p, username: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Phone</label>
                <input
                  type="tel"
                  value={editTarget.phone}
                  onChange={(e) => setEditTarget((p) => ({ ...p, phone: e.target.value }))}
                  className="input-field"
                />
              </div>
              {!editTarget.isSelf && (
                <div>
                  <label className="field-label">Role</label>
                  <select
                    value={editTarget.role}
                    onChange={(e) => setEditTarget((p) => ({ ...p, role: e.target.value }))}
                    className="input-field"
                  >
                    <option value="normal_admin">Normal Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              )}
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
        open={Boolean(resetTarget)}
        title="Reset Password"
        message={
          resetTarget ? `Enter a new password for ${resetTarget.name} (@${resetTarget.username}).` : ''
        }
        confirmLabel="Update Password"
        confirmTone="primary"
        requireReason
        trimReason={false}
        reasonLabel="New Password (min 4 chars)"
        reasonPlaceholder="Enter new password..."
        onConfirm={handleResetPassword}
        onClose={() => setResetTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Admin Account?"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (@${deleteTarget.username})?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
