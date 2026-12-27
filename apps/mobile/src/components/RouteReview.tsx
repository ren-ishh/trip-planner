import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import { fmtMin } from '@trip/optimizer';
import { dayStops, optimizePlan, PlanningConflict, type Plan } from '@/store/plan';
import { useTripStore } from '@/store/tripStore';
import { eachDay, shortDate } from '@/utils/dateHelpers';
import { ActionButton } from './ActionButton';
import { Sheet, Txt, ui } from './Wayfinder';

function visits(plan: Plan) {
  const result = new Map<string, string>();
  eachDay(plan.trip.startDate, plan.trip.endDate).forEach((date, day) => {
    for (const step of dayStops(plan, day))
      result.set(step.id, shortDate(date) + ' · ' + fmtMin(step.startMin));
  });
  return result;
}

export function RouteReview({
  plan,
  close,
  applied,
}: {
  plan: Plan;
  close: () => void;
  applied?: () => void;
}) {
  const { optimize, busy, error } = useTripStore();
  const applying = useRef(false);
  const review = useMemo(() => {
    try {
      const next = optimizePlan(plan);
      const before = visits(plan);
      const after = visits(next);
      const ordered = [...next.items].sort(
        (a, b) => a.dayIndex - b.dayIndex || a.position - b.position,
      );
      const changes = ordered.filter((item) => before.get(item.id) !== after.get(item.id));
      return {
        summary: next.summary!,
        before,
        after,
        changes,
        missing: ordered.filter((item) => !after.has(item.id)),
      };
    } catch (e) {
      return e instanceof PlanningConflict
        ? e.message
        : 'Could not calculate a route. Review your places and travel times.';
    }
  }, [plan]);
  async function apply() {
    if (applying.current || busy) return;
    applying.current = true;
    try {
      if (await optimize(plan.trip.id, plan)) {
        close();
        applied?.();
      }
    } finally { applying.current = false; }
  }
  const valid = typeof review !== 'string';
  const empty = valid && review.after.size === 0 && !plan.summary;
  const changed = valid && (review.changes.length > 0 || !plan.summary);
  const footer = valid && !empty ? (
    <>
      {error && <Txt style={ui.accent} accessibilityLiveRegion="polite">{error}</Txt>}
      <ActionButton
        label={changed ? 'Apply route' : 'Keep route'}
        loading={busy}
        icon="check"
        onPress={changed ? apply : () => { close(); applied?.(); }}
      />
      <Txt kind="bodySm" style={{ textAlign: 'center' }}>Your day-by-day itinerary is next.</Txt>
    </>
  ) : (
    <ActionButton secondary label="Back to places" onPress={close} />
  );
  return (
    <Sheet title="Review route" close={close} fullHeight footer={footer}>
      {typeof review === 'string' ? (
        <Txt style={ui.accent}>{review}</Txt>
      ) : (
        <>
          <Txt kind="labelLg">{review.after.size} of {plan.items.length} places fit the itinerary</Txt>
          <Txt kind="titleMd" style={ui.sage}>
            {Math.round(review.summary.unoptimizedTravelMin)} →{' '}
            {Math.round(review.summary.optimizedTravelMin)} min travel
          </Txt>
          <Txt kind="bodySm">
            Estimated travel for the same stops in selection order and planned order. Pinned times
            stay fixed.
          </Txt>
          {!!review.missing.length && (
            <Txt style={ui.accent}>
              Outside the schedule · {review.missing.map((item) => item.place.name).join(', ')}
            </Txt>
          )}
          {!review.changes.length && (
            <Txt>{plan.summary ? 'No visits would move.' : 'No visits fit this schedule. Extend the trip dates, change the pace, or choose shorter visits. Your selected places are still saved.'}</Txt>
          )}
          {review.changes.map((item) => (
            <View key={item.id} style={[ui.line, { paddingTop: 10, gap: 4 }]}>
              <Txt kind="labelLg">{item.place.name}</Txt>
              <Txt kind="bodySm">
                {review.before.get(item.id) ?? 'Unscheduled'} →{' '}
                {review.after.get(item.id) ?? 'Unscheduled'}
              </Txt>
            </View>
          ))}
        </>
      )}
    </Sheet>
  );
}
