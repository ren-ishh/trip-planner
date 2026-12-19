import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import { refreshConnection, useConnection } from '@/services/connection';
import { getApiBaseUrl } from '@/services/api';
import { colors } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { Icon, Sheet, Tap, Txt, ui } from './Wayfinder';

export function ConnectionButton() {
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

  async function update() {
    setBusy(true);
    setMessage('');
    try {
      if (isUpdatePending) await Updates.reloadAsync();
      else if ((await Updates.checkForUpdateAsync()).isAvailable) {
        await Updates.fetchUpdateAsync();
      } else setMessage('You have the latest update.');
    } catch {
      setMessage('Couldn’t update the app. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Tap
        style={[ui.row, { alignSelf: 'flex-start', gap: 6 }]}
        onPress={() => {
          setOpen(true);
          void refreshConnection();
        }}
      >
        <View style={{ width: 7, height: 7, backgroundColor: color, borderRadius: 4 }} />
        <Txt kind="labelMd" style={{ color }}>
          {status}
          {isUpdatePending ? ' · Update ready' : ''}
        </Txt>
        <Icon name="chevron_right" size={16} color={color} />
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
            {Updates.isEnabled ? (
              <ActionButton
                label={isUpdatePending ? 'Restart and apply' : 'Check for updates'}
                loading={busy || isChecking || isDownloading}
                onPress={update}
              />
            ) : (
              <Txt kind="bodySm">This build doesn’t receive preview updates.</Txt>
            )}
          </Sheet>
        </Modal>
      )}
    </>
  );
}
