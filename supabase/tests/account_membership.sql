-- Local Supabase test only. Rolls back synthetic users, group and storage metadata.
begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),('33333333-3333-4333-8333-333333333333');
insert into wayfinder_private.groups(id,owner_hash,viewer_hash,collaborator_hash,document)
values ('44444444-4444-4444-8444-444444444444',sha256(convert_to(repeat('a',64),'UTF8')),sha256(convert_to(repeat('b',64),'UTF8')),sha256(convert_to(repeat('c',64),'UTF8')),'{"itinerary":"Synthetic itinerary","checks":[]}');
set local role authenticated;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$ declare g uuid:='44444444-4444-4444-8444-444444444444';begin
 if public.wayfinder_account_group('claim_owner',g,jsonb_build_object('token',repeat('a',64)))->>'role' is distinct from 'owner' then raise exception 'owner claim';end if;
 if public.wayfinder_account_group('invite',g,jsonb_build_object('token',repeat('d',64),'role','collaborator'))->>'ok' is distinct from 'true' then raise exception 'invite';end if;
 if public.wayfinder_account_group('reserve_ticket',g,'{"id":"55555555-5555-4555-8555-555555555555","label":"Synthetic ticket","ext":"pdf","bytes":100}')->>'ok' is distinct from 'true' then raise exception 'reserve';end if;
end $$;
-- Simulated object row; real application writes only through authenticated Storage API.
insert into storage.objects(bucket_id,name,owner_id) values('wayfinder-shared-tickets','44444444-4444-4444-8444-444444444444/55555555-5555-4555-8555-555555555555.pdf','11111111-1111-4111-8111-111111111111');
set local request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$ declare g uuid:='44444444-4444-4444-8444-444444444444';begin
 if public.wayfinder_account_group('claim_invite',g,jsonb_build_object('token',repeat('d',64)))->>'role' is distinct from 'collaborator' then raise exception 'join';end if;
 if exists(select from storage.objects where bucket_id='wayfinder-shared-tickets') then raise exception 'unpublished file visible';end if;
 if public.wayfinder_account_group('reserve_ticket',g,'{"id":"66666666-6666-4666-8666-666666666666","label":"No","ext":"pdf","bytes":100}')->>'error' is distinct from 'denied' then raise exception 'collaborator upload';end if;
end $$;
set local request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
do $$ declare g uuid:='44444444-4444-4444-8444-444444444444';begin
 if public.wayfinder_account_group('claim_invite',g,jsonb_build_object('token',repeat('d',64)))->>'error' is distinct from 'denied' then raise exception 'invite replay';end if;
 if public.wayfinder_account_group('claim_owner',g,jsonb_build_object('token',repeat('b',64)))->>'error' is distinct from 'denied' then raise exception 'public capability escalation';end if;
 if exists(select from storage.objects where bucket_id='wayfinder-shared-tickets') then raise exception 'stranger access';end if;
end $$;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$ begin
 if public.wayfinder_account_group('publish_ticket','44444444-4444-4444-8444-444444444444','{"id":"55555555-5555-4555-8555-555555555555"}')->>'ok' is distinct from 'true' then raise exception 'publication';end if;
end $$;
set local request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$ begin
 if (select count(*) from storage.objects where bucket_id='wayfinder-shared-tickets')<>1 then raise exception 'member cannot read published file';end if;
end $$;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$ begin
 if public.wayfinder_account_group('revoke_member','44444444-4444-4444-8444-444444444444','{"uid":"22222222-2222-4222-8222-222222222222"}')->>'ok' is distinct from 'true' then raise exception 'revoke';end if;
end $$;
set local request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$ begin
 if exists(select from storage.objects where bucket_id='wayfinder-shared-tickets') then raise exception 'revoked access';end if;
end $$;
set local role anon;
do $$ begin
 if has_function_privilege('anon','public.wayfinder_account_group(text,uuid,jsonb)','EXECUTE') then raise exception 'anonymous account RPC';end if;
 if exists(select from storage.objects where bucket_id='wayfinder-shared-tickets') then raise exception 'anonymous access';end if;
end $$;
rollback;
