import { useState } from 'react';
import { View, Linking } from 'react-native';
import { apiGet } from '@/services/api';
import { forecastSchema, outdoorCategory, outdoorRisk, recap, type Forecast } from '@/services/smartTrip';
import { segmentsFor } from '@/services/journey';
import { shareText } from '@/services/shareText';
import { dayStops, type Plan } from '@/store/plan';
import { eachDay } from '@/utils/dateHelpers';
import { openLink } from './TravelEditor';
import { ActionButton } from './ActionButton';
import { Chip, Tap, Txt, ui } from './Wayfinder';

export function WeatherCheck({plan,day}:{plan:Plan;day:number}){
  const destination=segmentsFor(plan.trip).filter(s=>s.day<=day).at(-1)?.to;
  const date=eachDay(plan.trip.startDate,plan.trip.endDate)[day];
  const [result,setResult]=useState<{key:string;data?:Forecast;error?:string}>();
  const [busy,setBusy]=useState(false);
  if(!destination||!date)return null;
  const key=destination.id+'/'+date;
  const data=result?.key===key?result.data:undefined;
  const forecast=data?.days.find(d=>d.date===date);
  const outdoor=dayStops(plan,day).filter(s=>!s.item.visited&&outdoorCategory(s.item.place.category));
  async function check(){
    if(!destination)return;
    setBusy(true);setResult(undefined);
    try{setResult({key,data:await apiGet('/smart/weather',forecastSchema,destination.location)});}
    catch{setResult({key,error:'Forecast unavailable. Try again when connected.'});}
    finally{setBusy(false);}
  }
  return <View style={{gap:5}}>
    <ActionButton secondary label={'Check weather · '+destination.name} loading={busy} onPress={()=>void check()}/>
    {result?.key===key&&result.error&&<Txt kind="bodySm">{result.error}</Txt>}
    {data&&<View style={[ui.card,{padding:12,gap:6}]}>
      <Txt kind="labelMd">{forecast?date+' · '+(forecast.low??'—')+'–'+(forecast.high??'—')+'°C · rain chance '+(forecast.rain===null?'unknown':forecast.rain+'%'):'Outside the available forecast dates.'}</Txt>
      {forecast&&outdoorRisk(forecast)&&<Txt kind="bodySm" style={ui.accent}>Weather may affect outdoor visits{outdoor.length?': '+outdoor.map(s=>s.item.place.name).join(', '):''}. Review conditions and consider indoor alternatives.</Txt>}
      <Txt kind="bodySm">Forecast only, not an official severe-weather warning. Checked {new Date(data.checkedAt).toLocaleString()}.</Txt>
      <Tap onPress={()=>openLink('https://open-meteo.com/')}><Txt kind="labelSm" style={ui.accent}>Weather data: Open-Meteo · CC BY 4.0 ↗</Txt></Tap>
    </View>}
  </View>;
}
export function EmergencyEssentials({plan}:{plan:Plan}){
  const [open,setOpen]=useState(false);
  const [index,setIndex]=useState(0);
  const dest=plan.trip.destinations[index]??plan.trip.destinations[0];
  const maps=(q:string)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q+' near '+dest.location.lat+','+dest.location.lng);
  return <View style={[ui.card,{padding:14,gap:8}]}>
    <Tap onPress={()=>setOpen(!open)} accessibilityState={{expanded:open}}><Txt kind="labelLg">Emergency essentials {open?'−':'+'}</Txt></Tap>
    {open&&<><Txt kind="bodySm">India only: 112 is the nationwide emergency number. For another country, use its official local emergency number.</Txt>
    <Tap onPress={()=>{void Linking.openURL('tel:112').catch(()=>{});}}><Txt kind="labelMd" style={ui.accent}>Open dialer · India 112</Txt></Tap>
    <Tap onPress={()=>openLink('https://www.mha.gov.in/emergency-response-support-system-erss/')}><Txt kind="labelSm" style={ui.accent}>Official India ERSS ↗</Txt></Tap>
    <View style={ui.wrap}>{plan.trip.destinations.map((d,i)=><Chip key={d.id} label={d.name} active={i===index} onPress={()=>setIndex(i)}/>)}</View>
    {dest&&<><ActionButton secondary label="Find nearby hospitals" onPress={()=>openLink(maps('hospital'))}/><ActionButton secondary label="Find nearby police" onPress={()=>openLink(maps('police station'))}/></>}
    <Txt kind="bodySm">Maps require internet. Verify opening hours and call local emergency services for urgent help.</Txt></>}
  </View>;
}
export function TripRecap({plan}:{plan:Plan}){
  const [error,setError]=useState(false);
  if(plan.trip.status!=='completed')return null;
  const report=recap(plan);
  return <View style={[ui.card,{padding:14,gap:8}]}><Txt kind="titleMd">Trip memories</Txt><Txt kind="bodySm">{report.visited.length} of {report.total} places visited</Txt>{report.visited.map(i=><Txt key={i.id} kind="bodySm">• {i.place.name}</Txt>)}<ActionButton secondary label="Share visited places" onPress={()=>{void shareText(report.text).catch(()=>setError(true));}}/>{error&&<Txt kind="bodySm">Could not share recap.</Txt>}</View>;
}
