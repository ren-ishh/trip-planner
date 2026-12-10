import { z } from "zod";

export const Pace = z.enum(["relaxed", "balanced", "packed"]);
export const TripStatus = z.enum(["draft", "confirmed", "active", "completed"]);
export const TransportMode = z.enum(["own_vehicle", "train", "flight", "bus"]);
export const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const LatLng = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const Travelers = z.object({
  adults: z.number().int().min(1),
  children: z.number().int().min(0),
  seniors: z.number().int().min(0),
});

export const Destination = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  location: LatLng,
  order: z.number().int().min(0),
  nights: z.number().int().min(0),
});

export const Trip = z.object({
  id: z.string().uuid(),
  ownerId: z.string().uuid(),
  title: z.string().min(1),
  originName: z.string().min(1),
  origin: LatLng,
  destinations: z.array(Destination).min(1),
  startDate: DateStr,
  endDate: DateStr,
  pace: Pace,
  travelers: Travelers,
  status: TripStatus,
  updatedAt: z.string(),
});

export const OpeningPeriod = z.object({
  day: z.number().int().min(0).max(6),
  open: HHMM,
  close: HHMM,
});

export const Place = z.object({
  id: z.string(),
  name: z.string(),
  location: LatLng,
  rating: z.number().min(0).max(5).nullable(),
  ratingCount: z.number().int().nullable(),
  durationMin: z.number().int().min(10),
  openingHours: z.array(OpeningPeriod).nullable(),
  photoRef: z.string().nullable(),
  category: z.string().nullable(),
  source: z.enum(["google", "osm", "fixture"]),
});

export const ItineraryItem = z.object({
  id: z.string().uuid(),
  tripId: z.string().uuid(),
  destinationId: z.string().uuid(),
  dayIndex: z.number().int().min(0),
  position: z.number().int().min(0),
  place: Place,
  visited: z.boolean(),
  updatedAt: z.string(),
});

export const OptimizePlace = z.object({
  id: z.string(),
  location: LatLng,
  durationMin: z.number().int().min(10),
  openingHours: z.array(OpeningPeriod).nullable(),
});

export const OptimizeInput = z.object({
  places: z.array(OptimizePlace).min(1),
  days: z.number().int().min(1),
  anchor: LatLng,
  firstDayOfWeek: z.number().int().min(0).max(6),
  dayStartMin: z.number().int().default(540),
  dayEndMin: z.number().int().default(1080),
  avgSpeedKmh: z.number().positive().default(30),
});

export const OptimizedDay = z.object({
  dayIndex: z.number().int().min(0),
  placeIds: z.array(z.string()),
  travelMin: z.number(),
});

export const OptimizeResult = z.object({
  days: z.array(OptimizedDay),
  unscheduled: z.array(z.string()),
  unoptimizedTravelMin: z.number(),
  optimizedTravelMin: z.number(),
  savedMin: z.number(),
});

export const PlacesResponse = z.object({
  places: z.array(Place),
  cached: z.boolean(),
});

export const ApiError = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type Trip = z.infer<typeof Trip>;
export type Destination = z.infer<typeof Destination>;
export type Place = z.infer<typeof Place>;
export type ItineraryItem = z.infer<typeof ItineraryItem>;
export type OptimizeInput = z.infer<typeof OptimizeInput>;
export type OptimizeResult = z.infer<typeof OptimizeResult>;
export type PlacesResponse = z.infer<typeof PlacesResponse>;
export type LatLng = z.infer<typeof LatLng>;
