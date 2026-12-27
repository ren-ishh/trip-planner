import { useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { shareText } from '@/services/shareText';
import { invitation, syncGroup, useGroups } from '@/services/group';
import { ActionButton } from './ActionButton';
import { GroupBudgetCheck } from './GroupBudgetCheck';
import { AccountGroupSharing } from './AccountGroupSharing';
import { ExpenseLedger } from './ExpenseLedger';
import { GroupReadiness } from './GroupReadiness';
import { usePlan } from './TripContext';
import { Txt, ui } from './Wayfinder';

export function GroupPanel({ openBookings, openChecklist }: { openBookings: () => void; openChecklist: () => void }) {
  const { trip, kit, items } = usePlan();
  const { id } = trip;
  const group = useGroups((s) => s[id]);
  const [tasks, setTasks] = useState(false);
  const invite = async (role: 'viewer' | 'collaborator') => {
    try {
      await shareText(trip.title + ' · ' + role + ' link\n' + (await invitation(id, role)));
    } catch {
      Alert.alert('Couldn’t share this link.');
    }
  };
  const revoke = () =>
    Alert.alert(
      'Revoke both links?',
      'Everyone with a link will lose access. Your saved trip stays on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revoke', style: 'destructive', onPress: () => void syncGroup(id, 'revoke') },
      ]
    );
  return (
    <>
      <GroupReadiness openBookings={openBookings} openChecklist={openChecklist} />
      <GroupBudgetCheck
        key={id}
        totalTravelers={trip.travelers.adults + trip.travelers.children + trip.travelers.seniors}
      />
      <ExpenseLedger />
      <Txt kind="headlineMd">Travel together</Txt>
      <Txt kind="bodyMd">
        Anyone with the link can open the plan without an account for 14 days. Keep collaborator
        links within your group.
      </Txt>
      {Platform.OS === 'web' && (
        <Txt kind="bodySm">
          Group link keys stay in this browser profile, not the mobile keychain. Revoke links before clearing site data or using a shared computer.
        </Txt>
      )}
      <View style={[ui.card, { padding: 16, gap: 10 }]}>
        <Txt kind="titleMd">{trip.title}</Txt>
        <Txt kind="bodySm">
          Dates, route, journeys, meal stops, stays and {items.length} place visits. No tickets,
          account details or booking references are attached.
        </Txt>
        {group?.active ? (
          <Txt kind="labelMd" style={ui.sage}>
            {group.includeTasks ? 'Checklist included' : 'Checklist private'}
          </Txt>
        ) : (
          <View style={ui.between}>
            <Txt style={ui.flex}>Include checklist ({kit?.tasks.filter((t) => !t.deviceOnly).length ?? 0})</Txt>
            <Switch accessibilityLabel="Include checklist" value={tasks} onValueChange={setTasks} />
          </View>
        )}
        <Txt kind="labelSm">
          Review names and notes for sensitive details. Future changes sync while this trip is open.
        </Txt>
      </View>
      {group?.active && <AccountGroupSharing />}
      {!!group?.message && (
        <Txt kind="bodySm" accessibilityLiveRegion="polite">
          {group.message}
        </Txt>
      )}
      {!group?.active ? (
        <ActionButton
          icon="share"
          label="Create group links"
          loading={group?.busy}
          onPress={() => syncGroup(id, 'create', tasks)}
        />
      ) : (
        <>
          {group.expires && (
            <>
              <Txt kind="labelMd">
                Owner · Links expire {new Date(group.expires).toLocaleDateString()}
              </Txt>
              <ActionButton
                label="Share read-only link"
                icon="share"
                onPress={() => invite('viewer')}
              />
              <ActionButton
                label="Invite a collaborator"
                icon="groups"
                secondary
                onPress={() => invite('collaborator')}
              />
              <Txt kind="bodySm">
                Collaborators can mark visits and shared tasks complete. Only you can change the
                itinerary or revoke links.
              </Txt>
            </>
          )}
          <ActionButton
            label="Sync now"
            secondary
            icon="refresh"
            loading={group.busy}
            onPress={() => syncGroup(id)}
          />
          <ActionButton
            label="Revoke both links"
            secondary
            icon="close"
            disabled={group.busy}
            onPress={revoke}
          />
        </>
      )}
    </>
  );
}
