import 'dotenv/config';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { profiles, incentiveCycles, goals } from '../src/db/schema.ts';

const REPLACE = process.argv.includes('--replace');

const DEPARTMENT_ALIASES: Record<string, string> = {
  tech: 'Technology',
  technology: 'Technology',
  product: 'Product',
  graphics: 'Graphics',
  content: 'Content 1',
  varsity: 'Varsity',
  zo: 'Zerodha Online',
  'zerodha online': 'Zerodha Online',
  'pre prod': 'Pre-production',
  'pre-production': 'Pre-production',
  preprod: 'Pre-production',
  'preprod.': 'Pre-production',
  'editing 1': 'Editing 1',
  'editing 2': 'Editing 2',
  social: 'Social',
  sound: 'Sound',
  business: 'Partnerships',
  hr: 'HR',
};

type ParsedGoal = {
  department: string;
  teamMemberName: string;
  goalType: 'personal' | 'business';
  title: string;
  description: string;
};

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const next = content[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && char === ',') {
      row.push(field);
      field = '';
      continue;
    }

    if (!inQuotes && (char === '\n' || char === '\r')) {
      if (char === '\r' && next === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += char;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
  }

  return rows;
}

function normalizeDepartment(value: string) {
  const key = value.trim().toLowerCase();
  return DEPARTMENT_ALIASES[key] || value.trim();
}

function isOptOutMarker(text: string) {
  return text.trim().toLowerCase() === 'opt out';
}

function isNotEligibleMarker(text: string) {
  return text.trim().toLowerCase() === 'not eligible';
}

function isGoalApproved(managerApproval: string, finalApproval: string) {
  const m = managerApproval.trim().toLowerCase();
  const f = finalApproval.trim().toLowerCase();
  if (m === 'not approved' || f === 'not approved') return false;
  if (f === 'approved') return true;
  if (m === 'approved') return true;
  return false;
}

function collectOptOutMembers(content: string): Set<string> {
  const rows = parseCsv(content);
  const optOut = new Set<string>();
  let currentMember = '';

  for (const row of rows.slice(1)) {
    const memberCell = (row[2] || '').trim();
    const titleCell = (row[4] || '').trim();
    const descriptionCell = (row[5] || '').trim();
    if (memberCell) currentMember = memberCell;
    if (!currentMember) continue;
    if (
      isOptOutMarker(titleCell) ||
      isOptOutMarker(descriptionCell) ||
      isOptOutMarker((row[3] || '').trim())
    ) {
      optOut.add(currentMember);
    }
  }

  return optOut;
}

function collectNotEligibleMembers(content: string): Set<string> {
  const rows = parseCsv(content);
  const notEligible = new Set<string>();
  let currentMember = '';

  for (const row of rows.slice(1)) {
    const memberCell = (row[2] || '').trim();
    const titleCell = (row[4] || '').trim();
    const descriptionCell = (row[5] || '').trim();
    if (memberCell) currentMember = memberCell;
    if (!currentMember) continue;
    if (isNotEligibleMarker(titleCell) || isNotEligibleMarker(descriptionCell)) {
      notEligible.add(currentMember);
    }
  }

  return notEligible;
}

function parseGoalsFromCsv(content: string, optOutMembers: Set<string>): ParsedGoal[] {
  const rows = parseCsv(content);
  const parsed: ParsedGoal[] = [];

  let currentDepartment = '';
  let currentMember = '';

  for (const row of rows.slice(1)) {
    const deptCell = (row[0] || '').trim();
    const memberCell = (row[2] || '').trim();
    const goalTypeCell = (row[3] || '').trim().toLowerCase();
    const titleCell = (row[4] || '').trim();
    const descriptionCell = (row[5] || '').trim();
    const managerApproval = (row[6] || '').trim();
    const finalApproval = (row[7] || '').trim();

    if (deptCell) currentDepartment = normalizeDepartment(deptCell);
    if (memberCell) currentMember = memberCell;

    if (!currentDepartment || !currentMember) continue;
    if (optOutMembers.has(currentMember)) continue;
    if (goalTypeCell !== 'personal' && goalTypeCell !== 'business') continue;
    if (isOptOutMarker(titleCell) || isOptOutMarker(descriptionCell)) continue;
    if (isNotEligibleMarker(titleCell) || isNotEligibleMarker(descriptionCell)) continue;
    if (!isGoalApproved(managerApproval, finalApproval)) continue;

    const title = titleCell || descriptionCell.slice(0, 120);
    const description = descriptionCell || titleCell;
    if (!title && !description) continue;

    parsed.push({
      department: currentDepartment,
      teamMemberName: currentMember,
      goalType: goalTypeCell as 'personal' | 'business',
      title,
      description,
    });
  }

  return parsed;
}

const TEAM_MEMBER_ALIASES: Record<string, string> = {
  'kumar priyanshu': 'priyanshu kumar',
  'deepak ch': 'deepak ch.',
  abid: 'mod abid',
  wasim: 'md wasim',
  'deepak k': 'deepak kumar',
  amandeep: 'aman deep',
  sahil: 'sahil mathur',
  shuchita: 'shuchita kumar',
  rohit: 'rohit sondhi',
  apoorv: 'apoorv suman',
  anmol: 'anmol anand',
  vikas: 'vikas kumar',
  bratish: 'bratish kanti banerjee',
  harish: 'harish rawat',
  aastha: 'aastha gupta',
  satyam: 'satyam',
  'abhishek shukla': 'abhishek shukla',
  aman: 'aman ghosh',
  anish: 'anish mohan',
  'abhishek rathore': 'abhishek rathore',
  tanya: 'tanya khanna',
  'pulkit lalwani': 'pulkit lalwani',
  'bhavya s menon': 'bhavya s menon',
  'ankush chaudhary': 'ankush chaudhary',
  'satyavrat sharma': 'satyavrat sharma',
};

function findProfile(teamMemberName: string, allProfiles: typeof profiles.$inferSelect[]) {
  const needle = teamMemberName.trim().toLowerCase();
  const search = TEAM_MEMBER_ALIASES[needle] || needle;

  return allProfiles.find((profile) => {
    const full = profile.fullName.toLowerCase();
    const parts = full.split(/\s+/);
    const first = parts[0];
    const searchParts = search.split(/\s+/).filter(Boolean);

    if (searchParts.length > 1 && searchParts.every((part) => full.includes(part))) {
      return true;
    }

    return (
      full === search ||
      full.startsWith(`${search} `) ||
      first === search ||
      full.replace(/\./g, '').includes(search.replace(/\./g, ''))
    );
  });
}

function writeEligibilitySourceFile(emails: string[]) {
  const sorted = [...new Set(emails.map((e) => e.toLowerCase()))].sort();
  const body = sorted.map((e) => `    '${e}',`).join('\n');
  const content = `import { isDecember2026Cycle } from './cycleLock.ts';

/** Synced from December CSV via npm run seed:dec-goals (≥1 approved goal). */
export const DECEMBER_2026_ELIGIBLE_EMAILS = new Set(
  [
${body}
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
`;
  writeFileSync(join(process.cwd(), 'src/december2026Eligibility.ts'), content, 'utf-8');
  console.log(`Updated src/december2026Eligibility.ts with ${sorted.length} eligible email(s).`);
}

function writeOptOutSourceFile(emails: string[]) {
  const sorted = [...new Set(emails.map((e) => e.toLowerCase()))].sort();
  const body = sorted.map((e) => `    '${e}',`).join('\n');
  const content = `import { isDecember2026Cycle } from './cycleLock.ts';

/** Synced from December CSV via npm run seed:dec-goals (OPT OUT rows). */
export const DECEMBER_2026_OPT_OUT_EMAILS = new Set(
  [
${body}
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
`;
  writeFileSync(join(process.cwd(), 'src/december2026OptOut.ts'), content, 'utf-8');
  console.log(`Updated src/december2026OptOut.ts with ${sorted.length} opt-out email(s).`);
}

function writeNotEligibleSourceFile(emails: string[]) {
  const sorted = [...new Set(emails.map((e) => e.toLowerCase()))].sort();
  const body = sorted.map((e) => `    '${e}',`).join('\n');
  const content = `import { isDecember2026Cycle } from './cycleLock.ts';

/** Marked NOT ELIGIBLE in December CSV. */
export const DECEMBER_2026_NOT_ELIGIBLE_EMAILS = new Set(
  [
${body}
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
`;
  writeFileSync(join(process.cwd(), 'src/december2026NotEligible.ts'), content, 'utf-8');
  console.log(`Updated src/december2026NotEligible.ts with ${sorted.length} not-eligible email(s).`);
}

async function ensureDecemberCycle() {
  const [existing] = await db
    .select()
    .from(incentiveCycles)
    .where(and(eq(incentiveCycles.month, 12), eq(incentiveCycles.year, 2026)))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(incentiveCycles)
    .values({
      name: 'December 2026 Cycle',
      month: 12,
      year: 2026,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      goalSubmissionDeadline: '2026-12-10',
      proofSubmissionDeadline: '2026-12-28',
      reviewDeadline: '2026-12-31',
      status: 'Active',
    })
    .returning();
  console.log(`Created December 2026 cycle (${created.id}).`);
  return created;
}

async function importDecemberGoals() {
  const csvArgIndex = process.argv.findIndex((arg) => arg.endsWith('.csv'));
  const csvPath =
    csvArgIndex >= 0
      ? process.argv[csvArgIndex]
      : '/Users/noorgupta/Downloads/Goals & Incentives - Dec.csv';

  const csvContent = readFileSync(csvPath, 'utf-8');
  const optOutMembers = collectOptOutMembers(csvContent);
  const notEligibleMembers = collectNotEligibleMembers(csvContent);
  const parsedGoals = parseGoalsFromCsv(csvContent, optOutMembers);

  const decemberCycle = await ensureDecemberCycle();
  const allProfiles = await db.select().from(profiles);

  const optOutProfiles: typeof profiles.$inferSelect[] = [];
  for (const member of optOutMembers) {
    const profile = findProfile(member, allProfiles);
    if (profile) optOutProfiles.push(profile);
    else console.warn(`OPT OUT: could not match profile for "${member}"`);
  }

  const notEligibleProfiles: typeof profiles.$inferSelect[] = [];
  for (const member of notEligibleMembers) {
    const profile = findProfile(member, allProfiles);
    if (profile) notEligibleProfiles.push(profile);
    else console.warn(`NOT ELIGIBLE: could not match profile for "${member}"`);
  }

  writeOptOutSourceFile(optOutProfiles.map((p) => p.email));
  writeNotEligibleSourceFile(notEligibleProfiles.map((p) => p.email));

  const optOutIds = optOutProfiles.map((p) => p.id);
  const notEligibleIds = notEligibleProfiles.map((p) => p.id);
  const excludedIds = [...new Set([...optOutIds, ...notEligibleIds])];
  if (excludedIds.length > 0) {
    const cleared = await db
      .delete(goals)
      .where(
        and(eq(goals.cycleId, decemberCycle.id), inArray(goals.employeeId, excludedIds))
      )
      .returning({ id: goals.id });
    if (cleared.length > 0) {
      console.log(`Cleared ${cleared.length} December goal(s) for opt-out / not-eligible profiles.`);
    }
  }

  const missingMembers = new Set<string>();
  const resolved: Array<{ profile: typeof profiles.$inferSelect; goal: ParsedGoal }> = [];

  for (const goal of parsedGoals) {
    const profile = findProfile(goal.teamMemberName, allProfiles);
    if (!profile) {
      missingMembers.add(`${goal.teamMemberName} (${goal.department})`);
      continue;
    }
    if (excludedIds.includes(profile.id)) continue;
    resolved.push({ profile, goal });
  }

  const employeeIds = [...new Set(resolved.map((entry) => entry.profile.id))];
  if (REPLACE && employeeIds.length > 0) {
    const deleted = await db
      .delete(goals)
      .where(and(eq(goals.cycleId, decemberCycle.id), inArray(goals.employeeId, employeeIds)))
      .returning({ id: goals.id });
    if (deleted.length > 0) {
      console.log(`Removed ${deleted.length} existing December goals for employees being re-imported.`);
    }
  }

  let inserted = 0;
  for (const { profile, goal } of resolved) {
    await db.insert(goals).values({
      employeeId: profile.id,
      cycleId: decemberCycle.id,
      goalType: goal.goalType,
      title: goal.title,
      description: goal.description,
      successCriteria: JSON.stringify({
        type: 'percentage',
        target: 100,
        current: 0,
        text: 'Self-tracked via emojis',
      }),
      beyondBauExplanation: null,
      targetDate: '2026-12-31',
      progressPercentage: 0,
      status: 'Approved',
    });
    inserted++;
  }

  const eligibleEmails = [...new Set(resolved.map((e) => e.profile.email))];
  writeEligibilitySourceFile(eligibleEmails);

  console.log(`Imported ${inserted} December goals into "${decemberCycle.name}".`);
  console.log(`Eligible participants: ${eligibleEmails.length}`);
  console.log(`OPT OUT (${optOutMembers.size}):`, [...optOutMembers].join(', '));
  console.log(`NOT ELIGIBLE (${notEligibleMembers.size}):`, [...notEligibleMembers].join(', '));
  if (missingMembers.size > 0) {
    console.log('Profiles not matched:', [...missingMembers].join(', '));
  }

  const byPerson = new Map<string, number>();
  for (const { profile } of resolved) {
    byPerson.set(profile.fullName, (byPerson.get(profile.fullName) || 0) + 1);
  }
  console.log(`\n${byPerson.size} people with imported goals:`);
  for (const [name, count] of [...byPerson.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${name}: ${count} goals`);
  }
}

importDecemberGoals().catch((err) => {
  console.error(err);
  process.exit(1);
});