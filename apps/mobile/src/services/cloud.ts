import { kitSchema, segmentsFor } from './journey';
import { create } from 'zustand';
import { ApiError, ItineraryItem, Trip } from '@trip/shared';
import { buildUrl } from './api';
import { parsePlace, summarySchema, type Plan } from '../store/plan';
import { addDays, diffDays } from '../utils/dateHelpers';
import { useTripStore } from '../store/tripStore';

const itemFields = ItineraryItem.omit({ place: true });
type Backup = { plans: Plan[]; revision: string };

const journey = kitSchema.pick({ legs: true, stays: true, tasks: true }).strict();
function snapshot({ trip, items, summary, kit }: Plan) {
  if (!kit) return { trip, items, summary };
  const segments = segmentsFor(trip);
  const legs = Object.fromEntries(
    segments.filter((s) => kit.legs[s.id]).map((s) => [s.id, kit.legs[s.id]]),
  );
  const stays = Object.fromEntries(
    segments.filter((s) => kit.stays[s.to.id]).map((s) => [s.to.id, kit.stays[s.to.id]]),
  );
  return {
    trip,
    items,
    summary,
    journey: journey.parse({ legs, stays, tasks: kit.tasks.filter((task) => !task.deviceOnly) }),
  };
}

function parseBackup(value: unknown): Backup | null {
  if (value === null) return null;
  if (
    !value ||
    typeof value !== 'object' ||
    !('plans' in value) ||
    !Array.isArray(value.plans) ||
    !('updated_at' in value) ||
    typeof value.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(value.updated_at))
  )
    throw Error();
  return {
    revision: value.updated_at,
    plans: value.plans.map((plan) => {
      const trip = Trip.parse(plan.trip);
      const nights = diffDays(trip.startDate, trip.endDate);
      if (
        !Array.isArray(plan.items) ||
        nights < 0 ||
        addDays(trip.startDate, 0) !== trip.startDate ||
        addDays(trip.endDate, 0) !== trip.endDate ||
        trip.destinations.reduce((sum, d) => sum + d.nights, 0) !== nights ||
        new Set(trip.destinations.map((d) => d.id)).size !== trip.destinations.length
      )
        throw Error();
      const items = plan.items.map((i: Record<string, unknown>) => {
        const item = itemFields.parse(i);
        if (item.tripId !== trip.id || !trip.destinations.some((d) => d.id === item.destinationId))
          throw Error();
        return { ...item, place: parsePlace(i.place) };
      });
      const kit = plan.journey ? { ...journey.parse(plan.journey), tickets: [] } : undefined;
      return { trip, items, kit, summary: summarySchema.nullable().parse(plan.summary) };
    }),
  };
}

class CloudError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

async function request(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
  revision?: string,
): Promise<unknown> {
  const url = buildUrl('/cloud/' + path);
  if (!url.startsWith('https://'))
    throw new CloudError('Cloud backup requires a secure API connection.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method,
      signal: controller.signal,
      body: JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(revision !== undefined ? {'X-Wayfinder-Revision':revision}:{}),
      },
    });
    const data: unknown = await response.json();
    if (!response.ok) throw new CloudError(ApiError.parse(data).error.message, response.status);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// A session is intentionally memory-only. The API issues no refresh token.
type Cloud = {
  email: string;
  backup: Backup | null;
  automatic: boolean;
  pending: boolean;
  working: boolean;
  message: string;
  needsReview: boolean;
  mergeReview: boolean;
};
const initial: Cloud = {
  email: '',
  backup: null,
  automatic: false,
  pending: false,
  working: false,
  message: '',
  needsReview: false,
  mergeReview: false,
};
export const useCloud = create<Cloud>(() => initial);
const { getState, setState } = useCloud;
let token = '';
let timer: ReturnType<typeof setTimeout> | undefined;

export function disconnect(message = '') {
  clearTimeout(timer);
  token = '';
  setState({ ...initial, message, needsReview: !!message });
}

function queueBackup(delay: number) {
  clearTimeout(timer);
  if (!getState().automatic) return;
  setState({ pending: true });
  timer = setTimeout(() => {
    if (getState().pending && getState().automatic) void saveBackup(true);
  }, delay);
}

// Subscribe to committed SQLite writes only. Never upload an empty library
// over the last recoverable snapshot.
useTripStore.subscribe((state, previous) => {
  if (!getState().automatic || state.plans === previous.plans) return;
  if (state.plans.length === 0) {
    clearTimeout(timer);
    setState({
      automatic: false,
      pending: false,
      needsReview: true,
      message: 'Last backup kept. Automatic backup paused.',
    });
  } else queueBackup(1800);
});

async function run(task: () => Promise<void>) {
  if (getState().working) return;
  setState({ working: true, message: '', needsReview: false });
  try {
    await task();
  } catch (e) {
    const message =
      e instanceof CloudError ? e.message : 'Connection interrupted. Please try again.';
    if (e instanceof CloudError && e.status === 401 && token) {
      disconnect('Session expired. Sign in again to back up your changes.');
    } else if (e instanceof CloudError && [400, 409, 413, 502].includes(e.status)) {
      if(e.status===409){
        const latest=await request('GET','backup',token).then(parseBackup).catch(()=>undefined);
        if(latest!==undefined)setState({backup:latest,mergeReview:!!latest&&useTripStore.getState().plans.length>0});
      }
      setState({ message, automatic: false, pending: false, needsReview: true });
    } else {
      setState({ message });
      if (getState().pending) queueBackup(60000);
    }
  } finally {
    setState({ working: false });
  }
}

export function signIn(action: 'signup' | 'login', email: string, password: string) {
  return run(async () => {
    const result = await request('POST', 'auth/' + action, undefined, { email, password });
    if (!result || typeof result !== 'object' || !('token' in result)) throw Error();
    if (result.token === null) {
      setState({ message: 'Confirm your email, then come back here and sign in.' });
      return;
    }
    if (typeof result.token !== 'string' || !result.token) throw Error();
    const backup = parseBackup(await request('GET', 'backup', result.token));
    token = result.token;
    setState({ email, backup, mergeReview: !!backup && useTripStore.getState().plans.length>0 });
  });
}

async function checkRevision() {
  const current = parseBackup(await request('GET', 'backup', token));
  if (current?.revision === getState().backup?.revision) return true;
  setState({
    backup: current,
    mergeReview:!!current&&useTripStore.getState().plans.length>0,
    automatic: false,
    pending: false,
    needsReview: true,
    message: 'Your cloud copy changed. Review it before replacing it.',
  });
  return false;
}

export function saveBackup(automatic: boolean) {
  return run(async () => {
    const plans = useTripStore.getState().plans;
    if (!token || !plans.length || getState().mergeReview || !(await checkRevision())) return;
    if (plans !== useTripStore.getState().plans) {
      if (getState().automatic) queueBackup(1800);
      else setState({ message: 'Trips changed. Review them and try again.' });
      return;
    }
    const backup = parseBackup(await request('PUT', 'backup', token, plans.map(snapshot), getState().backup?.revision ?? 'none'));
    if (!backup) throw Error();
    const latest = useTripStore.getState().plans;
    setState({
      backup,
      automatic: automatic && !!latest.length,
      pending: false,
      message: 'Backup saved.',
    });
    if (latest !== plans) queueBackup(1800);
  });
}

export function pauseBackups() {
  clearTimeout(timer);
  setState({
    automatic: false,
    pending: false,
    needsReview: false,
    message: 'Automatic backup paused.',
  });
}

export function deleteBackup() {
  return run(async () => {
    pauseBackups();
    if (!token || !(await checkRevision())) return;
    const result = await request('DELETE', 'backup', token, undefined, getState().backup?.revision ?? 'none');
    if (!result || typeof result !== 'object' || !('deleted' in result) || result.deleted !== true)
      throw Error();
    setState({ backup: null, message: 'Cloud backup deleted.' });
  });
}

// Identity compares content, not generated restore UUIDs. No private fields
// or cloud authority are copied into a restored plan.
export function backupContentKey(plan:Plan) {
  const {trip,items,kit}=plan;
  return JSON.stringify({
    title:trip.title.replace(/(?: \(restored\))+$/,''),
    origin:[trip.originName,trip.origin],dates:[trip.startDate,trip.endDate],pace:trip.pace,travelers:trip.travelers,status:trip.status,
    destinations:trip.destinations.map(d=>[d.name,d.location,d.nights]),
    visits:items.map(i=>[trip.destinations.findIndex(d=>d.id===i.destinationId),i.dayIndex,i.position,i.place,i.visited]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
    journeys:segmentsFor(trip).map(s=>[kit?.legs[s.id]??null,kit?.stays[s.to.id]??null]),
    tasks:(kit?.tasks??[]).filter(t=>!t.deviceOnly).map(t=>[t.title,t.done]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
  });
}
export function keepLocalLibrary(){
  setState({mergeReview:false,message:'Your local library is unchanged. Cloud backup stays unchanged until you explicitly back up.'});
}
export function mergeAccountCopies(){
  return run(async()=>{
    if(!token)return;
    const cloud=parseBackup(await request('GET','backup',token));
    setState({backup:cloud,automatic:false,pending:false});
    if(!cloud){setState({mergeReview:false,message:'No account trips to merge.'});return;}
    let copied=0,skipped=0;
    for(const source of cloud.plans){
      const match=useTripStore.getState().plans.some(p=>backupContentKey(p)===backupContentKey(source));
      if(match){skipped++;continue;}
      if(!await useTripStore.getState().restoreCopy(source)){
        setState({mergeReview:true,message:copied+' saved copies; another trip could not be restored. Retry safely.'});return;
      }
      copied++;
    }
    setState({mergeReview:false,message:copied+' separate account copies restored; '+skipped+' identical trips skipped. Existing local trips and cloud backup are unchanged.'});
  });
}

// Scoped account-group calls reuse the current in-memory authenticated session.
// Never expose the raw JWT to React components or store it in trip metadata.
export async function accountGroupRequest(path:string,method:'GET'|'POST'|'DELETE',body?:BodyInit,contentType='application/json'){
  if(!token)throw new Error('Sign in to your Wayfinder account first.');
  if(!/^[a-z_]+\/[0-9a-f-]{36}(?:\/[0-9a-f-]{36}\/(?:pdf|jpg|png))?$/.test(path))throw new Error('Invalid account group request.');
  const url=buildUrl('/account-group/'+path);
  if(!url.startsWith('https://'))throw new Error('A secure connection is required.');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),22000);
  try{
    const res=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':contentType},body,signal:controller.signal});
    if(!res.ok)throw new Error('Account sharing unavailable or access denied. Sign in and check the group.');
    return res;
  }finally{clearTimeout(timer);}
}

export async function prepareGoogleAuth(redirect:string,challenge:string){
 const data=await request('POST','auth/google/start',undefined,{redirect,challenge});
 if(!data||typeof data!=='object'||!('url' in data)||typeof data.url!=='string'||!data.url.startsWith('https://'))throw Error('Google sign-in unavailable.');
 return data.url;
}
export async function exchangeGoogleAuth(code:string,verifier:string){
 const data=await request('POST','auth/google/exchange',undefined,{code,verifier});
 if(!data||typeof data!=='object'||!('token' in data)||!('email' in data)||typeof data.token!=='string'||!data.token||typeof data.email!=='string')throw Error('Google account could not be verified.');
 const backup=parseBackup(await request('GET','backup',data.token));
 disconnect();
 token=data.token;
 setState({email:data.email,backup,mergeReview:!!backup&&useTripStore.getState().plans.length>0,message:'Google account connected. Your local trips are unchanged.'});
}
