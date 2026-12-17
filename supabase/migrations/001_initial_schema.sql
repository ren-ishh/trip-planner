-- Initial trip-planner schema. Row-level security is intentionally deferred to Milestone 2.

-- trips: a user's trip plan and its sharing metadata.
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  origin_name text not null,
  origin_lat double precision not null,
  origin_lng double precision not null,
  start_date date not null,
  end_date date not null,
  pace text not null check (pace in ('relaxed', 'balanced', 'packed')),
  travelers jsonb not null default '{"adults":1,"children":0,"seniors":0}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'confirmed', 'active', 'completed')),
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_date >= start_date),
  check (origin_lat between -90 and 90),
  check (origin_lng between -180 and 180)
);

-- trip_destinations: ordered destinations belonging to a trip.
create table if not exists public.trip_destinations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  position integer not null check (position >= 0),
  nights integer not null default 0 check (nights >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (lat between -90 and 90),
  check (lng between -180 and 180),
  unique (trip_id, position)
);

-- transport_legs: transport between a trip's origin and destinations.
create table if not exists public.transport_legs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_destination_id uuid references public.trip_destinations(id) on delete set null,
  to_destination_id uuid references public.trip_destinations(id) on delete set null,
  mode text not null check (mode in ('own_vehicle', 'train', 'flight', 'bus')),
  departure_at timestamptz,
  arrival_at timestamptz,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (arrival_at is null or departure_at is null or arrival_at >= departure_at)
);

-- trip_stays: accommodation records associated with a trip or destination.
create table if not exists public.trip_stays (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  destination_id uuid references public.trip_destinations(id) on delete set null,
  name text not null,
  address text,
  check_in date,
  check_out date,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (check_out is null or check_in is null or check_out >= check_in)
);

-- itinerary_items: scheduled places for a trip day, including visit status.
create table if not exists public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  destination_id uuid not null references public.trip_destinations(id) on delete cascade,
  day_index integer not null check (day_index >= 0),
  position integer not null check (position >= 0),
  place jsonb not null,
  visited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (trip_id, day_index, position)
);

-- booking_attachments: private-by-default storage references attached to trips or their records.
create table if not exists public.booking_attachments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  is_private boolean not null default true,
  storage_path text not null,
  parent_type text not null check (parent_type in ('trip', 'transport_leg', 'stay', 'itinerary_item')),
  parent_id uuid,
  file_name text,
  content_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- trip_members: users collaborating on a trip and their access role.
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'collaborator', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (trip_id, user_id)
);

-- trip_checklists: checklist entries for trip preparation and completion.
create table if not exists public.trip_checklists (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  is_done boolean not null default false,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- places_cache: provider place payloads cached by a stable request key.
create table if not exists public.places_cache (
  cache_key text primary key,
  provider text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- static_train_schedules: imported static train timetable entries.
create table if not exists public.static_train_schedules (
  id uuid primary key default gen_random_uuid(),
  train_number text not null,
  train_name text not null,
  station_code text not null,
  station_name text not null,
  arrival_time time,
  departure_time time,
  day_offset smallint not null default 0 check (day_offset >= 0),
  sequence integer not null check (sequence >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (train_number, station_code, sequence)
);

create index if not exists trips_owner_updated_idx on public.trips (owner_id, updated_at desc) where deleted_at is null;
create index if not exists trips_share_token_idx on public.trips (share_token) where share_token is not null;
create index if not exists trip_destinations_trip_position_idx on public.trip_destinations (trip_id, position) where deleted_at is null;
create index if not exists transport_legs_trip_idx on public.transport_legs (trip_id) where deleted_at is null;
create index if not exists trip_stays_trip_idx on public.trip_stays (trip_id) where deleted_at is null;
create index if not exists itinerary_items_trip_day_idx on public.itinerary_items (trip_id, day_index, position) where deleted_at is null;
create index if not exists booking_attachments_trip_idx on public.booking_attachments (trip_id) where deleted_at is null;
create index if not exists booking_attachments_parent_idx on public.booking_attachments (parent_type, parent_id) where parent_id is not null and deleted_at is null;
create index if not exists trip_members_user_idx on public.trip_members (user_id, trip_id) where deleted_at is null;
create index if not exists trip_checklists_trip_position_idx on public.trip_checklists (trip_id, position) where deleted_at is null;
create index if not exists places_cache_expiry_idx on public.places_cache (expires_at);
create index if not exists static_train_schedules_station_idx on public.static_train_schedules (station_code, train_number, sequence);
