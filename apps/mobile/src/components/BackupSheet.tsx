import { useState } from 'react';
import { Alert } from 'react-native';
import { ApiError, ItineraryItem, Trip } from '@trip/shared';
import { buildUrl } from '@/services/api';
import { parsePlace, summarySchema, type Plan } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { ActionButton } from './ActionButton';
import { Field, Sheet, Txt, ui } from './Wayfinder';

const itemFields = ItineraryItem.omit({ place: true });
type Backup = { plans: Plan[]; date: string };

function parseBackup(value: unknown): Backup | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || !('plans' in value) || !Array.isArray(value.plans)
    || !('updated_at' in value) || typeof value.updated_at !== 'string') throw Error();
  return {
    date: new Date(value.updated_at).toLocaleString(),
    plans: value.plans.map((plan) => {
      const trip = Trip.parse(plan.trip);
      if (!Array.isArray(plan.items)) throw Error();
      const items = plan.items.map((i: Record<string, unknown>) => {
        const item = itemFields.parse(i);
        if (item.tripId !== trip.id || !trip.destinations.some(d => d.id === item.destinationId)) throw Error();
        return { ...item, place: parsePlace(i.place) };
      });
      return { trip, items, summary: summarySchema.nullable().parse(plan.summary) };
    }),
  };
}

class CloudError extends Error {}

async function request(method: string, path: string, token?: string, body?: unknown): Promise<unknown> {
  const url = buildUrl('/cloud/' + path);
  if (!url.startsWith('https://')) throw new CloudError('Cloud backup requires a secure API connection.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      method, signal: controller.signal, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    });
    const data: unknown = await response.json();
    if (!response.ok) throw new CloudError(ApiError.parse(data).error.message);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function BackupSheet({ close }: { close: () => void }) {
  const { plans, restoreCopy, busy } = useTripStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [backup, setBackup] = useState<Backup | null>(null);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const disabled = busy || working;

  async function run(action: () => Promise<void>) {
    if (disabled) return;
    setWorking(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof CloudError ? e.message : 'Could not complete the request. Check your connection and try again.');
    } finally {
      setWorking(false);
    }
  }
  function auth(action: 'signup' | 'login') {
    void run(async () => {
      const result = await request('POST', 'auth/' + action, undefined, { email: email.trim(), password });
      if (!result || typeof result !== 'object' || !('token' in result)) throw Error();
      setPassword('');
      if (result.token === null) {
        setMessage('Confirm your email, then come back here and sign in.');
        return;
      }
      if (typeof result.token !== 'string' || !result.token) throw Error();
      setBackup(parseBackup(await request('GET', 'backup', result.token)));
      setToken(result.token);
    });
  }
  function confirm(remove: boolean) {
    Alert.alert(remove ? 'Delete cloud backup?' : backup ? 'Replace your cloud backup?' : 'Back up all trips?',
      remove ? 'Trips on this phone will stay here.' : 'This saves all local trips, places and itinerary details to your account. Any previous backup will be replaced.',
      [{ text: 'Cancel', style: 'cancel' }, {
        text: remove ? 'Delete' : 'Back up', style: remove ? 'destructive' : 'default',
        onPress: () => void run(async () => {
          if (remove) {
            const result = await request('DELETE', 'backup', token);
            if (!result || typeof result !== 'object' || !('deleted' in result) || result.deleted !== true) throw Error();
            setBackup(null);
            setMessage('Cloud backup deleted.');
          } else {
            const saved = parseBackup(await request('PUT', 'backup', token, plans));
            if (!saved) throw Error();
            setBackup(saved);
            setMessage('All trips backed up.');
          }
        }),
      }]);
  }
  return (
    <Sheet title="Cloud backup" close={() => { if (!working) close(); }}>
      {!token ? (
        <>
          <Txt style={ui.muted}>Your trips stay on this phone until you back them up. Sign in to save a copy or restore a trip.</Txt>
          <Txt kind="bodySm" style={ui.muted}>Preview access requires your Supabase team email. Create a separate Trip Planner password.</Txt>
          <Field accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" value={email} onChangeText={setEmail} editable={!working} />
          <Field accessibilityLabel="Password" placeholder="Password · 8 or more characters"
            value={password} secureTextEntry onChangeText={setPassword} editable={!working} />
          <ActionButton label="Sign in" disabled={disabled} onPress={() => auth('login')} />
          <ActionButton label="Create account" secondary disabled={disabled} onPress={() => auth('signup')} />
        </>
      ) : (
        <>
          <Txt kind="labelLg">{email.trim()}</Txt>
          <Txt style={ui.muted}>{backup ? 'Last backup · ' + backup.date : 'No backup yet.'}</Txt>
          <ActionButton label="Back up all trips" disabled={disabled || !plans.length} onPress={() => confirm(false)} />
          {backup && (
            <>
              <Txt kind="titleMd">Restore a copy</Txt>
              <Txt style={ui.muted}>Choose a trip to add a separate copy to My Trips.</Txt>
              {backup.plans.map((plan) => (
                <ActionButton key={plan.trip.id} secondary label={plan.trip.title + ' · ' + plan.trip.startDate}
                  disabled={disabled} onPress={() => void run(async () => {
                    if (!(await restoreCopy(plan))) throw new CloudError('Could not save the copy on this device.');
                    setMessage('Added a copy of ' + plan.trip.title + ' to My Trips.');
                  })} />
              ))}
              <ActionButton secondary label="Delete cloud backup" disabled={disabled} onPress={() => confirm(true)} />
            </>
          )}
          <ActionButton secondary label="Sign out" disabled={working} onPress={close} />
        </>
      )}
      <Txt accessibilityLiveRegion="polite" style={ui.accent}>{working ? 'Working…' : message}</Txt>
      <Txt kind="bodySm" style={ui.muted}>Closing this panel signs you out on this device.</Txt>
    </Sheet>
  );
}
