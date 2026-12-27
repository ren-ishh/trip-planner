import { ApiError } from '@trip/shared';
import { getRandomBytesAsync, randomUUID } from 'expo-crypto';
import { readGroupSecret, storeGroupSecret, removeGroupSecret } from './groupSecrets';
import { z } from 'zod';
import { create } from 'zustand';
import { buildUrl } from './api';
import { getMeta, setMeta } from '../storage/sqlite';
import { useTripStore } from '../store/tripStore';
import { groupDocument, mergeProgress, project, type GroupDocument } from './progress';

const credential = z.string().regex(/^[a-f0-9]{64}$/);
const permissions = z.object({
  id: z.string().uuid(),
  owner: credential,
  viewer: credential,
  collaborator: credential,
  includeTasks: z.boolean(),
});
type Access = z.infer<typeof permissions>;
const reply = z.object({
  role: z.literal('owner'),
  revision: z.number().int().positive(),
  document: groupDocument,
  expires: z.string().datetime({ offset: true }),
});
const marker = z.record(z.string(), z.boolean());
type GroupStatus = {
  active: boolean;
  includeTasks: boolean;
  busy: boolean;
  message: string;
  expires?: string;
};
export const useGroups = create<Record<string, GroupStatus>>(() => ({}));
const storage = (id: string) => 'wayfinder.group.' + id;
const baselineKey = (access: Access) => 'progress/' + access.id;
const get = async (id: string) => {
  const value = await readGroupSecret(storage(id));
  return value ? permissions.parse(JSON.parse(value)) : undefined;
};
function status(id: string, changes: Partial<GroupStatus>) {
  const previous = useGroups.getState()[id] ?? {
    active: false,
    busy: false,
    message: '',
    includeTasks: false,
  };
  useGroups.setState({ [id]: { ...previous, ...changes } });
}
class GroupError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}
async function call(access: Access, action: string, payload: unknown = {}) {
  const url = buildUrl('/group/' + action + '/' + access.id);
  if (!url.startsWith('https://')) throw Error();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access.owner },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    const data: unknown = await response.json();
    if (!response.ok) throw new GroupError(ApiError.parse(data).error.message, response.status);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
async function forget(id: string) {
  await removeGroupSecret(storage(id));
  status(id, { active: false, expires: undefined, message: 'Links are inactive.' });
}
async function remember(access: Access, doc: GroupDocument) {
  await setMeta(
    baselineKey(access),
    JSON.stringify(Object.fromEntries(doc.checks.map((c) => [c.id, c.done])))
  );
}
const randomKey = async () =>
  Array.from(await getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('');
const localPlan = (id: string) => useTripStore.getState().plans.find((p) => p.trip.id === id);
export async function syncGroup(
  id: string,
  action: 'create' | 'sync' | 'revoke' = 'sync',
  includeTasks = false
) {
  const state = useGroups.getState()[id];
  if (state?.busy || (action === 'sync' && state && !state.active)) return;
  status(id, { busy: true });
  try {
    let access = await get(id);
    const plan = localPlan(id);
    if (!plan) return;
    if (!access && action === 'create') {
      access = {
        id: randomUUID(),
        owner: await randomKey(),
        viewer: await randomKey(),
        collaborator: await randomKey(),
        includeTasks,
      };
      const document = project(plan, includeTasks);
      await remember(access, document);
      // Persist revocation authority before sending anything off-device.
      await storeGroupSecret(storage(id), JSON.stringify(access));
    }
    if (!access) return;
    status(id, { active: true, includeTasks: access.includeTasks });
    if (action === 'revoke') {
      z.object({ revoked: z.literal(true) }).parse(await call(access, 'revoke'));
      await forget(id);
      return;
    }
    const current = project(plan, access.includeTasks);
    const remote = reply.parse(
      action === 'create'
        ? await call(access, 'create', {
            document: current,
            viewer: access.viewer,
            collaborator: access.collaborator,
          })
        : await call(access, 'read')
    );
    const previous = marker.parse(JSON.parse((await getMeta(baselineKey(access))) ?? '{}'));
    if (localPlan(id) !== plan) return;
    const document = mergeProgress(current, remote.document, previous);
    if (JSON.stringify(document) !== JSON.stringify(remote.document)) {
      reply.parse(await call(access, 'update', { document, revision: remote.revision }));
    }
    if (localPlan(id) !== plan) return;
    if (document.checks.some((c, i) => c.done !== current.checks[i].done)) {
      const ok = await useTripStore.getState().applyProgress(id, current.checks, document.checks);
      if (!ok) throw Error();
    }
    await remember(access, document);
    status(id, { expires: remote.expires, message: 'Updated ' + new Date().toLocaleTimeString() });
  } catch (error) {
    if (error instanceof GroupError && error.status === 404) await forget(id);
    else
      status(id, {
        message:
          error instanceof GroupError
            ? error.message
            : error instanceof z.ZodError
              ? 'This plan is too large to share. Shorten the itinerary or checklist.'
              : 'Couldn’t connect. Local edits are safe. Retry when online.',
      });
  } finally {
    status(id, { busy: false });
  }
}
export async function invitation(id: string, role: 'viewer' | 'collaborator') {
  const access = await get(id);
  if (!access) throw Error();
  return role==='viewer'?'https://wayfinder-trip.vercel.app/share/'+access.id+'#'+access.viewer:buildUrl('/group')+'#'+access.id+'.'+access.collaborator;
}
export async function hasGroup(id: string) {
  return !!(await get(id));
}

export async function bindAccountGroup(id:string){
  const access=await get(id);
  if(!access)throw new Error('Create your ordinary group link first.');
  const {claimAccountOwner}=await import('./accountGroups');
  await claimAccountOwner(access.id,access.owner);
  return access.id;
}
