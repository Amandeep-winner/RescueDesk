export const interval = 30 * 60 * 1000;
export function followup(opened: number, now: number, reminded?: number) {
  if (reminded) return now - reminded >= interval ? "review" : null;
  return now - opened >= interval ? "reminder" : null;
}
