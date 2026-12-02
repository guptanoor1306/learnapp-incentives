import { isDecember2026Cycle } from './cycleLock.ts';

/** Synced from December CSV via npm run seed:dec-goals (OPT OUT rows). */
export const DECEMBER_2026_OPT_OUT_EMAILS = new Set(
  [
    'abhishek@learnapp.com',
    'aman.ghosh@learnapp.com',
    'anish@learnapp.com',
    'pulkit@learnapp.com',
    'rakhi.dhama@learnapp.com',
    'tanya.khanna@learnapp.com',
    'vandit@learnapp.com',
  ].map((e) => e.toLowerCase())
);

export function isDecember2026OptOutProfile(
  profile: { email?: string | null } | null | undefined,
  cycle: { month: number; year: number } | null | undefined
): boolean {
  if (!isDecember2026Cycle(cycle) || !profile?.email) return false;
  return DECEMBER_2026_OPT_OUT_EMAILS.has(profile.email.toLowerCase());
}

export const DECEMBER_2026_OPT_OUT_MESSAGE = 'Opted out of December 2026 incentives.';
