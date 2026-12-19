-- Isolate all test state, including the temporary Worker gate, in one transaction.
begin;
insert into wayfinder_private.worker_access(fingerprint) values (sha256('test'::bytea))
  on conflict (id) do update set fingerprint=excluded.fingerprint;
do $$
declare
  gid uuid := gen_random_uuid();
  doc jsonb := '{"itinerary":"Test","checks":[{"id":"a","done":false}]}';
  result jsonb;
begin
  if has_table_privilege('anon','wayfinder_private.groups','SELECT') or
     has_table_privilege('authenticated','public.booking_attachments','SELECT') then
    raise exception 'Direct private access'; end if;
  result := public.wayfinder_group('test','create',gid,'owner',jsonb_build_object(
    'viewer','view','collaborator','edit','document',doc));
  if result->>'role' is distinct from 'owner' then raise exception 'Create'; end if;
  if public.wayfinder_group('invalid','read',gid,'owner','{}')->>'error' is distinct from 'denied'
    then raise exception 'Gate bypass'; end if;
  if public.wayfinder_group('test','toggle',gid,'view','{}')->>'error' is distinct from 'denied'
    then raise exception 'Viewer write'; end if;
  if public.wayfinder_group('test','revoke',gid,'edit','{}')->>'error' is distinct from 'denied'
    then raise exception 'Collaborator revoke'; end if;
  result := public.wayfinder_group('test','toggle',gid,'edit','{"item":"a","revision":1,"done":true}');
  if result#>>'{document,checks,0,done}' is distinct from 'true' then raise exception 'Toggle'; end if;
  if public.wayfinder_group('test','update',gid,'owner','{"revision":1}')->>'error' is distinct from 'conflict'
    then raise exception 'Stale write'; end if;
  perform public.wayfinder_group('test','revoke',gid,'owner','{}');
  if public.wayfinder_group('test','read',gid,'view','{}')->>'error' is distinct from 'missing'
    then raise exception 'Revoked link'; end if;
end $$;
rollback;
