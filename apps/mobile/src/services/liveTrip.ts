import { dayStops, type Plan } from '../store/plan';
import { dayCount, diffDays, addDays } from '../utils/dateHelpers';
import { travelEvents, minute } from './journey';

export function liveTrip(plan:Plan,date:string,minutes:number){
  const count=dayCount(plan.trip.startDate,plan.trip.endDate);
  const day=diffDays(plan.trip.startDate,date);
  const inTrip=day>=0&&day<count;
  const scheduled=Array.from({length:count},(_,i)=>dayStops(plan,i)).flat();
  const today=inTrip?dayStops(plan,day):[];
  const pendingToday=today.filter(s=>!s.item.visited);
  const next=pendingToday.find(s=>s.endMin>=minutes)??pendingToday[0];
  const travel=inTrip?travelEvents(plan,day).filter(e=>!!e.time&&minute(e.time)>=minutes)[0]:undefined;
  const nextEvent=travel&&(!next||minute(travel.time)<=next.startMin)?{kind:'travel' as const,title:travel.title,time:travel.time}:next?{kind:'visit' as const,title:next.item.place.name,time:next.startMin,id:next.id,late:next.endMin<minutes}:undefined;
  return {day,inTrip,date:inTrip?date:addDays(plan.trip.startDate,Math.max(0,Math.min(day,count-1))),today:today.length,doneToday:today.filter(s=>s.item.visited).length,total:scheduled.length,done:scheduled.filter(s=>s.item.visited).length,next:nextEvent};
}
