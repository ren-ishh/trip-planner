import { useEffect, useState, useRef } from 'react';
import { AppState, View } from 'react-native';
import { getSharedPayloads, getResolvedSharedPayloadsAsync, clearSharedPayloads, type SharePayload } from 'expo-sharing';
import { File } from 'expo-file-system';
import { useTripStore } from '@/store/tripStore';
import { discardTickets, importLocalTicket } from '@/services/vault';
import { segmentsFor, type Ticket } from '@/services/journey';
import { ActionButton } from './ActionButton';
import { Chip, Txt, ui } from './Wayfinder';

function readIncoming(){
  try{return getSharedPayloads().filter(p=>(p.shareType==='file'||p.shareType==='image')&&/^(file|content):\/\//.test(p.value));}
  catch{return [];}
}
export function IncomingTicketInbox(){
  const [payload,setPayload]=useState<SharePayload[]>(readIncoming);
  const [tripId,setTripId]=useState<string>();
  const [parent,setParent]=useState('trip');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const locked=useRef(false);
  const {plans,editKit}=useTripStore();
  const plan=plans.find(p=>p.trip.id===tripId);
  useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s==='active'&&!locked.current)setPayload(readIncoming());});return()=>sub.remove();},[]);
  if(!payload.length)return null;
  const choices=plan?[{id:'trip',label:'Trip ticket'},...segmentsFor(plan.trip).flatMap(s=>[
    {id:'leg/'+s.id,label:s.from.name+' → '+s.to.name},
    {id:'stay/'+s.to.id,label:'Stay · '+s.to.name},
  ])]:[];
  async function attach(){
    if(!plan||locked.current)return;
    locked.current=true;setBusy(true);setMessage('');
    const imported:Ticket[]=[];
    let committed=false;
    try{
      const raw=getSharedPayloads();
      if(raw.length!==1||readIncoming().length!==1)throw Error('Share one local PDF or image at a time.');
      // Do not resolve URLs or text: that would trigger unrelated network activity.
      const result=await getResolvedSharedPayloadsAsync();
      const data=result[0];
      if(!data?.contentUri||!/^file:\/\//.test(data.contentUri)||!['file','image'].includes(data.contentType??''))throw Error('Use a local PDF, JPG or PNG.');
      const label=choices.find(c=>c.id===parent)?.label??'Trip ticket';
      imported.push(await importLocalTicket(new File(data.contentUri),parent,label,data.originalName??undefined));
      if(!(await editKit(plan.trip.id,k=>({...k,tickets:[...k.tickets,...imported]}))))throw Error('Could not save this private ticket.');
      committed=true;
      try{clearSharedPayloads();}catch{/* private copy already persisted */}
      setPayload([]);
    }catch(e){if(!committed&&imported.length)discardTickets(imported);setMessage(e instanceof Error?e.message:'Could not import ticket.');}
    finally{locked.current=false;setBusy(false);}
  }
  return <View style={[ui.card,{padding:14,gap:8}]}>
    <Txt kind="titleMd">Incoming private ticket</Txt>
    <Txt kind="bodySm">Choose which trip and booking to attach the shared file to. The original is not changed.</Txt>
    <View style={ui.wrap}>{plans.map(p=><Chip key={p.trip.id} label={p.trip.title} active={p.trip.id===tripId} onPress={()=>{setTripId(p.trip.id);setParent('trip');}} />)}</View>
    {plan&&<View style={ui.wrap}>{choices.map(c=><Chip key={c.id} label={c.label} active={c.id===parent} onPress={()=>setParent(c.id)} />)}</View>}
    {!!message&&<Txt style={ui.accent}>{message}</Txt>}
    <ActionButton label="Save private copy" disabled={!plan||payload.length!==1} loading={busy} onPress={()=>void attach()} />
    <ActionButton secondary label="Dismiss incoming file" disabled={busy} onPress={()=>{try{clearSharedPayloads();}catch{}setPayload([]);}}/>
  </View>;
}
