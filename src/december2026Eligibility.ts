import { isDecember2026Cycle } from './cycleLock.ts';

/** Synced from December CSV via npm run seed:dec-goals (≥1 approved goal). */
export const DECEMBER_2026_ELIGIBLE_EMAILS = new Set(
  [
    'aastha.gupta@learnapp.com',
    'ajay.rawat@learnapp.com',
    'akriti.singh@learnapp.com',
    'amit.joshi@learnapp.com',
    'ankush.choudhary@learnapp.com',
    'anubha@learnapp.com',
    'bhavya.oberoi@learnapp.com',
    'bratish.banerjee@learnapp.com',
    'deepak.kumar@learnapp.com',
    'ishika.badal@learnapp.com',
    'nishita.gupta@learnapp.com',
    'noor@learnapp.com',
    'sahil.mathur@learnapp.com',
    'satyam@learnapp.com',
    'satyavrat.sharma@learnapp.com',
    'shreya@learnapp.com',
    'tushar.kumar@learnapp.com',
    'vaishnavi.mishra@learnapp.com',
    'wasim@learnapp.com',
  ].map((e) => e.toLowerCase())
);

export function isDecember2026EligibleEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return DECEMBER_2026_ELIGIBLE_EMAILS.has(email.toLowerCase());
}

export function isDecember2026EligibleProfile(
  profile: { email?: string | null } | null | undefined,
  cycle: { month: number; year: number } | null | undefined
): boolean {
  if (!isDecember2026Cycle(cycle)) return true;
  return isDecember2026EligibleEmail(profile?.email);
}

export const DECEMBER_2026_INELIGIBLE_MESSAGE =
  'Not eligible for December 2026 — no approved goals for this cycle.';
