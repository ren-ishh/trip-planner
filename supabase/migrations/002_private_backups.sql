-- Only the backup table is exposed to clients. Normalized trip records,
-- membership, private files and provider caches stay closed until used.
do $$
declare rel text;
begin
  foreach rel in array array['trips', 'trip_destinations', 'transport_legs',
    'trip_stays', 'itinerary_items', 'booking_attachments', 'trip_members',
    'trip_checklists', 'places_cache', 'static_train_schedules']
  loop
    execute format('alter table public.%I enable row level security', rel);
    execute format('revoke all on public.%I from public, anon, authenticated', rel);
  end loop;
end $$;

-- One explicit snapshot per signed-in account, separate from device guest IDs.
create table public.trip_backups (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  plans jsonb not null check (jsonb_typeof(plans) = 'array'
    and jsonb_array_length(plans) between 1 and 100 and octet_length(plans::text) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.trip_backups enable row level security;
revoke all on public.trip_backups from public, anon, authenticated;
grant select, delete, insert (plans), update (plans) on public.trip_backups to authenticated;
create policy own_backup on public.trip_backups for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create function public.stamp_backup() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger stamp_backup before update on public.trip_backups
  for each row execute function public.stamp_backup();
