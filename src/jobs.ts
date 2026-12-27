export const interval = 30 * 60 * 1000;
export function followup(
  opened: number,
  now: number,
  reminded?: number,
  wait = interval,
) {
  if (reminded) return now - reminded >= wait ? "review" : null;
  return now - opened >= wait ? "reminder" : null;
}
