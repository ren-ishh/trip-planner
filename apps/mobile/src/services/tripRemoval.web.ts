import { PlanningConflict, type Plan } from '../store/plan';
import { readGroupSecret } from './groupSecrets';
import { deleteBrowserTickets } from './browserVault';

export async function prepareTripRemoval(plan?: Plan): Promise<void> {
  if (!plan) return;
  // Deleting a local trip does not revoke remote links. Keep the owner's
  // revocation capability accessible until the existing group flow removes it.
  if (await readGroupSecret('wayfinder.group.' + plan.trip.id)) {
    throw new PlanningConflict('Revoke the group links in Travel → Group before deleting this trip.');
  }
  await deleteBrowserTickets(plan.kit?.tickets ?? []);
}
