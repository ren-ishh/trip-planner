import * as Shared from '@trip/shared';
import { optimize } from '@trip/optimizer';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { getCurrentUserId } from '@/services/identity';
import * as db from '@/storage/sqlite';
import { addDays, dayCount, weekdayIndex } from '@/utils/dateHelpers';

export type NewTripDestination = {
  name: string;
  location: Shared.LatLng;
  nights: number;
};

export type NewTripInput = {
  title: string;
  startDate: string;
  pace: Shared.Trip['pace'];
  travelers: Shared.Trip['travelers'];
  destinations: NewTripDestination[];
};

export type OptimizeSummary = {
  savedMin: number;
  optimizedTravelMin: number;
  unoptimizedTravelMin: number;
};

type TripState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  ownerId: string | null;
  trips: Shared.Trip[];
  activeTrip: Shared.Trip | null;
  itinerary: Shared.ItineraryItem[];
  optimizing: boolean;
  lastOptimize: OptimizeSummary | null;

  hydrate: () => Promise<void>;
  selectTrip: (tripId: string | null) => Promise<void>;
  createTrip: (input: NewTripInput) => Promise<Shared.Trip>;
  deleteTrip: (tripId: string) => Promise<void>;
  addPlace: (place: Shared.Place, destinationId?: string) => Promise<boolean>;
  removeItem: (itemId: string) => Promise<void>;
  toggleVisited: (itemId: string) => Promise<void>;
  optimizeItinerary: () => Promise<OptimizeSummary | null>;
  dismissError: () => void;
};

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

function totalNights(destinations: NewTripDestination[]): number {
  return destinations.reduce((sum, destination) => sum + Math.max(0, destination.nights), 0);
}

export const useTripStore = create<TripState>((set, get) => ({
  status: 'idle',
  error: null,
  ownerId: null,
  trips: [],
  activeTrip: null,
  itinerary: [],
  optimizing: false,
  lastOptimize: null,

  hydrate: async () => {
    if (get().status === 'loading' || get().status === 'ready') return;
    set({ status: 'loading', error: null });

    try {
      const ownerId = await getCurrentUserId();
      const trips = await db.listTrips(ownerId);
      const activeTrip = trips[0] ?? null;
      const itinerary = activeTrip ? await db.listItinerary(activeTrip.id) : [];

      set({
        ownerId,
        trips,
        activeTrip,
        itinerary,
        status: 'ready',
        lastOptimize: null,
      });
    } catch (error) {
      set({ status: 'error', error: describeError(error) });
    }
  },

  selectTrip: async (tripId) => {
    if (!tripId) {
      set({ activeTrip: null, itinerary: [], lastOptimize: null });
      return;
    }

    try {
      const trip = get().trips.find((candidate) => candidate.id === tripId) ?? (await db.getTrip(tripId));
      if (!trip) return;

      const itinerary = await db.listItinerary(trip.id);
      set({ activeTrip: trip, itinerary, lastOptimize: null, error: null });
    } catch (error) {
      set({ error: describeError(error) });
    }
  },

  createTrip: async (input) => {
    const title = input.title.trim();
    if (!title) throw new Error('Give the trip a name.');

    const destinations = input.destinations
      .map((destination) => ({
        name: destination.name.trim(),
        location: destination.location,
        nights: Math.max(0, Math.round(destination.nights)),
      }))
      .filter((destination) => destination.name.length > 0);

    if (destinations.length === 0) {
      throw new Error('Add at least one destination.');
    }

    const days = Math.max(1, totalNights(destinations));
    const ownerId = get().ownerId ?? (await getCurrentUserId());
    const now = new Date().toISOString();

    const candidate: Shared.Trip = {
      id: Crypto.randomUUID(),
      ownerId,
      title,
      originName: destinations[0].name,
      origin: destinations[0].location,
      destinations: destinations.map((destination, index) => ({
        id: Crypto.randomUUID(),
        name: destination.name,
        location: destination.location,
        order: index,
        nights: destination.nights,
      })),
      startDate: input.startDate,
      endDate: addDays(input.startDate, days - 1),
      pace: input.pace,
      travelers: input.travelers,
      status: 'draft',
      updatedAt: now,
    };

    const parsed = Shared.Trip.safeParse(candidate);
    if (!parsed.success) {
      throw new Error(`The trip is incomplete: ${parsed.error.issues[0]?.message ?? 'invalid data'}.`);
    }

    await db.saveTrip(parsed.data);
    set((state) => ({
      ownerId,
      trips: [parsed.data, ...state.trips.filter((trip) => trip.id !== parsed.data.id)],
      activeTrip: parsed.data,
      itinerary: [],
      lastOptimize: null,
      error: null,
    }));
    return parsed.data;
  },

  deleteTrip: async (tripId) => {
    try {
      await db.deleteTrip(tripId);
      const remaining = get().trips.filter((trip) => trip.id !== tripId);
      const wasActive = get().activeTrip?.id === tripId;
      const nextTrip = wasActive ? (remaining[0] ?? null) : get().activeTrip;
      const itinerary = nextTrip ? await db.listItinerary(nextTrip.id) : [];

      set({
        trips: remaining,
        activeTrip: nextTrip,
        itinerary,
        lastOptimize: null,
        error: null,
      });
    } catch (error) {
      set({ error: describeError(error) });
    }
  },

  addPlace: async (place, destinationId) => {
    const trip = get().activeTrip;
    if (!trip) return false;

    if (get().itinerary.some((item) => item.place.id === place.id)) return false;

    const targetDestinationId = destinationId ?? trip.destinations[0]?.id;
    if (!targetDestinationId) return false;

    const nextPosition = get().itinerary.filter((item) => item.dayIndex === 0).length;
    const item: Shared.ItineraryItem = {
      id: Crypto.randomUUID(),
      tripId: trip.id,
      destinationId: targetDestinationId,
      dayIndex: 0,
      position: nextPosition,
      place,
      visited: false,
      updatedAt: new Date().toISOString(),
    };

    try {
      await db.upsertItineraryItem(item);
      set((state) => ({ itinerary: [...state.itinerary, item], error: null }));
      return true;
    } catch (error) {
      set({ error: describeError(error) });
      return false;
    }
  },

  removeItem: async (itemId) => {
    const removed = get().itinerary.find((item) => item.id === itemId);
    if (!removed) return;

    set((state) => ({ itinerary: state.itinerary.filter((item) => item.id !== itemId) }));
    try {
      await db.deleteItineraryItem(itemId);
    } catch (error) {
      set((state) => ({
        itinerary: [...state.itinerary, removed],
        error: describeError(error),
      }));
    }
  },

  toggleVisited: async (itemId) => {
    const item = get().itinerary.find((candidate) => candidate.id === itemId);
    if (!item) return;

    const visited = !item.visited;
    set((state) => ({
      itinerary: state.itinerary.map((candidate) =>
        candidate.id === itemId ? { ...candidate, visited } : candidate
      ),
    }));

    try {
      await db.setItineraryItemVisited(itemId, visited);
    } catch (error) {
      set((state) => ({
        itinerary: state.itinerary.map((candidate) =>
          candidate.id === itemId ? { ...candidate, visited: item.visited } : candidate
        ),
        error: describeError(error),
      }));
    }
  },

  optimizeItinerary: async () => {
    const { activeTrip, itinerary } = get();
    if (!activeTrip || itinerary.length === 0) return null;

    set({ optimizing: true, error: null });

    try {
      const days = dayCount(activeTrip.startDate, activeTrip.endDate);
      const input = Shared.OptimizeInput.parse({
        places: itinerary.map((item) => ({
          id: item.place.id,
          location: item.place.location,
          durationMin: item.place.durationMin,
          openingHours: item.place.openingHours,
        })),
        days,
        anchor: activeTrip.destinations[0]?.location ?? activeTrip.origin,
        firstDayOfWeek: weekdayIndex(activeTrip.startDate),
      });

      const result = Shared.OptimizeResult.parse(optimize(input));
      const byPlaceId = new Map(itinerary.map((item) => [item.place.id, item]));
      const now = new Date().toISOString();
      const scheduled: Shared.ItineraryItem[] = [];
      const scheduledIds = new Set<string>();

      for (const day of result.days) {
        day.placeIds.forEach((placeId, position) => {
          const item = byPlaceId.get(placeId);
          if (!item || scheduledIds.has(placeId)) return;
          scheduledIds.add(placeId);
          scheduled.push({ ...item, dayIndex: day.dayIndex, position, updatedAt: now });
        });
      }

      // Anything the optimizer could not fit is parked one "day" past the end
      // of the trip so it stays visible without pretending it is scheduled.
      const unscheduled = itinerary
        .filter((item) => !scheduledIds.has(item.place.id))
        .map((item, position) => ({ ...item, dayIndex: days, position, updatedAt: now }));

      const nextItinerary = [...scheduled, ...unscheduled];
      await db.replaceItinerary(activeTrip.id, nextItinerary);

      const summary: OptimizeSummary = {
        savedMin: result.savedMin,
        optimizedTravelMin: result.optimizedTravelMin,
        unoptimizedTravelMin: result.unoptimizedTravelMin,
      };

      set({ itinerary: nextItinerary, lastOptimize: summary, optimizing: false });
      return summary;
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'not implemented'
          ? 'Route optimization is not available in this build yet.'
          : describeError(error);
      set({ optimizing: false, error: message });
      return null;
    }
  },

  dismissError: () => set({ error: null }),
}));
