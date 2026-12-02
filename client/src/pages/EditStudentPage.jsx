import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { ListSkeleton } from '../components/Skeletons';
import { PhotoPicker } from '../components/PhotoPicker';
import {
  ALL_BATCHES,
  STANDARDS,
  calculateAge,
  normalizeStandard,
  todayStr,
} from '../utils/format';

export function EditStudentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [form, setForm] = useState(null);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadStudent = () => {
    setLoading(true);
    setLoadError('');
    api
      .get(`/api/students/${encodeURIComponent(id)}`)
      .then((res) => {
        const s = res.student;
        setForm({
          studentId: s.studentId,
          fullName: s.fullName || '',
          batch: s.batch || 'Reading',
          gender: s.gender || 'Male',
          dob: s.dob || '',
          educationType: s.educationType || 'School',
          standard: s.standard || '8th Std',
          degreeName: s.degreeName || '',
          joiningDate: s.joiningDate || todayStr(),
          fatherName: s.fatherName || '',
          fatherOccupation: s.fatherOccupation || '',
          motherName: s.motherName || '',
          motherOccupation: s.motherOccupation || '',
          phone: s.phone || '',
          address: s.address || '',
          totalFee: String(s.totalFee ?? 0),
          monthlyFee: String(s.monthlyFee ?? 1200),
          notes: s.notes || '',
          photoUrl: s.photoUrl || '',
          newPassword: '',
        });
        setPhotoPreview(s.photoUrl || '');
      })
      .catch((err) => {
        setLoadError(err.message || 'Failed to load student');
        showToast(err.message, 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStudent();
  }, [id]);

  if (loading) {
    return (
      <AppShell title="Edit Student" backTo={`/students/${id}`}>
        <ListSkeleton rows={5} />
      </AppShell>
    );
  }

  if (loadError || !form) {
    return (
      <AppShell title="Edit Student" backTo={`/students/${id}`}>
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sm font-semibold text-rose-600">
            {loadError || 'Student not found'}
          </p>
          <button
            type="button"
            onClick={loadStudent}
            className="btn-touch mx-auto bg-indigo-600 px-5 text-sm text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const isSpoken = form.batch !== 'Normal Tuition';
  const age = calculateAge(form.dob);

  const update = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedStd = normalizeStandard(form.standard);
    if (!isSpoken && !cleanedStd) {
      showToast('Standard is required for Normal Tuition', 'error');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries({ ...form, standard: cleanedStd }).forEach(([k, v]) => {
        fd.append(k, v ?? '');
      });
      if (photoFile) {
        fd.append('photo', photoFile);
      }
      const res = await api.put(`/api/students/${encodeURIComponent(id)}`, fd);
      showToast('Student updated');
      navigate(`/students/${res.student.studentId}`, { replace: true });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Edit Student" backTo={`/students/${id}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="card space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Student ID *</label>
              <input
                type="text"
                required
                value={form.studentId}
                onChange={(e) => update('studentId', e.target.value.toUpperCase())}
                className="input-field uppercase"
              />
            </div>
            <div>
              <label className="field-label">Batch *</label>
              <select
                value={form.batch}
                onChange={(e) => update('batch', e.target.value)}
                className="input-field"
              >
                {ALL_BATCHES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Full Name *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => update('gender', e.target.value)}
                className="input-field"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="field-label">Joining Date</label>
              <input
                type="date"
                value={form.joiningDate}
                onChange={(e) => update('joiningDate', e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          {isSpoken ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => update('dob', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Age</label>
                  <input
                    type="text"
                    readOnly
                    value={age !== '' ? `${age} years` : '—'}
                    className="input-field bg-slate-100 dark:bg-slate-800/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Education Type</label>
                  <select
                    value={form.educationType}
                    onChange={(e) => update('educationType', e.target.value)}
                    className="input-field"
                  >
                    <option value="School">School</option>
                    <option value="College">College</option>
                  </select>
                </div>
                {form.educationType === 'School' ? (
                  <div>
                    <label className="field-label">Standard</label>
                    <input
                      type="text"
                      list="kalai-edit-std-list"
                      value={form.standard}
                      onChange={(e) => update('standard', e.target.value)}
                      onBlur={(e) => update('standard', normalizeStandard(e.target.value))}
                      placeholder="e.g. 8th Std, LKG, UKG"
                      className="input-field"
                    />
                    <datalist id="kalai-edit-std-list">
                      {STANDARDS.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </div>
                ) : (
                  <div>
                    <label className="field-label">Degree Name</label>
                    <input
                      type="text"
                      value={form.degreeName}
                      onChange={(e) => update('degreeName', e.target.value)}
                      className="input-field"
                    />
                  </div>
                )}
              </div>

              <PhotoPicker
                previewUrl={photoPreview}
                onFileSelect={(file) => {
                  setPhotoFile(file);
                  setPhotoPreview(URL.createObjectURL(file));
                }}
                onClear={() => {
                  setPhotoFile(null);
                  setPhotoPreview('');
                  update('photoUrl', '');
                }}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Father Name</label>
                  <input
                    type="text"
                    value={form.fatherName}
                    onChange={(e) => update('fatherName', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Father Occupation</label>
                  <input
                    type="text"
                    value={form.fatherOccupation}
                    onChange={(e) => update('fatherOccupation', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Mother Name</label>
                  <input
                    type="text"
                    value={form.motherName}
                    onChange={(e) => update('motherName', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Mother Occupation</label>
                  <input
                    type="text"
                    value={form.motherOccupation}
                    onChange={(e) => update('motherOccupation', e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="field-label">One-Time Course Fee (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.totalFee}
                  onChange={(e) => update('totalFee', e.target.value)}
                  className="input-field"
                />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Standard *</label>
                <input
                  type="text"
                  required
                  list="kalai-edit-std-list"
                  value={form.standard}
                  onChange={(e) => update('standard', e.target.value)}
                  onBlur={(e) => update('standard', normalizeStandard(e.target.value))}
                  placeholder="e.g. 8th Std, LKG, UKG"
                  className="input-field"
                />
                <datalist id="kalai-edit-std-list">
                  {STANDARDS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="field-label">Monthly Fee (₹ · Monthly Payment)</label>
                <input
                  type="number"
                  min="0"
                  value={form.monthlyFee}
                  onChange={(e) => update('monthlyFee', e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
          )}

          <div>
            <label className="field-label">Phone (10 digits)</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="field-label">Address</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => update('address', e.target.value)}
              className="input-field min-h-[72px]"
            />
          </div>

          {isSpoken && (
            <div>
              <label className="field-label">Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => update('notes', e.target.value)}
                className="input-field min-h-[72px]"
              />
            </div>
          )}

          <div>
            <label className="field-label">
              Reset Student Login Password (Optional · leave blank to keep current)
            </label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                minLength={form.newPassword ? 4 : undefined}
                value={form.newPassword}
                onChange={(e) => update('newPassword', e.target.value)}
                placeholder="Min 4 characters to set new password"
                className="input-field pr-12"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((s) => !s)}
                className="absolute right-1.5 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
              >
                {showNewPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
        >
          <Save className="h-5 w-5" />
          {saving ? 'Saving Changes...' : 'Save Changes'}
        </button>
      </form>
    </AppShell>
  );
}
