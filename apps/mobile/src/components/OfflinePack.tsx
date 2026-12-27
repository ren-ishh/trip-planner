import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/services/dialog';
import { shareText } from '@/services/shareText';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { File } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { itineraryText } from '@/services/itinerary';
import type { Ticket } from '@/services/journey';
import { available, discardTickets, renderPdf, ticketFile } from '@/services/vault';
import { useTripStore } from '@/store/tripStore';
import { itineraryHtml } from '@/services/itineraryHtml';
import { ActionButton } from './ActionButton';
import { usePlan } from './TripContext';
import { Txt, ui } from './Wayfinder';

export function OfflinePack() {
  const plan = usePlan();
  const edit = useTripStore((s) => s.editKit);
  const [busy, setBusy] = useState(false);
  const { trip, kit } = plan;
  const files = kit?.tickets.filter((t) => t.parent !== 'pack') ?? [];
  const ready = files.filter(available).length;
  const snapshot = kit?.tickets.find((t) => t.parent === 'pack');
  async function pdf(save: boolean) {
    setBusy(true);
    let target: Ticket | undefined;
    try {
      if (save && ready !== files.length) throw Error('Reattach missing tickets before saving.');
      const html = itineraryHtml(plan, save ? 'private' : 'share');
      const { uri } = await printToFileAsync({ html });
      const temp = new File(uri);
      if (!save) {
        await shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
        return;
      }
      const ticket: Ticket = {
        id: randomUUID(),
        label: 'Offline itinerary',
        parent: 'pack',
        is_private: true,
        name: new Date().toLocaleString(),
        ext: 'pdf',
      };
      target = ticket;
      const file = ticketFile(ticket);
      file.parentDirectory.create({ idempotent: true, intermediates: true });
      await temp.copy(file);
      temp.delete();
      await renderPdf(ticket, 0);
      if (
        !(await edit(trip.id, (k) => ({
          ...k,
          packedAt: new Date().toISOString(),
          tickets: [ticket, ...k.tickets.filter((t) => t.parent !== 'pack')],
        })))
      )
        throw Error();
      target = undefined;
      if (snapshot) discardTickets([snapshot]);
    } catch {
      if (target) discardTickets([target]);
      Alert.alert(
        'Couldn’t prepare the PDF',
        'Check storage and make sure all ticket files are available.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <View style={[ui.card, { padding: 16, gap: 10 }]}>
        <Txt kind="titleMd">Offline pack</Txt>
        <Txt kind="bodySm">
          Your schedule, stop coordinates, notes and checklist are saved on this device. {ready} of{' '}
          {files.length} ticket files available.
        </Txt>
        {snapshot && (
          <Txt kind="labelMd" style={ui.sage}>
            {available(snapshot) ? 'Snapshot · ' + snapshot.name : 'Rebuild your missing snapshot'}
          </Txt>
        )}
        <ActionButton
          icon="download_done"
          label={snapshot ? 'Refresh offline PDF' : 'Save offline PDF'}
          onPress={() => pdf(true)}
          loading={busy}
        />
        <Txt kind="labelSm">
          Refresh after changes. Directions, bookings and live updates need internet.
        </Txt>
      </View>
      <Txt kind="titleMd">Share itinerary</Txt>
      <Txt kind="bodySm">
        Includes dates, journeys, stays and places. Private notes, references, tickets and tasks are
        excluded.
      </Txt>
      <View style={ui.row}>
        <View style={ui.flex}>
          <ActionButton
            secondary
            label="Text"
            icon="share"
            onPress={() =>
              void shareText(itineraryText(plan)).catch(() =>
                Alert.alert('Couldn’t open sharing.'),
              )
            }
          />
        </View>
        <View style={ui.flex}>
          <ActionButton
            secondary
            label="PDF"
            icon="share"
            disabled={busy}
            onPress={() => pdf(false)}
          />
        </View>
      </View>
    </>
  );
}
