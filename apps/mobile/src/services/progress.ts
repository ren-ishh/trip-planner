import { ItineraryItem } from '@trip/shared';
import { z } from 'zod';
import type { Plan } from '../store/plan';
import { itineraryText } from './itinerary';

export const progressSchema = z.object({
  id: ItineraryItem.shape.id,
  title: z.string().min(1).max(200),
  kind: z.enum(['visit', 'task']),
  done: z.boolean(),
});
export const groupDocument = z.object({
  itinerary: z.string().min(1).max(20000),
  checks: z.array(progressSchema).max(250),
});
export type GroupDocument = z.infer<typeof groupDocument>;
export function project(plan: Plan, shareTasks: boolean): GroupDocument {
  const visits = plan.items.map((i) => ({
    id: i.id,
    title: i.place.name,
    kind: 'visit' as const,
    done: i.visited,
  }));
  const tasks = shareTasks
    ? (plan.kit?.tasks ?? [])
        .filter((task) => !task.deviceOnly)
        .map((t) => ({ ...t, kind: 'task' as const }))
    : [];
  return groupDocument.parse({ itinerary: itineraryText(plan), checks: [...visits, ...tasks] });
}

// A local toggle made without signal wins over its own previous baseline.
// Pull the other travelers' changes only when this device didn't edit that row.
export function mergeProgress(
  local: GroupDocument,
  remote: GroupDocument,
  baseline: Record<string, boolean>,
) {
  const updates = new Map(remote.checks.map((row) => [row.id, row.done]));
  return {
    ...local,
    checks: local.checks.map((row) => {
      const done = updates.get(row.id);
      return done !== undefined && row.done === baseline[row.id] ? { ...row, done } : row;
    }),
  };
}
