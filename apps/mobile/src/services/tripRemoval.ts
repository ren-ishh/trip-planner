import type { Plan } from '../store/plan';

// Preserve the existing native vault and deletion behavior.
export async function prepareTripRemoval(_plan?: Plan): Promise<void> {
  return;
}
