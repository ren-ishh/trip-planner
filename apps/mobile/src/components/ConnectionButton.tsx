import { useTripStore } from '@/store/tripStore';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Modal, Platform, View } from 'react-native';
import { refreshConnection, useConnection } from '@/services/connection';
import { getApiBaseUrl } from '@/services/api';
import { colors } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { Icon, Sheet, Tap, Txt, ui } from './Wayfinder';

export function ConnectionButton({ compact = false }: { compact?: boolean }) {
  const count = useTripStore((s) => s.plans.length);
  const { status, checking, checkedAt } = useConnection();
  const { isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const online = status === 'Online';
  const color = online
    ? colors.success
    : status === 'Checking'
      ? colors.onSurfaceMuted
      : colors.accentText;

  const label = online ? 'Online' : checking || status === 'Checking' ? 'Checking' : 'Retry connection';

  async function update() {
    setBusy(true);
    setMessage('');
    try {
      if (isUpdatePending) {
        await Updates.reloadAsync();
        return;
      }
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        const download = await Updates.fetchUpdateAsync();
        if (download.isNew) {
          setMessage('Update downloaded. Restarting Wayfinder…');
          await Updates.reloadAsync();
        } else {
          setMessage('No new update was downloaded. Close and reopen the app to apply a pending update.');
        }
      } else setMessage('You have the latest update.');
    } catch {
      setMessage('Couldn’t update the app. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  if (Platform.OS === 'web' && compact && online) return null;
  return (
    <>
      <Tap
        accessibilityLabel={label + (isUpdatePending ? ', update ready' : '') + '. Connection and updates'}
        style={[ui.row, { gap: 6 }, compact && { borderRadius: 9999, paddingHorizontal: 10, backgroundColor: online ? colors.successTint : colors.sand }]}
        onPress={() => {
          setOpen(true);
          void refreshConnection();
        }}
      >
        <View style={{ width: 7, height: 7, backgroundColor: color, borderRadius: 4 }} />
        <Txt kind="labelMd" style={{ color }}>
          {compact ? label : status}
          {isUpdatePending && !compact ? ' · Update ready' : ''}
        </Txt>
        {(!compact || isUpdatePending) && <Icon name="chevron_right" size={16} color={color} />}
      </Tap>
      {open && (
        <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Sheet title="Connection & updates" close={() => setOpen(false)}>
            <Txt kind="titleMd" style={{ color }} accessibilityLiveRegion="polite">
              {status}
            </Txt>
            <Txt kind="bodySm">
              {online
                ? 'Wayfinder is connected. Search places in Explore or inside a trip.'
                : checking
                  ? 'Checking the Wayfinder server…'
                  : 'Can’t reach the server. Your saved trips are still available. We’ll retry automatically.'}
            </Txt>
            <Txt kind="labelSm" style={ui.muted}>
              {new URL(getApiBaseUrl()).host}
              {checkedAt && ' · Checked ' + new Date(checkedAt).toLocaleTimeString()}
            </Txt>
            <ActionButton
              label="Test connection"
              secondary
              icon="refresh"
              loading={checking}
              onPress={refreshConnection}
            />
            <View style={[ui.line, { paddingTop: 16, gap: 8 }]}>
              <Txt kind="titleMd">App updates</Txt>
              <Txt kind="bodySm">
                {Updates.channel ?? 'Development'} · {Updates.runtimeVersion ?? 'local'} ·{' '}
                {Updates.updateId?.slice(0, 8) ?? 'Built-in version'}
              </Txt>
              {!!message && !isUpdatePending && <Txt kind="bodySm">{message}</Txt>}
              {isUpdatePending && (
                <Txt kind="bodySm">Ready to restart. Finish any unsaved edits first.</Txt>
              )}
            </View>
            {Platform.OS !== 'web' && Updates.isEnabled ? (
              <ActionButton
                label={isUpdatePending ? 'Restart and apply' : 'Check and apply updates'}
                loading={busy || isChecking || isDownloading}
                onPress={update}
              />
            ) : (
              <Txt kind="bodySm">{Platform.OS === 'web' ? 'Close all Wayfinder tabs and reopen to get the latest web version.' : 'This build doesn’t receive preview updates.'}</Txt>
            )}
            <View style={[ui.line, { paddingTop: 14, gap: 6 }]}>
              <Txt kind="titleMd">Trips on this device · {count}</Txt>
              <Txt kind="bodySm">{Platform.OS === 'web' ? 'Your local trips work offline once the browser shell is cached. In Travel → Vault, download an itinerary or open the print view to save as PDF. Live searches and group updates require a connection.' : 'Your saved trips, visits and checklists work offline. Open Travel → Vault to prepare an offline PDF. Live searches and group updates require a connection.'}</Txt>
            </View>
          </Sheet>
        </Modal>
      )}
    </>
  );
}
