import { TicketScan } from './TicketScan';
import type { TicketFields } from '@/services/ticketFields';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { Alert } from '@/services/dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Ticket } from '@/services/journey';
import { available, discardTickets, importTicket, renderPdf, ticketFile } from '@/services/vault';
import { useTripStore } from '@/store/tripStore';
import { colors } from '@/theme/tokens';
import { usePlan } from './TripContext';
import { Icon, IconButton, Tap, Txt, ui } from './Wayfinder';

export function TicketReader({ ticket, close }: { ticket: Ticket; close: () => void }) {
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [count, setCount] = useState(1);
  const [failed, setFailed] = useState(() => !available(ticket));
  const [uri, setUri] = useState(() => (ticket.ext === 'pdf' ? '' : ticketFile(ticket).uri));
  const size = useWindowDimensions();
  useEffect(() => {
    let open = true;
    if (ticket.ext !== 'pdf') return;
    void renderPdf(ticket, page)
      .then((result) => {
        if (open) {
          setCount(result.count);
          setUri('data:image/jpeg;base64,' + result.data);
        }
      })
      .catch(() => {
        if (open) setFailed(true);
      });
    return () => {
      open = false;
    };
  }, [page, ticket]);
  const scale = zoom ? 2 : 1;
  return (
    <Modal onRequestClose={close} animationType="slide">
      <SafeAreaView style={ui.page}>
        <View style={[ui.between, { paddingHorizontal: 12 }]}>
          <Txt kind="labelLg" numberOfLines={1} style={ui.flex}>
            {ticket.label}
          </Txt>
          <Tap onPress={() => setZoom(!zoom)}>
            <Txt style={ui.accent}>{zoom ? 'Fit' : 'Zoom'}</Txt>
          </Tap>
          <IconButton name="close" label="Close ticket" onPress={close} />
        </View>
        {failed ? (
          <Txt style={{ padding: 24 }}>Can’t open this file. Import the original again.</Txt>
        ) : !uri ? (
          <ActivityIndicator style={ui.flex} />
        ) : (
          <ScrollView
            key={page + String(zoom)}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          >
            <ScrollView horizontal contentContainerStyle={{ alignItems: 'center' }}>
              <Image
                resizeMode="contain"
                source={{ uri }}
                onError={() => setFailed(true)}
                style={{ width: size.width * scale, height: (size.height - 190) * scale }}
              />
            </ScrollView>
          </ScrollView>
        )}
        {count > 1 && (
          <View style={[ui.between, ui.bar]}>
            <IconButton
              name="chevron_left"
              label="Previous page"
              disabled={!page}
              onPress={() => {
                setUri('');
                setPage(page - 1);
              }}
            />
            <Txt>
              Page {page + 1} of {count}
            </Txt>
            <IconButton
              name="chevron_right"
              label="Next page"
              disabled={page + 1 >= count}
              onPress={() => {
                setUri('');
                setPage(page + 1);
              }}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

export function Tickets({ parent, label = 'Trip', applyScan }: { parent?: string; label?: string; applyScan?:(fields:TicketFields)=>void }) {
  const { trip, kit } = usePlan();
  const tickets = (kit?.tickets ?? []).filter((t) => !parent || t.parent === parent);
  const edit = useTripStore((s) => s.editKit);
  const [active, setActive] = useState<Ticket>();
  const [busy, setBusy] = useState(false);
  const [scan,setScan]=useState<Ticket>();
  async function attach() {
    setBusy(true);
    try {
      const t = await importTicket(parent ?? 'trip', label);
      if (t && !(await edit(trip.id, (k) => ({ ...k, tickets: [...k.tickets, t] }))))
        discardTickets([t]);
    } catch (err) {
      Alert.alert('Couldn’t import ticket', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }
  function remove(t: Ticket) {
    Alert.alert('Delete this private copy?', 'The original file stays where you picked it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (
            await edit(trip.id, (k) => ({ ...k, tickets: k.tickets.filter((f) => f.id !== t.id) }))
          ) {
            try {
              discardTickets([t]);
            } catch {
              Alert.alert('Could not remove the private file.');
            }
          }
        },
      },
    ]);
  }
  return (
    <View style={ui.line}>
      {tickets.map((t) => (
        <View key={t.id} style={ui.between}>
          <Tap style={[ui.flex, { paddingVertical: 10, gap: 4 }]} onPress={() => setActive(t)}>
            <Txt kind="labelLg">
              {t.label} · {t.ext.toUpperCase()}
            </Txt>
            <Txt kind="labelSm" numberOfLines={1}>
              {available(t) ? t.name : 'File missing'}
            </Txt>
          </Tap>
          {applyScan&&<Tap onPress={()=>setScan(scan?.id===t.id?undefined:t)}><Txt kind="labelSm" style={ui.accent}>Scan</Txt></Tap>}
          <IconButton plain name="delete" label="Delete ticket" onPress={() => remove(t)} />
        </View>
      ))}
      <Tap style={[ui.row, { justifyContent: 'flex-start' }]} onPress={attach} disabled={busy}>
        <Icon name="add" size={18} color={colors.accentText} />
        <Txt kind="labelMd" style={ui.accent}>
          {busy ? 'Copying…' : 'Attach private ticket'}
        </Txt>
      </Tap>
      {scan&&tickets.some(t=>t.id===scan.id)&&<TicketScan key={scan.id} ticket={scan} apply={applyScan}/>}
      {active && <TicketReader ticket={active} close={() => setActive(undefined)} />}
    </View>
  );
}
