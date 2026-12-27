import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { moveVisit, dayStops, PlanningConflict, type Item } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { eachDay, shortDate, formatDuration } from '@/utils/dateHelpers';
import { usePlan } from './TripContext';
import { ActionButton } from './ActionButton';
import { ReorderHandle } from './ReorderHandle';
import { Chip, Sheet, Txt, ui } from './Wayfinder';

export function MoveVisit({ item, close }: { item: Item; close: () => void }) {
  const plan = usePlan();
  const { reorderVisit, error, busy } = useTripStore();
  const dates = eachDay(plan.trip.startDate, plan.trip.endDate);
  const [day, setDay] = useState(item.dayIndex);
  const [position, setPosition] = useState(() => dayStops(plan, item.dayIndex).filter(s => s.item.destinationId === item.destinationId).findIndex(s => s.id === item.id));
  const peers = dayStops(plan, day).filter(s => s.item.destinationId === item.destinationId && s.id !== item.id);
  const chosen = Math.max(0, Math.min(position, peers.length));
  const preview = useMemo(() => {
    try { return moveVisit(plan, item.id, day, chosen); }
    catch (e) { return e instanceof PlanningConflict ? e.message : 'Cannot move this visit.'; }
  }, [plan, item.id, day, chosen]);
  const order = peers.map(s => s.item);
  order.splice(chosen, 0, item);
  return <Sheet title={'Move ' + item.place.name} close={close} fullHeight footer={<>
    {typeof preview === 'string' && <Txt style={ui.accent}>{preview}</Txt>}
    {!!error && <Txt style={ui.accent}>{error}</Txt>}
    <ActionButton label="Apply move" loading={busy} disabled={typeof preview === 'string'} onPress={() => void reorderVisit(plan.trip.id,item.id,day,chosen,plan).then(ok => { if (ok) close(); })} />
  </>}>
    <Txt kind="bodySm">Move within the same city. Opening hours, travel windows and pinned entries are checked before a change is saved.</Txt>
    <View style={ui.wrap}>{dates.map((date,index) => <Chip key={date} label={shortDate(date)} active={day === index} onPress={() => {setDay(index);setPosition(0);}} />)}</View>
    <Txt kind="labelLg">Day order</Txt>
    {order.map((i,n) => <View key={i.id} style={[ui.between, ui.line]}>
      <Txt kind="bodyMd" style={[ui.flex,i.id === item.id && ui.accent]}>{n+1}. {i.place.name}</Txt>
      {i.id === item.id && <ReorderHandle label={i.place.name} move={delta => setPosition(p => Math.min(peers.length, Math.max(0,p+delta)))}
        up={chosen > 0 ? () => setPosition(chosen-1) : undefined} down={chosen < peers.length ? () => setPosition(chosen+1) : undefined} />}
    </View>)}
    {typeof preview !== 'string' && <Txt kind="bodySm">New local travel estimate: {formatDuration(preview.summary!.optimizedTravelMin)}. Undo is available after applying.</Txt>}
  </Sheet>;
}
