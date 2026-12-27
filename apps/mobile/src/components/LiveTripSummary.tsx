import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { liveTrip } from '@/services/liveTrip';
import { todayStr } from '@/utils/dateHelpers';
import { clock } from '@/services/journey';
import { useTripStore } from '@/store/tripStore';
import type { Plan } from '@/store/plan';
import { Txt,Tap,ui } from './Wayfinder';
import { colors as c } from '@/theme/tokens';

export function LiveTripSummary({plan}:{plan:Plan}){
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{if(plan.trip.status!=='active')return;const t=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(t);},[plan.trip.status]);
  const toggle=useTripStore(s=>s.toggle);
  if(plan.trip.status!=='active')return null;
  const current=liveTrip(plan,todayStr(),now.getHours()*60+now.getMinutes());
  const time=(v:number|string)=>typeof v==='string'?v:clock(v);
  return <View style={[ui.card,{padding:14,gap:7,backgroundColor:c.successTint}]}>
    <Txt kind="labelSm" style={ui.sage}>{current.inTrip?'TODAY · DAY '+(current.day+1):'LIVE TRIP'}</Txt>
    <Txt kind="labelLg">{current.next?'Next up · '+current.next.title:current.inTrip?'No remaining timed visits today':'Outside your planned trip dates'}</Txt>
    {current.next&&<Txt kind="bodySm">{time(current.next.time)}{current.next.kind==='visit'&&current.next.late?' · Planned time has passed; check opening hours.':''}</Txt>}
    <Txt kind="labelMd">{current.doneToday}/{current.today} today · {current.done}/{current.total} scheduled visits complete</Txt>
    <View style={{height:5,borderRadius:5,backgroundColor:c.stoneTrack}}><View style={{height:5,borderRadius:5,backgroundColor:c.success,width:(current.total?current.done/current.total*100:0)+'%'}} /></View>
    <View style={ui.between}>
      <Tap onPress={()=>router.navigate({pathname:'/trip/[id]/timeline',params:{id:plan.trip.id,day:String(Math.max(0,current.day))}})}><Txt kind="labelMd" style={ui.accent}>Open today</Txt></Tap>
      {current.next?.kind==='visit'&&<Tap onPress={()=>void toggle(plan.trip.id,current.next!.kind==='visit'?current.next!.id:'')}><Txt kind="labelMd" style={ui.sage}>Mark visited</Txt></Tap>}
    </View>
  </View>;
}
