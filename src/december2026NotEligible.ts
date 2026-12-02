import { isDecember2026Cycle } from './cycleLock.ts';

/** Marked NOT ELIGIBLE in December CSV. */
export const DECEMBER_2026_NOT_ELIGIBLE_EMAILS = new Set(
  [
    'dheeraj.rajvania@learnapp.com',
  ].map((e) => e.toLowerCase())
);

export function isDecember2026NotEligibleProfile(
  profile: { email?: string | null } | null | undefined,
  cycle: { month: number; year: number } | null | undefined
): boolean {
  if (!isDecember2026Cycle(cycle) || !profile?.email) return false;
  return DECEMBER_2026_NOT_ELIGIBLE_EMAILS.has(profile.email.toLowerCase());
}

export const DECEMBER_2026_NOT_ELIGIBLE_MESSAGE =
  'Not eligible for December 2026 incentives (per roster).';
