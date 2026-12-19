import { useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTripStore } from '@/store/tripStore';
import { TripContext } from '@/components/TripContext';
import { Checklist } from '@/components/TravelKit';
import { Chip, EmptyState, Txt, ui } from '@/components/Wayfinder';
import { ActionButton } from '@/components/ActionButton';
import { shortRange } from '@/utils/dateHelpers';

export default function TripChecklists() {
  const { plans, error } = useTripStore();
  const [id, choose] = useState(plans[0]?.trip.id);
  const plan = plans.find((p) => p.trip.id === id) ?? plans[0];
  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
        {plan ? (
          <>
            <Txt kind="headlineLgMobile">{plan.trip.title}</Txt>
            <Txt kind="bodySm">{shortRange(plan.trip.startDate, plan.trip.endDate)}</Txt>
            {plans.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {plans.map(({ trip }) => (
                  <Chip
                    key={trip.id}
                    active={trip.id === plan.trip.id}
                    label={trip.title}
                    onPress={() => choose(trip.id)}
                  />
                ))}
              </ScrollView>
            )}
            {error && <Txt style={ui.accent}>{error}</Txt>}
            <TripContext.Provider key={plan.trip.id} value={plan}>
              <Checklist />
            </TripContext.Provider>
          </>
        ) : (
          <EmptyState
            title="Your packing list"
            icon="check"
            detail="Start a trip to keep tasks and packing reminders together."
          >
            <ActionButton label="Plan a trip" onPress={() => router.push('/trip/new')} />
          </EmptyState>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
