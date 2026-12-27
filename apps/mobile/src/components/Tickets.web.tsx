import { TicketScan } from './TicketScan';
import type { TicketFields } from '@/services/ticketFields';
import { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import type { Ticket } from '@/services/journey';
import { deleteBrowserTicket, getBrowserTicket, importBrowserTicket } from '@/services/browserVault';
import { useTripStore } from '@/store/tripStore';
import { usePlan } from './TripContext';
import { IconButton, Tap, Txt, ui } from './Wayfinder';

export function TicketReader({ ticket, close }: { ticket: Ticket; close: () => void }) {
  const [view, setView] = useState<{ ticketId: string; uri?: string; error?: boolean }>();
  const uri = view?.ticketId === ticket.id ? view.uri : undefined;
  const error = view?.ticketId === ticket.id && view.error;
  useEffect(() => {
    let alive = true;
    let objectUrl: string | undefined;
    void getBrowserTicket(ticket).then((blob) => {
      if (!alive) return;
      if (!blob) return setView({ ticketId: ticket.id, error: true });
      objectUrl = URL.createObjectURL(blob);
      setView({ ticketId: ticket.id, uri: objectUrl });
    }).catch(() => { if (alive) setView({ ticketId: ticket.id, error: true }); });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ticket]);
  return (
    <Modal onRequestClose={close}>
      <View style={[ui.page, { padding: 12, gap: 10 }]}>
        <View style={ui.between}>
          <Txt kind="labelLg" numberOfLines={1} style={ui.flex}>{ticket.label}</Txt>
          <IconButton name="close" label="Close ticket" onPress={close} />
        </View>
        {error ? <Txt>This file isn’t available in this browser. Import the original again.</Txt>
          : !uri ? <Txt>Opening private copy…</Txt>
          : <>
            {ticket.ext === 'pdf'
              ? <iframe title="Private ticket PDF" src={uri} sandbox="" style={{ width: '100%', flex: 1, minHeight: 250, border: 0 }} />
              : <img src={uri} alt={ticket.label} onError={() => setView({ ticketId: ticket.id, error: true })} style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain' }} />}
            <a href={uri} download={'wayfinder-ticket.' + ticket.ext}>Download private copy</a>
            {ticket.ext === 'pdf' && <Txt kind="labelSm">If the browser can’t preview this PDF, download a copy to open it.</Txt>}
          </>}
      </View>
    </Modal>
  );
}

export function Tickets({ parent, label = 'Trip', applyScan }: { parent?: string; label?: string; applyScan?:(fields:TicketFields)=>void }) {
  const { trip, kit } = usePlan();
  const tickets = (kit?.tickets ?? []).filter((t) => !parent || t.parent === parent);
  const edit = useTripStore((s) => s.editKit);
  const file = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<Ticket>();
  const [scan,setScan]=useState<Ticket>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [dragging,setDragging] = useState(false);
  const [message, setMessage] = useState('');
  async function attach(input?: File) {
    if (!input || writing.current) return;
    writing.current=true;
    setBusy(true);
    setMessage('');
    let ticket: Ticket | undefined;
    try {
      ticket = await importBrowserTicket(input, parent ?? 'trip', label);
      const saved = ticket;
      if (!(await edit(trip.id, (k) => ({ ...k, tickets: [...k.tickets, saved] })))) throw Error('Couldn’t attach this file.');
    } catch (error) {
      if (ticket) await deleteBrowserTicket(ticket).catch(() => {});
      setMessage(error instanceof Error ? error.message : 'Private browser storage is unavailable.');
    } finally {
      writing.current=false;setBusy(false);
    }
  }
  async function remove(ticket: Ticket) {
    if (busy || !window.confirm('Delete this private copy? The original file is not changed.')) return;
    setBusy(true);
    setMessage('');
    try {
      await deleteBrowserTicket(ticket);
      if (!(await edit(trip.id, (k) => ({ ...k, tickets: k.tickets.filter((t) => t.id !== ticket.id) })))) {
        setMessage('The private file was deleted, but the trip still lists it. Try deleting the entry again.');
      }
    } catch {
      setMessage('Couldn’t delete this private copy.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={ui.line}>
      {tickets.map((ticket) => (
        <View key={ticket.id} style={ui.between}>
          <Tap style={[ui.flex, { paddingVertical: 10 }]} onPress={() => setActive(ticket)}>
            <Txt kind="labelLg">{ticket.label} · {ticket.ext.toUpperCase()}</Txt>
            <Txt kind="labelSm" numberOfLines={1}>{ticket.name}</Txt>
          </Tap>
          {applyScan&&<Tap onPress={()=>setScan(scan?.id===ticket.id?undefined:ticket)}><Txt kind="labelSm" style={ui.accent}>Scan</Txt></Tap>}
          <IconButton plain name="delete" label="Delete ticket" onPress={() => void remove(ticket)} />
        </View>
      ))}
      <input ref={file} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        hidden onChange={(event) => {
          const input = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          void attach(input);
        }} />
      <div tabIndex={0} aria-label="Drop or paste private ticket" onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);const f=e.dataTransfer.files[0];if(f)void attach(f);}}
        onPaste={e=>{const typed=e.clipboardData.files[0];const item=Array.from(e.clipboardData.items).find(i=>i.kind==='file');const f=typed??item?.getAsFile();if(f){e.preventDefault();void attach(f);}}}
        style={{border:dragging?'1px solid #a94425':'1px dashed #ebe7df',borderRadius:12,padding:'4px 10px'}}>
        <Tap onPress={() => file.current?.click()} disabled={busy} accessibilityRole="button">
          <Txt kind="labelMd">{busy ? 'Working…' : 'Attach private ticket'}</Txt>
          <Txt kind="labelSm">Choose a file, drop it here or paste a screenshot.</Txt>
        </Tap>
      </div>
      <Txt kind="labelSm">PDF, JPG or PNG up to 15 MB. This copy stays in this browser.</Txt>
      {!!message && <Txt accessibilityLiveRegion="polite">{message}</Txt>}
      {scan&&tickets.some(t=>t.id===scan.id)&&<TicketScan key={scan.id} ticket={scan} apply={applyScan}/>}
      {active && <TicketReader ticket={active} close={() => setActive(undefined)} />}
    </View>
  );
}
