import { useState } from 'react';
import { View } from 'react-native';
import { itineraryHtml } from '@/services/itineraryHtml';
import { ActionButton } from './ActionButton';
import { getBrowserTicket } from '@/services/browserVault';
import { usePlan } from './TripContext';
import { Tap, Txt, ui } from './Wayfinder';

export function OfflinePack() {
  const plan = usePlan();
  const [checking,setChecking]=useState(false);
  const [report,setReport]=useState('');
  const [purpose, setPurpose] = useState<'private' | 'share'>('private');
  async function checkOffline(){
    setChecking(true);setReport('');
    try{
      const tickets=plan.kit?.tickets??[];
      const files=await Promise.all(tickets.map(t=>getBrowserTicket(t).catch(()=>undefined)));
      const names=await caches.keys().catch(()=>[]);
      const shell=await Promise.all(names.filter(n=>n.startsWith('wayfinder-shell-')).map(async n=>(await caches.open(n)).match('/index.html')));
      const count=files.filter(Boolean).length;
      setReport((shell.some(Boolean)?'Offline shell saved. ':'Offline shell not yet verified; reopen online once. ')+count+' of '+tickets.length+' private files readable. Trip data is stored locally; live maps and bookings require a connection.');
    }catch{setReport('Could not verify local storage; try again without clearing browser data.');}
    finally{setChecking(false);}
  }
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
      <ActionButton secondary label="Check offline readiness" loading={checking} onPress={()=>void checkOffline()} />
      {!!report&&<Txt kind="bodySm" accessibilityLiveRegion="polite">{report}</Txt>}
      <Txt kind="labelSm">Ticket files are not embedded. Keep private copies to yourself.</Txt>
      <Tap accessibilityRole="button" onPress={() => open(true)}><Txt kind="labelLg">Download itinerary HTML</Txt></Tap>
      <Tap accessibilityRole="button" onPress={() => open(false)}><Txt kind="labelLg">Open print view</Txt></Tap>
    </View>
  );
}
