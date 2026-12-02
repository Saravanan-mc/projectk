import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ArrowRight, ArrowLeft, UserPlus, Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { AppShell } from '../components/AppShell';
import { PhotoPicker } from '../components/PhotoPicker';
import {
  ALL_BATCHES,
  SPOKEN_BATCHES,
  STANDARDS,
  calculateAge,
  normalizeStandard,
  todayStr,
} from '../utils/format';

const initialForm = (preselectedBatch) => {
  const validBatch = ALL_BATCHES.includes(preselectedBatch) ? preselectedBatch : 'Reading';
  const isNormal = validBatch === 'Normal Tuition';
  return {
    programType: isNormal ? 'Normal Tuition' : 'Spoken English',
    batch: validBatch,
    studentId: '',
    fullName: '',
    gender: 'Male',
    dob: '',
    educationType: 'School',
    standard: '8th Std',
    degreeName: '',
    joiningDate: todayStr(),
    fatherName: '',
    fatherOccupation: '',
    motherName: '',
    motherOccupation: '',
    phone: '',
    address: '',
    totalFee: '3000',
    monthlyFee: '1200',
    notes: '',
    password: '',
  };
};

export function AddStudentPage() {
  const { isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedBatch = searchParams.get('batch');

  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => initialForm(preselectedBatch));
  const [showPassword, setShowPassword] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  const isSpoken = form.programType === 'Spoken English';
  const totalSteps = isSpoken ? 3 : 2;
  const age = calculateAge(form.dob);

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleProgramSwitch = (programType) => {
    setForm((prev) => ({
      ...prev,
      programType,
      batch: programType === 'Spoken English' ? 'Reading' : 'Normal Tuition',
    }));
  };

  const handleFileSelect = (file) => {
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleClearPhoto = () => {
    setPhotoFile(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview('');
  };

  const handleNext = () => {
    if (step === 1 && !form.fullName.trim()) {
      showToast('Please enter student full name', 'error');
      return;
    }
    if (step === 1 && form.password.length < 4) {
      showToast('Set a student login password (min 4 characters)', 'error');
      return;
    }
    setStep((s) => Math.min(totalSteps, s + 1));
  };

  const isValidPhoneInput = (raw) => {
    const digits = String(raw || '').replace(/\D/g, '');
    const normalized =
      digits.length === 12 && digits.startsWith('91')
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith('0')
          ? digits.slice(1)
          : digits;
    return /^\d{10}$/.test(normalized);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < totalSteps) {
      handleNext();
      return;
    }
    if (!form.fullName.trim()) {
      showToast('Student full name is required', 'error');
      return;
    }
    if (form.password.length < 4) {
      showToast('Student login password (min 4 characters) is required', 'error');
      return;
    }
    if (!isSpoken && !normalizeStandard(form.standard)) {
      showToast('Please enter student Standard (e.g. 8th Std, LKG)', 'error');
      return;
    }
    if (isSpoken && !isValidPhoneInput(form.phone)) {
      showToast('Please enter a valid 10-digit phone number', 'error');
      return;
    }
    if (!isSpoken && form.phone.trim() && !isValidPhoneInput(form.phone)) {
      showToast('Phone number must be 10 digits', 'error');
      return;
    }

    const cleanedStandard = normalizeStandard(form.standard);

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('batch', isSpoken ? form.batch : 'Normal Tuition');
      fd.append('fullName', form.fullName.trim());
      fd.append('gender', form.gender);
      fd.append('joiningDate', form.joiningDate);
      fd.append('standard', cleanedStandard);
      fd.append('phone', form.phone.trim());
      fd.append('address', form.address.trim());
      fd.append('password', form.password);
      if (!isSpoken) {
        fd.append('monthlyFee', form.monthlyFee || '0');
      }

      if (isSuperAdmin && form.studentId.trim()) {
        fd.append('studentId', form.studentId.trim().toUpperCase());
      }

      if (isSpoken) {
        fd.append('dob', form.dob);
        fd.append('educationType', form.educationType);
        fd.append('degreeName', form.degreeName.trim());
        fd.append('fatherName', form.fatherName.trim());
        fd.append('fatherOccupation', form.fatherOccupation.trim());
        fd.append('motherName', form.motherName.trim());
        fd.append('motherOccupation', form.motherOccupation.trim());
        fd.append('totalFee', form.totalFee || '0');
        fd.append('notes', form.notes.trim());
        if (photoFile) {
          fd.append('photo', photoFile);
        }
      }

      const res = await api.post('/api/students', fd);
      setCreatedResult(res);
      showToast('Student added successfully');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    handleClearPhoto();
    setForm(initialForm(preselectedBatch));
    setCreatedResult(null);
    setStep(1);
  };

  if (createdResult) {
    return (
      <AppShell title="Add Student" backTo="/">
        <div className="card p-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Student added ✅
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Generated Student ID
          </p>
          <div className="mx-auto mt-2 inline-block rounded-xl bg-indigo-50 px-4 py-2 text-lg font-black tracking-wide text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {createdResult.studentId}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Student can sign in using ID <strong>{createdResult.studentId}</strong> and the password set during registration.
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={resetForm}
              className="btn-touch w-full bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <UserPlus className="h-5 w-5" />
              Add Another Student
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => navigate(`/students/${createdResult.studentId}`)}
                className="btn-touch w-full border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                Open Student Profile
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/')}
              className="btn-touch w-full border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Back to Home
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Add Student" backTo="/">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step Progress Indicator */}
        <div className="card p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>
              Step {step} of {totalSteps}
            </span>
            <span>{form.programType}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${(step / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <div className="card space-y-4 p-4">
            <div>
              <label className="field-label">1. Program Type *</label>
              <div className="grid grid-cols-2 gap-2.5">
                {['Spoken English', 'Normal Tuition'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleProgramSwitch(type)}
                    className={`min-h-[52px] rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                      form.programType === type
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {isSpoken && (
              <div>
                <label className="field-label">Batch *</label>
                <div className="grid grid-cols-3 gap-2">
                  {SPOKEN_BATCHES.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => update('batch', b)}
                      className={`min-h-[48px] rounded-xl border text-sm font-bold transition ${
                        form.batch === b
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="field-label">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => update('fullName', e.target.value)}
                placeholder="Student full name"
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

            <div>
              <label className="field-label">Student Login Password (Min 4 chars) *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  placeholder="Set password for student login"
                  className="input-field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-1.5 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {isSuperAdmin && (
              <div>
                <label className="field-label">
                  Custom Student ID (Optional · Auto-generated if blank)
                </label>
                <input
                  type="text"
                  value={form.studentId}
                  onChange={(e) => update('studentId', e.target.value)}
                  placeholder={isSpoken ? 'e.g. KAL-S-0099' : 'e.g. KAL-N-0099'}
                  className="input-field uppercase"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && isSpoken && (
          <div className="card space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Date of Birth</label>
                <input
                  type="date"
                  value={form.dob}
                  max={todayStr()}
                  onChange={(e) => update('dob', e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Age (Auto)</label>
                <input
                  type="text"
                  readOnly
                  value={age !== '' ? `${age} years` : '—'}
                  className="input-field bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="field-label">Education Type</label>
              <div className="grid grid-cols-2 gap-2.5">
                {['School', 'College'].map((ed) => (
                  <button
                    key={ed}
                    type="button"
                    onClick={() => update('educationType', ed)}
                    className={`min-h-[48px] rounded-xl border text-sm font-bold ${
                      form.educationType === ed
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {ed}
                  </button>
                ))}
              </div>
            </div>

            {form.educationType === 'School' ? (
              <div>
                <label className="field-label">Standard</label>
                <input
                  type="text"
                  list="kalai-add-std-list"
                  value={form.standard}
                  onChange={(e) => update('standard', e.target.value)}
                  onBlur={(e) => update('standard', normalizeStandard(e.target.value))}
                  placeholder="e.g. 8th Std, LKG, UKG"
                  className="input-field"
                />
                <datalist id="kalai-add-std-list">
                  {STANDARDS.map((std) => (
                    <option key={std} value={std} />
                  ))}
                </datalist>
              </div>
            ) : (
              <div>
                <label className="field-label">Degree / Course Name</label>
                <input
                  type="text"
                  value={form.degreeName}
                  onChange={(e) => update('degreeName', e.target.value)}
                  placeholder="e.g. B.Sc Computer Science, B.Com"
                  className="input-field"
                />
              </div>
            )}

            <PhotoPicker
              previewUrl={photoPreview}
              onFileSelect={handleFileSelect}
              onClear={handleClearPhoto}
            />
          </div>
        )}

        {/* STEP 2 FOR NORMAL TUITION (Final Step) */}
        {step === 2 && !isSpoken && (
          <div className="card space-y-4 p-4">
            <div>
              <label className="field-label">Standard *</label>
              <input
                type="text"
                required
                list="kalai-add-std-list"
                value={form.standard}
                onChange={(e) => update('standard', e.target.value)}
                onBlur={(e) => update('standard', normalizeStandard(e.target.value))}
                placeholder="Type or pick Std (e.g. 8th Std, LKG, 10)"
                className="input-field"
              />
              <datalist id="kalai-add-std-list">
                {STANDARDS.map((std) => (
                  <option key={std} value={std} />
                ))}
              </datalist>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['LKG', 'UKG', '5th Std', '6th Std', '7th Std', '8th Std', '9th Std', '10th Std', '11th Std', '12th Std'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => update('standard', preset)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        normalizeStandard(form.standard) === preset
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
            </div>
            <div>
              <label className="field-label">Monthly Fee (₹ · Monthly Payment) *</label>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={form.monthlyFee}
                onChange={(e) => update('monthlyFee', e.target.value)}
                placeholder="e.g. 1200"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Parent Phone (10 digits)</label>
              <input
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
                placeholder="e.g. 9841001001"
                className="input-field"
              />
            </div>
            <div>
              <label className="field-label">Address</label>
              <textarea
                rows={3}
                value={form.address}
                onChange={(e) => update('address', e.target.value)}
                placeholder="Door no, street, area"
                className="input-field min-h-[84px]"
              />
            </div>
          </div>
        )}

        {/* STEP 3 FOR SPOKEN ENGLISH */}
        {step === 3 && isSpoken && (
          <div className="card space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Father&apos;s Name</label>
                <input
                  type="text"
                  value={form.fatherName}
                  onChange={(e) => update('fatherName', e.target.value)}
                  placeholder="Father name"
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Father&apos;s Occupation</label>
                <input
                  type="text"
                  value={form.fatherOccupation}
                  onChange={(e) => update('fatherOccupation', e.target.value)}
                  placeholder="Occupation"
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Mother&apos;s Name</label>
                <input
                  type="text"
                  value={form.motherName}
                  onChange={(e) => update('motherName', e.target.value)}
                  placeholder="Mother name"
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">Mother&apos;s Occupation</label>
                <input
                  type="text"
                  value={form.motherOccupation}
                  onChange={(e) => update('motherOccupation', e.target.value)}
                  placeholder="Occupation"
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Phone (10 digits · WhatsApp) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  placeholder="e.g. 9841001001"
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label">One-Time Course Fee (₹)</label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={form.totalFee}
                  onChange={(e) => update('totalFee', e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="field-label">Address</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => update('address', e.target.value)}
                placeholder="Residential address"
                className="input-field min-h-[72px]"
              />
            </div>

            <div>
              <label className="field-label">Notes (Optional)</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => update('notes', e.target.value)}
                placeholder="Any remark or special focus"
                className="input-field min-h-[72px]"
              />
            </div>
          </div>
        )}

        {/* Wizard Navigation Buttons */}
        <div className="flex gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="btn-touch flex-1 border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ArrowLeft className="h-5 w-5" />
              Back
            </button>
          )}
          {step < totalSteps ? (
            <button
              type="button"
              onClick={handleNext}
              className="btn-touch flex-1 bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Next
              <ArrowRight className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="btn-touch flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {submitting ? 'Saving...' : 'Submit Student'}
            </button>
          )}
        </div>
      </form>
    </AppShell>
  );
}
