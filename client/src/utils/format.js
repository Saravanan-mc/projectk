export function todayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthStr(date = new Date()) {
  return todayStr(date).slice(0, 7);
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatHeaderDate() {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}

export function calculateAge(dobStr) {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return '';
  const [y, m, d] = dobStr.split('-').map(Number);
  const dob = new Date(y, m - 1, d);
  if (Number.isNaN(dob.getTime())) return '';
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const diff = now.getMonth() - dob.getMonth();
  if (diff < 0 || (diff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 && age < 120 ? age : '';
}

export function getInitials(name) {
  if (!name) return '?';
  const words = String(name).trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits.slice(-10);
}

export function whatsappUrl(phone, message = '') {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '#';
  const encoded = encodeURIComponent(message);
  return `https://wa.me/91${digits}${encoded ? `?text=${encoded}` : ''}`;
}

export function telUrl(phone) {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '#';
  return `tel:+91${digits}`;
}

export const ALL_BATCHES = ['Reading', 'Spoken', 'Advance', 'Normal Tuition'];
export const SPOKEN_BATCHES = ['Reading', 'Spoken', 'Advance'];
export const STANDARDS = [
  'Pre-KG', 'LKG', 'UKG',
  '1st Std', '2nd Std', '3rd Std', '4th Std', '5th Std', '6th Std',
  '7th Std', '8th Std', '9th Std', '10th Std', '11th Std', '12th Std',
];

export function normalizeStandard(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const compact = cleaned.toLowerCase().replace(/[\s.-]+/g, '');
  if (compact === 'prekg') return 'Pre-KG';
  if (compact === 'lkg') return 'LKG';
  if (compact === 'ukg') return 'UKG';
  const match = /^(?:std|standard|class)?(\d{1,2})(?:st|nd|rd|th)?(?:std|standard)?$/i.exec(
    compact
  );
  if (match) {
    const num = Number(match[1]);
    if (num >= 1 && num <= 12) {
      const suffix = num === 1 ? 'st' : num === 2 ? 'nd' : num === 3 ? 'rd' : 'th';
      return `${num}${suffix} Std`;
    }
  }
  return cleaned;
}

export function sortStandards(list = []) {
  return [...list].sort((a, b) => {
    const idxA = STANDARDS.indexOf(a);
    const idxB = STANDARDS.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    if (a === 'Unassigned') return 1;
    if (b === 'Unassigned') return -1;
    return String(a).localeCompare(String(b));
  });
}
