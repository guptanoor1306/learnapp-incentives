/** Only these cycles appear in the month picker (older months are purged from DB). */
export const UI_VISIBLE_CYCLE_MIN = { month: 12, year: 2026 } as const;

export function isUiVisibleCycle(cycle: { month: number; year: number } | null | undefined): boolean {
  if (!cycle) return false;
  if (cycle.year > UI_VISIBLE_CYCLE_MIN.year) return true;
  if (cycle.year < UI_VISIBLE_CYCLE_MIN.year) return false;
  return cycle.month >= UI_VISIBLE_CYCLE_MIN.month;
}