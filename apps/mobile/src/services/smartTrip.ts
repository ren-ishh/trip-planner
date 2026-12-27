import { z } from 'zod';
import type { Plan } from '../store/plan';
export const forecastSchema=z.object({checkedAt:z.string(),days:z.array(z.object({date:z.string(),code:z.number().int().nullable(),high:z.number().nullable(),low:z.number().nullable(),rain:z.number().min(0).max(100).nullable()})).max(7)});
export type Forecast=z.infer<typeof forecastSchema>;
export function outdoorRisk(day:Forecast['days'][number]) {
  return (day.code!==null&&(day.code>=51||day.code===45||day.code===48))||(day.rain!==null&&day.rain>=60);
}
export const outdoorCategory=(category?:string|null)=>/park|garden|beach|trail|hiking|waterfall|viewpoint|nature|outdoor|mountain|picnic/i.test(category??'');
export function socialLink(input:string):{kind:'youtube'|'instagram';id:string}|null{
  try {
    const u=new URL(input.trim());
    if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
    let id:string|null=null;
    if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){
      id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/shorts\/([\w-]+)\/?$/)?.[1]??null;
    }else if(u.hostname==='youtu.be')id=u.pathname.match(/^\/([\w-]+)\/?$/)?.[1]??null;
    else if(['instagram.com','www.instagram.com'].includes(u.hostname)){
      id=u.pathname.match(/^\/(?:p|reel)\/([\w-]{3,64})\/?$/)?.[1]??null;
      return id?{kind:'instagram',id}:null;
    }
    return id&&/^[\w-]{11}$/.test(id)?{kind:'youtube',id}:null;
  }catch{return null;}
}
export function recap(plan:Plan){
  const visited=plan.items.filter(i=>i.visited);
  return {visited,total:plan.items.length,text:['Wayfinder trip recap',plan.trip.destinations.map(d=>d.name).join(' → '),plan.trip.startDate+' – '+plan.trip.endDate,visited.length+' of '+plan.items.length+' places visited',...visited.map(i=>'• '+i.place.name)].join('\n')};
}
