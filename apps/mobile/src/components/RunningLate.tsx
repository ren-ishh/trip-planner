import { useMemo,useState } from 'react';
import { View } from 'react-native';
import { dayStops,previewLate,PlanningConflict } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { clock } from '@/services/journey';
import { usePlan } from './TripContext';
import { ActionButton } from './ActionButton';
import { Chip,Field,Sheet,Txt,ui } from './Wayfinder';

export function RunningLate({day,close}:{day:number;close:()=>void}){
 const plan=usePlan();
 const [delay,setDelay]=useState('30');
 const minutes=Number(delay);
 const {applyDelay,busy,error}=useTripStore();
 const proposed=useMemo(()=>{try{return previewLate(plan,day,minutes);}catch(e){return e instanceof PlanningConflict?e.message:'Could not adjust the itinerary.';}},[plan,day,minutes]);
 const before=dayStops(plan,day);
 const after=typeof proposed==='string'?[]:dayStops(proposed.plan,day);
 return <Sheet title="Running late?" close={close} fullHeight footer={<>
  {typeof proposed==='string'&&<Txt style={ui.accent}>{proposed}</Txt>}
  {!!error&&<Txt style={ui.accent}>{error}</Txt>}
  <ActionButton label="Apply adjustment" loading={busy} disabled={typeof proposed==='string'} onPress={()=>void applyDelay(plan.trip.id,day,minutes,plan).then(ok=>{if(ok)close();})}/>
 </>}>
  <Txt kind="bodySm">Delay the next unfinished visit. Pinned times and completed visits stay fixed. Review anything that no longer fits before applying.</Txt>
  <View style={ui.wrap}>{[15,30,60,120].map(m=><Chip key={m} label={m+' min'} active={minutes===m} onPress={()=>setDelay(String(m))}/>)}</View>
  <Field accessibilityLabel="Delay minutes" keyboardType="number-pad" value={delay} onChangeText={setDelay} maxLength={3}/>
  {typeof proposed!=='string'&&<>
    {before.map(stop=>{
      const changed=after.find(s=>s.id===stop.id);
      if(changed&&changed.startMin===stop.startMin)return null;
      return <View key={stop.id} style={[ui.line,{paddingVertical:9,gap:4}]}>
       <Txt kind="labelLg">{stop.item.place.name}</Txt>
       <Txt kind="bodySm" style={!changed&&ui.accent}>{clock(stop.startMin)} → {changed?clock(changed.startMin):'Unscheduled · check closing hours and travel'}</Txt>
      </View>;
    })}
    <Txt kind="bodySm">{proposed.displaced.length?proposed.displaced.length+' visit(s) do not fit today; they remain saved, outside the schedule.':'All remaining visits fit within known time windows. Verify current opening hours.'} Undo is available in this session.</Txt>
  </>}
 </Sheet>;
}
