// Business rules with no web or database code, so they are easy to read and test.

export const DAY = 24 * 60 * 60 * 1000;
export const RENEWAL_WINDOW_DAYS = 60;

export const today = () => new Date().toISOString().slice(0, 10);

export function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

export function addMonths(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDayOfTarget = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDayOfTarget)))
    .toISOString()
    .slice(0, 10);
}

export function daysUntil(date) {
  return Math.round((Date.parse(date) - Date.parse(today())) / DAY);
}

// True only for real calendar dates, so 2001-02-31 is refused.
function isRealDate(text) {
  const time = Date.parse(text);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

export function ageOn(birthDate, date) {
  const years = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return date.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

// The status people see. "Expired" is worked out from the date, never stored.
export function displayStatus(pass) {
  return pass.status === 'active' && daysUntil(pass.expires_on) < 0 ? 'expired' : pass.status;
}

// Returns why a pass cannot be renewed, or null when it can.
export function renewalBlocker(pass) {
  if (pass.status === 'cancelled') return 'This pass has been cancelled.';
  if (pass.status === 'on_hold') return 'Release the hold before renewing this pass.';
  if (daysUntil(pass.expires_on) > RENEWAL_WINDOW_DAYS) {
    return `Renewal opens ${RENEWAL_WINDOW_DAYS} days before the expiry date.`;
  }
  return null;
}

export function feeLines({ service, zone, months, urgent, viaAgent, expiresOn }) {
  if (service === 'cancel') return [];
  const lines = [{ label: `Pass fee (${months} months)`, amount: months === 24 ? 220 : 120 }];
  if (zone === 'restricted') lines.push({ label: 'Restricted zone clearance', amount: 80 });
  if (urgent) lines.push({ label: 'Urgent processing', amount: 50 });
  if (viaAgent) lines.push({ label: 'Agent service charge', amount: 25 });
  if (service === 'renew') {
    const daysLate = Math.max(0, -daysUntil(expiresOn));
    if (daysLate > 0) {
      lines.push({ label: `Late renewal (${daysLate} days)`, amount: Math.min(daysLate * 10, 200) });
    }
  }
  return lines;
}

export const totalOf = (lines) => lines.reduce((sum, line) => sum + line.amount, 0);

const DOCUMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
export const MAX_DOCUMENT_BYTES = 1024 * 1024;

// Returns an object of field name to message. An empty object means valid.
export function validateApplication(input) {
  const errors = {};
  if (input.service === 'cancel') {
    if (!input.reason?.trim()) errors.reason = 'Choose a reason.';
    return errors;
  }
  if (![12, 24].includes(input.months)) errors.months = 'Choose 12 or 24 months.';
  if (input.service === 'renew') return errors;

  if (!/^[\p{L}][\p{L} .'-]{1,59}$/u.test(input.holderName?.trim() ?? '')) {
    errors.holderName = 'Enter the full name using letters only.';
  }
  if (!/^[A-Z]{2}\d{6}$/.test(input.documentNo ?? '')) {
    errors.documentNo = 'Enter 2 capital letters followed by 6 digits.';
  }
  if (!isRealDate(input.birthDate ?? '')) {
    errors.birthDate = 'Enter a date of birth.';
  } else if (ageOn(input.birthDate, today()) < 18) {
    errors.birthDate = 'The pass holder must be at least 18.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email ?? '')) errors.email = 'Enter a valid email address.';
  if (!['general', 'restricted'].includes(input.zone)) errors.zone = 'Choose a zone.';

  const required = input.zone === 'restricted' ? ['photo', 'medical'] : ['photo'];
  for (const kind of required) {
    const message = documentProblem(input.documents?.[kind]);
    if (message) errors[kind] = message;
  }
  return errors;
}

function documentProblem(document) {
  if (!document?.name) return 'Attach this document.';
  if (!DOCUMENT_TYPES.includes(document.type)) return 'Use a PDF, PNG or JPEG file.';
  if (!(document.size <= MAX_DOCUMENT_BYTES)) return 'The file must be 1 MB or smaller.';
  return null;
}
