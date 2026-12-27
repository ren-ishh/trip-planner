import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useCloud } from '@/services/cloud';
import { bindAccountGroup } from '@/services/group';
import { shareText } from '@/services/shareText';
import { Alert } from '@/services/dialog';
import { cleanupRevokedCopies,listAccountGroups,readAccountGroup,joinAccountGroup,inviteAccount,revokeAccountMember,revokePendingInvites,sharePrivateTicket,unshareTicket,downloadSharedTicket,toggleAccountProgress,type AccountDocument,type AccountMembership } from '@/services/accountGroups';
import { readPrivateTicket,previewSharedFile,discardSharedPreview } from '@/services/sharedTicketFiles';
import type { Ticket } from '@/services/journey';
import { usePlan } from './TripContext';
import { BackupSheet } from './BackupSheet';
import { TicketReader } from './Tickets';
import { ActionButton } from './ActionButton';
import { Chip,Field,Tap,Txt,ui } from './Wayfinder';

function useAction(){
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const locked=useRef(false);
 const run=async(action:()=>Promise<void>)=>{
   if(locked.current)return;locked.current=true;setBusy(true);setMessage('');
   try{await action();}catch(e){setMessage(e instanceof Error?e.message:'Account sharing unavailable.');}
   finally{locked.current=false;setBusy(false);}
 };
 return {busy,message,run,setMessage};
}
export function AccountGroupSharing(){const email=useCloud(s=>s.email);return <AccountGroupSharingInner key={email||'guest'} />;}
function AccountGroupSharingInner(){
 const {trip,kit}=usePlan();
 const email=useCloud(s=>s.email);
 const [expanded,setExpanded]=useState(false);
 const [signIn,setSignIn]=useState(false);
 const [gid,setGid]=useState<string>();
 const [doc,setDoc]=useState<AccountDocument>();
 const {busy,message,run,setMessage}=useAction();
 async function refresh(id:string){setDoc(await readAccountGroup(id));}
 function confirmShare(ticket:Ticket){
   if(!gid)return;
   Alert.alert('Share this particular ticket?', 'Only accounts individually invited to this group can read this file. It never appears in public links. Revoking access stops future downloads, not copies already downloaded.',[
     {text:'Cancel',style:'cancel'},
     {text:'Share',onPress:()=>void run(async()=>{await sharePrivateTicket(gid,ticket,await readPrivateTicket(ticket));await refresh(gid);setMessage('Ticket shared with invited accounts.');})},
   ]);
 }
 return <View style={[ui.card,{padding:14,gap:8}]}>
   <Tap style={ui.between} onPress={()=>setExpanded(!expanded)} accessibilityState={{expanded}}><Txt kind="titleMd">Account members & shared tickets</Txt><Txt>{expanded?'−':'+'}</Txt></Tap>
   {expanded&&<>
      <Txt kind="bodySm">Separate from public guest links. Invite one signed-in account per code. Keep files private unless you choose a specific ticket to share.</Txt>
      {!email?<ActionButton secondary label="Sign in to manage account access" onPress={()=>setSignIn(true)}/>:!gid?<ActionButton secondary label="Enable account membership for this group" loading={busy} onPress={()=>void run(async()=>{const id=await bindAccountGroup(trip.id);setGid(id);await refresh(id);})}/>:<>
       <ActionButton secondary label="Invite account collaborator" disabled={busy} onPress={()=>void run(async()=>{const code=await inviteAccount(gid,'collaborator');await shareText('Wayfinder account invitation (one-time, expires in 24 hours)\n'+code);})}/>
       <ActionButton secondary label="Invite account viewer" disabled={busy} onPress={()=>void run(async()=>{const code=await inviteAccount(gid,'viewer');await shareText('Wayfinder account invitation (one-time, expires in 24 hours)\n'+code);})}/>
       <ActionButton secondary label="Refresh members and tickets" loading={busy} onPress={()=>void run(()=>refresh(gid))}/>
       {doc?.members.filter(m=>m.role!=='owner').map(m=><View key={m.uid} style={ui.between}><Txt kind="labelMd" style={ui.flex}>{m.role} · {m.uid.slice(0,8)}</Txt><Tap disabled={busy} onPress={()=>void run(async()=>{await revokeAccountMember(gid,m.uid);await refresh(gid);})}><Txt style={ui.accent}>Revoke</Txt></Tap></View>)}
       <ActionButton secondary label="Cancel unused invitations" disabled={busy} onPress={()=>void run(async()=>{await revokePendingInvites(gid);setMessage('Unused invitations cancelled.');})}/>
       <Txt kind="labelLg">Individual tickets</Txt>
       {(kit?.tickets??[]).filter(t=>t.parent!=='pack').map(t=>{
         const sent=doc?.tickets.find(x=>x.id===t.id);
         return <View key={t.id} style={[ui.between,ui.line]}><View style={ui.flex}><Txt kind="labelMd">{t.label}</Txt><Txt kind="labelSm">{sent?.published?'Shared with invited accounts':sent?'Incomplete share · access private':'Private'}</Txt></View>
          <Tap disabled={busy} onPress={()=>sent?void run(async()=>{await unshareTicket(gid,sent);await refresh(gid);setMessage('Group access revoked.');}):confirmShare(t)}><Txt kind="labelMd" style={ui.accent}>{sent?'Make private':'Share'}</Txt></Tap></View>;
       })}
       {doc?.tickets.filter(t=>!(kit?.tickets??[]).some(local=>local.id===t.id)).map(t=><View key={t.id} style={ui.between}><Txt style={ui.flex}>{t.label}</Txt><Tap onPress={()=>void run(async()=>{await unshareTicket(gid,t);await refresh(gid);})}><Txt style={ui.accent}>Revoke missing copy</Txt></Tap></View>)}
      </>}
      {!!message&&<Txt accessibilityLiveRegion="polite" style={ui.accent}>{message}</Txt>}
   </>}
   {signIn&&<BackupSheet close={()=>setSignIn(false)}/>}
 </View>;
}

export function AccountGroupInbox(){const email=useCloud(s=>s.email);return <AccountGroupInboxInner key={email||'guest'} />;}
function AccountGroupInboxInner(){
 const email=useCloud(s=>s.email);
 const [expanded,expand]=useState(false),[signIn,setSignIn]=useState(false);
 const [code,setCode]=useState(''),[groups,setGroups]=useState<AccountMembership[]>([]),[gid,setGid]=useState<string>(),[doc,setDoc]=useState<AccountDocument>();
 const [preview,setPreview]=useState<Ticket>();
 const {busy,message,run,setMessage}=useAction();
 useEffect(()=>()=>{if(preview)void discardSharedPreview(preview).catch(()=>{});},[preview]);
 async function read(id:string){const result=await readAccountGroup(id);setGid(id);setDoc(result);}
 return <View style={[ui.card,{padding:14,gap:8}]}>
   <Tap style={ui.between} onPress={()=>expand(!expanded)} accessibilityState={{expanded}}><Txt kind="titleMd">Invited account groups</Txt><Txt>{expanded?'−':'+'}</Txt></Tap>
   {expanded&&<>
     <Txt kind="bodySm">Open only groups that invited this signed-in account. Public links cannot access shared PDFs or photos.</Txt>
     {!email?<ActionButton secondary label="Sign in to join a group" onPress={()=>setSignIn(true)}/>:<>
       <Field accessibilityLabel="Account invitation code" placeholder="Paste one-time invitation code" value={code} onChangeText={setCode} autoCorrect={false} autoCapitalize="none" maxLength={101}/>
       <ActionButton label="Join group" disabled={!code.trim()} loading={busy} onPress={()=>void run(async()=>{const id=await joinAccountGroup(code);setCode('');setGroups(await listAccountGroups());await read(id);})}/>
       <ActionButton secondary label="Load my account groups" loading={busy} onPress={()=>void run(async()=>setGroups(await listAccountGroups()))}/>
       <Tap disabled={busy} onPress={()=>Alert.alert('Clean up revoked cloud copies?','Only your own expired or revoked cloud uploads will be deleted. Private originals remain on this device.',[{text:'Cancel',style:'cancel'},{text:'Clean up',style:'destructive',onPress:()=>void run(async()=>{const result=await cleanupRevokedCopies();setMessage(result.removed+' removed; '+result.remaining+' remaining.');})}])}><Txt kind="labelMd" style={ui.accent}>Clean up expired shared files</Txt></Tap>
       <View style={ui.wrap}>{groups.map(g=><Chip key={g.id} label={g.role+' · '+g.id.slice(0,8)} active={gid===g.id} onPress={()=>void run(()=>read(g.id))}/>)}</View>
       {gid&&doc&&<>
         <Txt kind="labelLg">{doc.role} access</Txt>
         <ActionButton secondary label="Refresh shared itinerary" loading={busy} onPress={()=>void run(async()=>{setDoc(undefined);await read(gid);})}/>
         <Txt>{doc.itinerary}</Txt>
         {doc.checks.map(check=><Tap key={check.id} accessibilityRole="checkbox" accessibilityState={{checked:check.done}} disabled={doc.role==='viewer'||busy} onPress={()=>void run(async()=>{await toggleAccountProgress(gid,check.id,!check.done,doc.revision);await read(gid);})}><Txt>{check.done?'✓':'○'} {check.title}</Txt></Tap>)}
         {doc.tickets.filter(t=>t.published).map(t=><Tap key={t.id} disabled={busy} onPress={()=>void run(async()=>{const buffer=await downloadSharedTicket(gid,t);setPreview(await previewSharedFile(t,buffer));})}><Txt kind="labelMd" style={ui.accent}>Open shared {t.label} ({t.ext.toUpperCase()})</Txt></Tap>)}
       </>}
     </>}
     {!!message&&<Txt style={ui.accent} accessibilityLiveRegion="polite">{message}</Txt>}
   </>}
   {signIn&&<BackupSheet close={()=>setSignIn(false)}/>}
   {preview&&<TicketReader ticket={preview} close={()=>{setPreview(undefined);setMessage('Private preview closed. Access is checked each time you open a shared file.');}} />}
 </View>;
}
