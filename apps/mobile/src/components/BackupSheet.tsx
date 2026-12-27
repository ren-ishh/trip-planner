import { signInGoogle } from '@/services/googleAuth';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { useTripStore } from '@/store/tripStore';
import {
  useCloud,
  signIn,
  saveBackup,
  pauseBackups,
  deleteBackup,
  disconnect,
  mergeAccountCopies,
  keepLocalLibrary,
} from '@/services/cloud';
import { colors } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { Field, Sheet, Txt, ui } from './Wayfinder';

export function BackupSheet({ close }: { close: () => void }) {
  const { plans, restoreCopy, busy } = useTripStore();
  const { email, backup, working, automatic, pending, message, mergeReview } = useCloud();
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [googleBusy,setGoogleBusy]=useState(false);
  const [googleError,setGoogleError]=useState('');
  const disabled = busy || working;

  function auth(action: 'signup' | 'login') {
    void signIn(action, address.trim(), password);
    setPassword('');
  }
  function confirm(action: 'delete' | 'save' | 'auto') {
    const remove = action === 'delete';
    const auto = action === 'auto';
    Alert.alert(
      remove ? 'Delete cloud backup?' : auto ? 'Enable automatic backup?' : 'Back up all trips?',
      remove
        ? 'Trips on this phone will stay here.'
        : 'Trips, places, journeys, stays and eligible tasks will replace your cloud copy. Pins, booking records, tickets, private notes, device-only tasks and group keys stay on this device.' +
            (auto ? ' Further edits and deletions will update that copy while signed in.' : ''),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: remove ? 'Delete' : auto ? 'Enable' : 'Back up',
          style: remove ? 'destructive' : 'default',
          onPress: () => void (remove ? deleteBackup() : saveBackup(auto || automatic)),
        },
      ]
    );
  }
  return (
    <Sheet title="Cloud backup" close={close}>
      {!!(working || pending || message) && (
        <Txt accessibilityLiveRegion="polite" style={ui.accent}>
          {working
            ? 'Connecting…'
            : pending
              ? 'Changes saved on this device. Backup pending.'
              : message}
        </Txt>
      )}
      {!email ? (
        <>
          <Txt style={ui.muted}>Sign in to back up your trips or restore a saved copy.</Txt>
          <ActionButton secondary label="Continue with Google" loading={googleBusy} disabled={disabled} onPress={()=>{setGoogleBusy(true);setGoogleError('');void signInGoogle().catch(e=>setGoogleError(e instanceof Error?e.message:'Google sign-in unavailable.')).finally(()=>setGoogleBusy(false));}} />
          {!!googleError&&<Txt style={ui.accent}>{googleError}</Txt>}
          <Txt kind="bodySm">Or use your own email and a separate Wayfinder password. Local trips stay intact.</Txt>
          <Field
            accessibilityLabel="Email"
            placeholder="Email"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={address}
            onChangeText={setAddress}
            editable={!working}
          />
          <Field
            accessibilityLabel="Password"
            placeholder="Password · 8 or more characters"
            value={password}
            secureTextEntry
            onChangeText={setPassword}
            editable={!working}
          />
          <ActionButton
            label="Sign in"
            disabled={disabled || !address.trim() || password.length < 8}
            onPress={() => auth('login')}
          />
          <ActionButton
            label="Create account"
            secondary
            disabled={disabled || !address.trim() || password.length < 8}
            onPress={() => auth('signup')}
          />
        </>
      ) : (
        <>
          <Txt kind="labelLg">{email}</Txt>
          <Txt style={ui.muted}>
            {backup
              ? 'Last backup · ' + new Date(backup.revision).toLocaleString()
              : 'No backup yet.'}
          </Txt>
          {mergeReview && <View style={[ui.card,{padding:14,gap:8}]}>
            <Txt kind="titleMd">Keep both trip libraries?</Txt>
            <Txt kind="bodySm">This account already has trips. Restore differing account trips as separate copies and skip identical ones, or keep the device library as is. Nothing is overwritten.</Txt>
            <ActionButton label="Merge as separate copies" loading={working} onPress={()=>void mergeAccountCopies()} />
            <ActionButton secondary label="Keep local library" disabled={disabled} onPress={keepLocalLibrary} />
          </View>}
          <View style={ui.between}>
            <Txt kind="labelLg" style={ui.flex}>
              Automatic backup
            </Txt>
            <Switch
              value={automatic}
              disabled={disabled || !plans.length || mergeReview}
              accessibilityLabel="Automatic backup"
              trackColor={{ true: colors.success }}
              onValueChange={(on) => (on ? confirm('auto') : pauseBackups())}
            />
          </View>
          <Txt kind="bodySm">
            Backs up edits while this app is open and signed in. Sign in again after a restart or
            when your session expires.
          </Txt>
          <ActionButton
            label="Back up now"
            disabled={disabled || !plans.length || mergeReview}
            onPress={() => confirm('save')}
          />
          {backup && (
            <>
              <Txt kind="titleMd">Restore a copy</Txt>
              <Txt style={ui.muted}>
                Restored trips are separate copies. Pinned times, booking records, tickets, private notes, device-only tasks and group access stay on the original device.
              </Txt>
              {backup.plans.map((plan) => (
                <ActionButton
                  key={plan.trip.id}
                  secondary
                  label={plan.trip.title + ' · ' + plan.trip.startDate}
                  disabled={disabled}
                  onPress={async () => {
                    if (await restoreCopy(plan)) close();
                    else Alert.alert('Could not save the copy on this device.');
                  }}
                />
              ))}
              <ActionButton
                secondary
                label="Delete cloud backup"
                disabled={disabled}
                onPress={() => confirm('delete')}
              />
            </>
          )}
          <ActionButton
            secondary
            label="Sign out"
            disabled={working}
            onPress={() => {
              disconnect();
              close();
            }}
          />
        </>
      )}
    </Sheet>
  );
}
