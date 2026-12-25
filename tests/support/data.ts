// Test data builders. Each has sensible defaults, so a test only states what matters to it.

export type Role = 'company' | 'agent' | 'individual' | 'officer';
export type Zone = 'general' | 'restricted';

export interface PassSeed {
  holderName: string;
  zone?: Zone;
  status?: 'active' | 'on_hold' | 'cancelled';
  expiresInDays?: number;
  holdReason?: string;
  orgIndex?: number;
}

export interface AccountOptions {
  role?: Role;
  orgCount?: number;
  passes?: PassSeed[];
}

export interface Account {
  username: string;
  password: string;
  name: string;
  role: Role;
  orgs: { id: string; name: string }[];
  passes: { id: number; number: string; holderName: string }[];
}

export interface UploadFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export const file = (name: string, mimeType = 'image/png', bytes = 200): UploadFile => ({
  name,
  mimeType,
  buffer: Buffer.alloc(bytes, 'x'),
});

export interface Applicant {
  holderName: string;
  documentNo: string;
  birthDate: string;
  email: string;
  zone: Zone;
  months: 12 | 24;
}

export const anApplicant = (changes: Partial<Applicant> = {}): Applicant => ({
  holderName: 'Priya Sandell',
  documentNo: 'PS123456',
  birthDate: '1992-03-14',
  email: 'priya@example.com',
  zone: 'general',
  months: 12,
  ...changes,
});

/** The JSON body the API expects for a new pass application. */
export const newPassBody = (changes: Record<string, unknown> = {}) => ({
  service: 'new',
  urgent: false,
  documents: { photo: { name: 'photo.png', type: 'image/png', size: 200 } },
  ...anApplicant(),
  ...changes,
});

export const CARDS = { accepted: '4242 4242 4242 4242', declined: '4000 0000 0000 0002' };

/** A date in YYYY-MM-DD form, counted from today. The app works in UTC, so this does too. */
export function dateFromToday({ years = 0, days = 0 }: { years?: number; days?: number }): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear() + years, now.getUTCMonth(), now.getUTCDate() + days)).toISOString().slice(0, 10);
}
