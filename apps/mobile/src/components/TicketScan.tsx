import { useState } from 'react';
import { View } from 'react-native';
import type { Ticket } from '@/services/journey';
import { recognizeTicket } from '@/services/ticketOcr';
import { ticketFields, type TicketFields } from '@/services/ticketFields';
import { ActionButton } from './ActionButton';
import { Txt, ui } from './Wayfinder';

export function TicketScan({ticket,apply}:{ticket:Ticket;apply?:(fields:TicketFields)=>void}){
 const [busy,setBusy]=useState(false);
 const [fields,setFields]=useState<TicketFields>();
 const [error,setError]=useState('');
 async function scan(){
   setBusy(true);setError('');setFields(undefined);
   try{
    const parsed=ticketFields(await recognizeTicket(ticket));
    if(!Object.values(parsed).some(Boolean)){setError('No clear labeled fields found. Enter details manually.');return;}
    setFields(parsed);
   }catch(e){setError(e instanceof Error?e.message:'Could not read ticket.');}
   finally{setBusy(false);}
 }
 return <View style={{gap:6}}>
   <ActionButton secondary label="Scan ticket privately" loading={busy} onPress={()=>void scan()}/>
   <Txt kind="bodySm">Reads English/Latin text on this device; PDF first page only. Always verify against the original.</Txt>
   {!!error&&<Txt kind="bodySm" style={ui.accent}>{error}</Txt>}
   {fields&&<View style={[ui.card,{gap:6,padding:10}]}>
    {Object.entries(fields).filter(([,v])=>v).map(([k,v])=><Txt key={k} kind="bodySm">{k==='checkIn'?'Check-in':k}: {v}</Txt>)}
    {apply&&<ActionButton secondary label="Use detected reference and times" onPress={()=>apply(fields)}/>}
    <Txt kind="bodySm">Nothing is saved automatically. Seat and check-in remain reference information.</Txt>
   </View>}
 </View>;
}
