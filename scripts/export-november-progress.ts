import 'dotenv/config';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { and, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { profiles, incentiveCycles, goals } from '../src/db/schema.ts';
import { isNovember2026EliminatedProfile } from '../src/november2026Elimination.ts';
import {
  averageGoalTypeProgress,
  calculateLeaderboardProgress,
} from '../src/progressMetrics.ts';
import { isNovember2026OptOutProfile } from '../src/november2026OptOut.ts';

const NOVEMBER_2026 = { month: 11, year: 2026 };

function escapeCsv(value: string | number) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

async function exportNovemberProgress() {
  const [novemberCycle] = await db
    .select()
    .from(incentiveCycles)
    .where(and(eq(incentiveCycles.month, 11), eq(incentiveCycles.year, 2026)))
    .limit(1);

  if (!novemberCycle) {
    throw new Error('November 2026 cycle not found.');
  }

  const [allProfiles, novemberGoals] = await Promise.all([
    db.select().from(profiles).orderBy(profiles.fullName),
    db.select().from(goals).where(eq(goals.cycleId, novemberCycle.id)),
  ]);

  const participatingProfiles = allProfiles.filter(
    (profile) =>
      !isNovember2026OptOutProfile(profile, NOVEMBER_2026) &&
      !isNovember2026EliminatedProfile(profile, NOVEMBER_2026)
  );

  const rows = participatingProfiles.map((profile) => {
    const employeeGoals = novemberGoals.filter((goal) => goal.employeeId === profile.id);
    const goalInputs = employeeGoals.map((goal) => ({
      goalType: goal.goalType,
      progressPercentage: goal.progressPercentage,
    }));

    return {
      name: profile.fullName,
      department: profile.department,
      email: profile.email,
      businessPct: averageGoalTypeProgress(goalInputs, 'business'),
      personalPct: averageGoalTypeProgress(goalInputs, 'personal'),
      finalPct: calculateLeaderboardProgress(goalInputs),
    };
  });

  const header =
    'Name,Department,Email,Business Progress %,Personal Progress %,Final Progress %';
  const body = rows
    .map((row) =>
      [
        escapeCsv(row.name),
        escapeCsv(row.department),
        escapeCsv(row.email),
        row.businessPct,
        row.personalPct,
        row.finalPct,
      ].join(',')
    )
    .join('\n');

  const outDir = join(process.cwd(), 'exports');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'november-2026-progress.csv');
  writeFileSync(outPath, `${header}\n${body}\n`, 'utf-8');
  console.log(`Wrote ${rows.length} rows to ${outPath}`);
}

exportNovemberProgress().catch((err) => {
  console.error(err);
  process.exit(1);
});