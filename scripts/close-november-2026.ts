import 'dotenv/config';
import { and, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { incentiveCycles } from '../src/db/schema.ts';

async function closeNovember2026() {
  const [november] = await db
    .select()
    .from(incentiveCycles)
    .where(and(eq(incentiveCycles.month, 11), eq(incentiveCycles.year, 2026)))
    .limit(1);

  if (!november) {
    throw new Error('November 2026 cycle not found.');
  }

  if (november.status === 'Closed') {
    console.log('November 2026 is already Closed.');
    return;
  }

  const [updated] = await db
    .update(incentiveCycles)
    .set({ status: 'Closed', updatedAt: new Date() })
    .where(eq(incentiveCycles.id, november.id))
    .returning();

  console.log(`Updated ${updated.name} status -> Closed`);
}

closeNovember2026().catch((err) => {
  console.error(err);
  process.exit(1);
});