import { router } from 'expo-router';
import { View } from 'react-native';
import { groupReadiness } from '@/services/groupReadiness';
import { colors } from '@/theme/tokens';
import { pluralize } from '@/utils/dateHelpers';
import { usePlan } from './TripContext';
import { Icon, Tap, Txt, ui } from './Wayfinder';

function Row({ title, detail, needsReview, onPress }: {
  title: string;
  detail: string;
  needsReview: boolean;
  onPress: () => void;
}) {
  return (
    <Tap onPress={onPress} style={[ui.row, ui.line, { paddingVertical: 12 }]}>
      <Icon name={needsReview ? 'info' : 'check'} color={needsReview ? colors.accentText : colors.success} />
      <View style={[ui.flex, { gap: 3 }]}>
        <Txt kind="labelLg">{title}</Txt>
        <Txt kind="bodySm">{detail}</Txt>
      </View>
      <Icon name="chevron_right" size={18} />
    </Tap>
  );
}

export function GroupReadiness({ openBookings, openChecklist }: {
  openBookings: () => void;
  openChecklist: () => void;
}) {
  const plan = usePlan();
  const { visits, transport, stays, bookings, checklist } = groupReadiness(plan);
  const { id } = plan.trip;
  const routeNeedsReview = !visits.selected || !!visits.unscheduled;
  const transportIssues = [
    transport.missing ? pluralize(transport.missing, 'journey') + ' without transport' : '',
    transport.arrivalUnknown ? pluralize(transport.arrivalUnknown, 'arrival time') + ' missing' : '',
    transport.confirmationMissing ? pluralize(transport.confirmationMissing, 'confirmation') + ' not recorded' : '',
  ].filter(Boolean);
  const staysIssues = [
    stays.datesUncertain ? pluralize(stays.datesUncertain, 'stay date') + (stays.datesUncertain === 1 ? ' needs' : ' need') + ' journey times' : '',
    stays.missing ? pluralize(stays.missing, 'stay') + ' not selected' : '',
    stays.confirmationMissing ? pluralize(stays.confirmationMissing, 'confirmation') + ' not recorded' : '',
  ].filter(Boolean);
  const bookingIssues = [
    bookings.pending ? bookings.pending + ' pending' : '',
    bookings.stale ? bookings.stale + ' need rechecking' : '',
  ].filter(Boolean);
  return (
    <View style={[ui.card, { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 3, gap: 4 }]}>
      <Txt kind="headlineMd">Before everyone commits</Txt>
      <Txt kind="bodySm">
        Review planning gaps in your saved trip. Nothing is booked or verified automatically.
      </Txt>
      <Row
        title="Places & route"
        detail={visits.selected ? visits.scheduled + ' of ' + visits.selected + ' selected sights scheduled' : 'Choose sights if you want a planned itinerary'}
        needsReview={routeNeedsReview}
        onPress={() => router.navigate({ pathname: visits.selected ? '/trip/[id]/timeline' : '/trip/[id]/places', params: { id } })}
      />
      <Row
        title="Transport"
        detail={transportIssues.join(' · ') || pluralize(transport.total, 'journey plan') + ' recorded'}
        needsReview={!!transportIssues.length}
        onPress={openBookings}
      />
      <Row
        title="Stays"
        detail={staysIssues.join(' · ') || (stays.needed ? pluralize(stays.needed, 'stay confirmation') + ' recorded' : 'No overnight stays needed on saved route')}
        needsReview={!!staysIssues.length}
        onPress={openBookings}
      />
      {!!bookingIssues.length && (
        <Row title="Booking follow-up" detail={bookingIssues.join(' · ')} needsReview onPress={openBookings} />
      )}
      <Row
        title="Group preparation"
        detail={checklist.total ? checklist.done + ' of ' + checklist.total + ' checklist tasks completed' : 'No shared-eligible checklist tasks yet'}
        needsReview={!checklist.total || checklist.done < checklist.total}
        onPress={openChecklist}
      />
      <Txt kind="labelSm" style={{ paddingBottom: 8 }}>
        Check the return journey and real booking terms separately. This review stays on this device.
      </Txt>
    </View>
  );
}
