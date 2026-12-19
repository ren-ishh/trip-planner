import { useMemo } from 'react';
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
    if (await optimize(plan.trip.id, plan)) {
      close();
      applied?.();
    }
  }
  return (
    <Sheet title="Review route" close={close}>
      {typeof review === 'string' ? (
        <Txt style={ui.accent}>{review}</Txt>
      ) : (
        <>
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
            <Txt>{plan.summary ? 'No visits would move.' : 'No visits fit this schedule.'}</Txt>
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
          {error && <Txt style={ui.accent}>{error}</Txt>}
          <ActionButton
            label={review.changes.length || !plan.summary ? 'Apply route' : 'Keep route'}
            loading={busy}
            onPress={
              review.changes.length || !plan.summary
                ? apply
                : () => {
                    close();
                    applied?.();
                  }
            }
          />
        </>
      )}
    </Sheet>
  );
}
