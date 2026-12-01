import 'dotenv/config';
import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { cheers, goals, incentiveCycles, incentiveDecisions } from '../src/db/schema.ts';

const CONFIRM = process.argv.includes('--confirm');

/** Delete all cycle rows and data for July–October 2026 (month < November). */
async function purgePreNovember2026() {
  if (!CONFIRM) {
    console.error('Destructive purge — re-run with --confirm');
    process.exit(1);
  }

  const oldCycles = await db
    .select()
    .from(incentiveCycles)
    .where(and(eq(incentiveCycles.year, 2026), lt(incentiveCycles.month, 11)))
    .orderBy(incentiveCycles.month);

  if (oldCycles.length === 0) {
    console.log('No pre-November 2026 cycles in database.');
    return;
  }

  for (const cycle of oldCycles) {
    const proofSizeResult = await db.execute(sql`
      SELECT COALESCE(SUM(LENGTH(COALESCE(p.external_url, ''))), 0)::bigint AS proof_bytes
      FROM proofs p
      INNER JOIN goals g ON g.id = p.goal_id
      WHERE g.cycle_id = ${cycle.id}::uuid
    `);
    const proof_bytes = Number((proofSizeResult.rows[0] as { proof_bytes: string }).proof_bytes);

    const decisionsRemoved = await db
      .delete(incentiveDecisions)
      .where(eq(incentiveDecisions.cycleId, cycle.id))
      .returning({ id: incentiveDecisions.id });

    const cheersRemoved = await db
      .delete(cheers)
      .where(eq(cheers.cycleId, cycle.id))
      .returning({ id: cheers.id });

    const goalsRemoved = await db
      .delete(goals)
      .where(eq(goals.cycleId, cycle.id))
      .returning({ id: goals.id });

    await db.delete(incentiveCycles).where(eq(incentiveCycles.id, cycle.id));

    console.log(
      `Removed ${cycle.name}: ${goalsRemoved.length} goal(s) (proofs cascade), ` +
        `${decisionsRemoved.length} decision(s), ${cheersRemoved.length} cheer(s), cycle row deleted; ` +
        `~${Math.round(proof_bytes / (1024 * 1024))} MB proof payload`
    );
  }

  console.log('Running VACUUM ANALYZE...');
  await db.execute(sql`VACUUM ANALYZE`);

  const sizeResult = await db.execute(sql`
    SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size
  `);
  console.log(`Database size after purge: ${(sizeResult.rows[0] as { db_size: string }).db_size}`);
}

purgePreNovember2026().catch((err) => {
  console.error(err);
  process.exit(1);
});