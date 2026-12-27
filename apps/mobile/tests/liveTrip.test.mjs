import {expect,test} from 'vitest';
import { liveTrip } from '../src/services/liveTrip';
import { optimizePlan } from '../src/store/plan';
import { randomUUID } from 'node:crypto';
test('today and next-up skip completed stops and distinguish outside dates',()=>{
 const d={id:randomUUID(),name:'City',location:{lat:1,lng:1},nights:1,order:0};
 const trip={id:randomUUID(),ownerId:randomUUID(),title:'Trip',originName:'Origin',origin:{lat:1,lng:1},destinations:[d],startDate:'2026-12-28',endDate:'2026-12-29',status:'active',pace:'balanced',travelers:{adults:1,children:0,seniors:0},updatedAt:'now'};
 const place={id:'test',name:'Visit',location:d.location,durationMin:60,openingHours:null,rating:null,ratingCount:null,photoRef:null,category:null,source:'custom'};
 const item={id:randomUUID(),tripId:trip.id,destinationId:d.id,dayIndex:0,position:0,visited:false,updatedAt:'now',place};
 const plan=optimizePlan({trip,items:[item],summary:null});
 const day=plan.items[0].dayIndex?'2026-12-29':'2026-12-28';
 const result=liveTrip(plan,day,600);
 expect(result.next.title).toBe('Visit');
 expect(liveTrip({...plan,items:plan.items.map(i=>({...i,visited:true}))},day,600).next).toBeUndefined();
 expect(liveTrip(plan,'2027-01-01',600).inTrip).toBe(false);
});
