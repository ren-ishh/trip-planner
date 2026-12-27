import { useState } from 'react';
import { View } from 'react-native';
import { itineraryHtml } from '@/services/itineraryHtml';
import { usePlan } from './TripContext';
import { Tap, Txt, ui } from './Wayfinder';

export function OfflinePack() {
  const plan = usePlan();
  const [purpose, setPurpose] = useState<'private' | 'share'>('private');
  function open(download: boolean) {
    const url = URL.createObjectURL(new Blob([itineraryHtml(plan, purpose)], { type: 'text/html;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    if (download) link.download = 'wayfinder-itinerary.html';
    else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return (
    <View style={[ui.card, { padding: 16, gap: 10 }]}>
      <Txt kind="titleMd">Offline itinerary</Txt>
      <Txt kind="bodySm">
        Download a self-contained HTML file. To save as PDF, open the print view and choose Save as PDF in your browser’s print menu.
      </Txt>
      <label>Itinerary contents{' '}
        <select value={purpose} onChange={(event) => setPurpose(event.target.value === 'share' ? 'share' : 'private')}>
          <option value="private">Private copy: notes, coordinates and checklist</option>
          <option value="share">Shareable copy: only the itinerary</option>
        </select>
      </label>
      <Txt kind="labelSm">Ticket files are not embedded. Keep private copies to yourself.</Txt>
      <Tap accessibilityRole="button" onPress={() => open(true)}><Txt kind="labelLg">Download itinerary HTML</Txt></Tap>
      <Tap accessibilityRole="button" onPress={() => open(false)}><Txt kind="labelLg">Open print view</Txt></Tap>
    </View>
  );
}
