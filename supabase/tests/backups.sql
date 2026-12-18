begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
insert into public.trip_backups(plans) values ('[{}]');
insert into public.trip_backups(plans) values ('[{"new":true}]')
  on conflict(owner_id) do update set plans = excluded.plans;
do $$ begin
  if (select count(*) from public.trip_backups where plans = '[{"new":true}]') <> 1 then raise exception 'owner read failed'; end if;
end $$;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
do $$ begin
  if exists (select from public.trip_backups) then raise exception 'cross-account read'; end if;
  update public.trip_backups set plans = '[{}]';
  if found then raise exception 'cross-account update'; end if;
  delete from public.trip_backups;
  if found then raise exception 'cross-account delete'; end if;
end $$;
set local role anon;
do $$ begin
  if has_table_privilege('anon','public.trip_backups','select') then raise exception 'anonymous access'; end if;
end $$;
rollback;
