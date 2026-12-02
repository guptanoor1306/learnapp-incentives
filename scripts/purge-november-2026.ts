import 'dotenv/config';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { cheers, goals, incentiveCycles, incentiveDecisions } from '../src/db/schema.ts';

const CONFIRM = process.argv.includes('--confirm');

/** Delete November 2026 cycle and all related data (goals, proofs, cheers, decisions). */
async function purgeNovember2026() {
  if (!CONFIRM) {
    console.error('Destructive purge — re-run with --confirm');
    process.exit(1);
  }

  const [november] = await db
    .select()
    .from(incentiveCycles)
    .where(and(eq(incentiveCycles.year, 2026), eq(incentiveCycles.month, 11)))
    .limit(1);

  if (!november) {
    console.log('No November 2026 cycle in database.');
    return;
  }

  const proofSizeResult = await db.execute(sql`
    SELECT COALESCE(SUM(LENGTH(COALESCE(p.external_url, ''))), 0)::bigint AS proof_bytes
    FROM proofs p
    INNER JOIN goals g ON g.id = p.goal_id
    WHERE g.cycle_id = ${november.id}::uuid
  `);
  const proof_bytes = Number((proofSizeResult.rows[0] as { proof_bytes: string }).proof_bytes);

  const decisionsRemoved = await db
    .delete(incentiveDecisions)
    .where(eq(incentiveDecisions.cycleId, november.id))
    .returning({ id: incentiveDecisions.id });

  const cheersRemoved = await db
    .delete(cheers)
    .where(eq(cheers.cycleId, november.id))
    .returning({ id: cheers.id });

  const goalsRemoved = await db
    .delete(goals)
    .where(eq(goals.cycleId, november.id))
    .returning({ id: goals.id });

  await db.delete(incentiveCycles).where(eq(incentiveCycles.id, november.id));

  console.log(
    `Removed ${november.name}: ${goalsRemoved.length} goal(s) (proofs cascade), ` +
      `${decisionsRemoved.length} decision(s), ${cheersRemoved.length} cheer(s); ` +
      `~${Math.round(proof_bytes / (1024 * 1024))} MB proof payload`
  );

  console.log('Running VACUUM (FULL, ANALYZE) on proofs...');
  await db.execute(sql`VACUUM (FULL, ANALYZE) proofs`);

  console.log('Running VACUUM ANALYZE on database...');
  await db.execute(sql`VACUUM ANALYZE`);

  const sizeResult = await db.execute(sql`
    SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size
  `);
  console.log(`Database size after purge: ${(sizeResult.rows[0] as { db_size: string }).db_size}`);
}

purgeNovember2026().catch((err) => {
  console.error(err);
  process.exit(1);
});