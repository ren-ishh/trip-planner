import { useState } from 'react';
import type { Item } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { ActionButton } from './ActionButton';
import { Field, Sheet, Txt, ui } from './Wayfinder';

export function VisitEditor({ item, close }: { item: Item; close: () => void }) {
  const [text, setText] = useState(String(item.place.durationMin));
  const { setVisitLength, busy, error } = useTripStore();
  const minutes = Number(text);
  const valid = Number.isInteger(minutes) && minutes >= 10 && minutes <= 1440;
  return (
    <Sheet title={item.place.name} close={close}>
      <Txt kind="labelLg">Visit length in minutes</Txt>
      <Field value={text} onChangeText={setText} keyboardType="number-pad" maxLength={4}
        accessibilityLabel="Visit length" selectTextOnFocus />
      <Txt kind="bodySm" style={!valid && ui.accent}>
        {valid ? 'Your schedule will update around this visit. Stops may move to another day.'
          : 'Choose between 10 and 1,440 minutes.'}
      </Txt>
      {error && <Txt style={ui.accent}>{error}</Txt>}
      <ActionButton label="Update itinerary" disabled={!valid} loading={busy} onPress={async () => {
        if (await setVisitLength(item.tripId, item.id, minutes)) close();
      }} />
    </Sheet>
  );
}
