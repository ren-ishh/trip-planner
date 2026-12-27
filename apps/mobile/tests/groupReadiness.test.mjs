import { describe, expect, it } from 'vitest';
import { groupReadiness } from '../src/services/groupReadiness';
import { blankLeg, emptyKit, segmentsFor } from '../src/services/journey';

const trip = {
  id: 'trip', ownerId: 'owner', title: 'Sample trip',
  originName: 'College', origin: { lat: 31.25, lng: 75.70 },
  destinations: [{id: 'city', name: 'Destination', location: {lat: 30, lng: 75}, nights: 1}],
  startDate: '2026-12-27', endDate: '2026-12-28', pace: 'balanced',
  travelers: { adults: 6, children: 0, seniors: 0 }, status: 'draft', updatedAt: '2026-12-27T00:00:00Z',
};
const base = () => ({ trip, kit: emptyKit(), items: [], summary: null });
const segment = segmentsFor(trip)[0];
const legKey = 'leg/' + segment.id;
const stayKey = 'stay/' + segment.to.id;
const summary = { savedMin: 0, optimizedTravelMin: 0, unoptimizedTravelMin: 0 };

describe('group readiness is a read-only saved-trip review', () => {
  it('never treats an empty plan as ready', () => {
    expect(groupReadiness(base())).toMatchObject({
      visits: {selected:0, scheduled:0, unscheduled:0},
      transport: {total:1, missing:1},
      stays:{needed:0,datesUncertain:1},
      checklist:{total:0,done:0},
    });
  });
  it('counts unscheduled sights and ignores private device-only tasks', () => {
    const plan = base();
    plan.items = [{dayIndex: 0}, {dayIndex: 2}];
    plan.kit.tasks = [{done:true}, {done:false}, {done:false,deviceOnly:true}];
    expect(groupReadiness(plan)).toMatchObject({visits:{selected:2,scheduled:0,unscheduled:2},checklist:{total:2,done:1}});
    expect(groupReadiness({...plan,summary})).toMatchObject({visits:{selected:2,scheduled:1,unscheduled:1}});
  });
  it('does not require a hotel for the only planned night spent in transit', () => {
    const plan=base();
    plan.kit.legs[segment.id] = {...blankLeg(), mode:'train', departure:'22:00', arrival:'06:00'};
    expect(groupReadiness(plan)).toMatchObject({transport:{missing:0,arrivalUnknown:0,confirmationMissing:1},stays:{needed:0,datesUncertain:0}});
  });
  it('requires dates when a transit arrival is missing, without inventing a stay', () => {
    const plan=base();
    plan.kit.legs[segment.id] = {...blankLeg(), mode:'bus'};
    expect(groupReadiness(plan)).toMatchObject({transport:{arrivalUnknown:1,confirmationMissing:1},stays:{needed:0,datesUncertain:1}});
  });
  it('identifies unselected stays and selected-but-unrecorded hotel confirmation', () => {
    const plan=base();
    plan.kit.legs[segment.id] = {...blankLeg(), mode:'own_vehicle',km:10};
    expect(groupReadiness(plan)).toMatchObject({transport:{missing:0,confirmationMissing:0},stays:{needed:1,missing:1}});
    plan.kit.stays[segment.to.id]={name:'Example hotel'};
    expect(groupReadiness(plan)).toMatchObject({stays:{needed:1,missing:0,confirmationMissing:1}});
  });
  it('distinguishes pending, stale and valid current bookings without leaking references', () => {
    const plan=base();
    plan.kit.legs[segment.id] = {...blankLeg(),mode:'bus',arrival:'10:00'};
    plan.kit.stays[segment.to.id] = {name:'Example hotel'};
    plan.kit.bookings={
      [legKey]: {state:'pending',mode:'bus',date:segment.date, reference:'private-example'},
      [stayKey]: {state:'booked', date:'2026-12-26', reference:'private-other'},
      'leg/removed': {state:'booked',date:segment.date},
    };
    const original = JSON.stringify(plan);
    const result = groupReadiness(plan);
    expect(result).toMatchObject({transport:{confirmationMissing:1},stays:{confirmationMissing:1},bookings:{pending:1,stale:2}});
    expect(JSON.stringify(result)).not.toContain('private');
    expect(JSON.stringify(plan)).toBe(original);
    plan.kit.bookings[legKey].state='booked';
    plan.kit.bookings[stayKey].date=segment.date;
    delete plan.kit.bookings['leg/removed'];
    expect(groupReadiness(plan)).toMatchObject({transport:{confirmationMissing:0},stays:{confirmationMissing:0},bookings:{pending:0,stale:0}});
  });
});
