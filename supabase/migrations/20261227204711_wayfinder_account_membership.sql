-- Account-bound membership and private shared-ticket access, separate from
-- guest capability links. No existing row or public itinerary gains access.
create table wayfinder_private.account_members (
  gid uuid not null references wayfinder_private.groups(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','collaborator','viewer')),
  joined_at timestamptz not null default now(),
  primary key(gid,uid)
);
create unique index account_group_one_owner on wayfinder_private.account_members(gid) where role='owner';
create index account_members_uid on wayfinder_private.account_members(uid);
create table wayfinder_private.account_invites (
  gid uuid not null references wayfinder_private.groups(id) on delete cascade,
  token_hash bytea not null primary key,
  role text not null check(role in ('collaborator','viewer')),
  expires_at timestamptz not null
);
create index account_invites_gid on wayfinder_private.account_invites(gid);
create table wayfinder_private.shared_tickets (
  gid uuid not null references wayfinder_private.groups(id) on delete cascade,
  id uuid not null,
  uploader uuid not null references auth.users(id) on delete cascade,
  label text not null check(length(label) between 1 and 160),
  ext text not null check(ext in ('pdf','jpg','png')),
  bytes integer not null check(bytes between 1 and 4194304),
  published boolean not null default false,
  primary key(gid,id)
);
create index shared_ticket_uploader on wayfinder_private.shared_tickets(uploader);
alter table wayfinder_private.account_members enable row level security;
alter table wayfinder_private.account_invites enable row level security;
alter table wayfinder_private.shared_tickets enable row level security;
revoke all on wayfinder_private.account_members,wayfinder_private.account_invites,wayfinder_private.shared_tickets from public,anon,authenticated;

-- Bucket is private. Only authenticated accounts can invoke access checks.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('wayfinder-shared-tickets','wayfinder-shared-tickets',false,4194304,array['application/pdf','image/jpeg','image/png'])
 on conflict(id) do nothing;
do $$ begin if exists(select 1 from storage.buckets where id='wayfinder-shared-tickets' and (public or file_size_limit is null or file_size_limit>4194304)) then raise exception 'Existing shared ticket bucket violates private size policy';end if;end $$;

-- A security-definer function lives in the non-exposed schema. All callers
-- are checked against their server-verified auth.uid, never user_metadata.
create or replace function wayfinder_private.account_group(action text,gid uuid,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  g wayfinder_private.groups%rowtype;
  member_role text;
  invite wayfinder_private.account_invites%rowtype;
  tid uuid;
  wanted_role text;
  wanted_ext text;
  wanted_label text;
  wanted_bytes integer;
  tok text;
begin
  if me is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return jsonb_build_object('error','denied'); end if;
  if action='orphans' then
    -- Only current uploader's inaccessible/stale objects; cleanup through
    -- authenticated Storage API, never SQL DELETE on storage.objects.
    return jsonb_build_object('orphans',coalesce((select jsonb_agg(jsonb_build_object(
      'gid',split_part(o.name,'/',1),'id',split_part(split_part(o.name,'/',2),'.',1),'ext',split_part(o.name,'.',2)))
      from storage.objects o where o.bucket_id='wayfinder-shared-tickets' and o.owner_id=me::text
      and o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$'
      and not exists(select 1 from wayfinder_private.shared_tickets t join wayfinder_private.groups gr on gr.id=t.gid and gr.expires_at>now()
       where t.gid::text||'/'||t.id::text||'.'||t.ext=o.name)),'[]'::jsonb));
  end if;
  if action='list' then
    return jsonb_build_object('groups', coalesce((select jsonb_agg(jsonb_build_object(
      'id',m.gid,'role',m.role,'expires',gr.expires_at))
      from wayfinder_private.account_members m join wayfinder_private.groups gr on gr.id=m.gid
      where m.uid=me and gr.expires_at>now()),'[]'::jsonb));
  end if;
  select * into g from wayfinder_private.groups gr where gr.id=account_group.gid and gr.expires_at>now() for update;
  if not found then return jsonb_build_object('error','missing'); end if;
  select role into member_role from wayfinder_private.account_members m where m.gid=account_group.gid and m.uid=me;
  tok := args->>'token';
  if action='claim_owner' then
    -- Public viewer and legacy collaborator keys cannot create membership.
    if tok is null or tok !~ '^[0-9a-f]{64}$' or sha256(convert_to(tok,'UTF8'))<>g.owner_hash then
      return jsonb_build_object('error','denied');
    end if;
    if exists(select 1 from wayfinder_private.account_members m where m.gid=account_group.gid and m.role='owner' and m.uid<>me) then
      return jsonb_build_object('error','denied');
    end if;
    insert into wayfinder_private.account_members(gid,uid,role) values(account_group.gid,me,'owner')
      on conflict on constraint account_members_pkey do update set role='owner';
    return jsonb_build_object('role','owner');
  elsif action='claim_invite' then
    if tok is null or tok !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','denied'); end if;
    select * into invite from wayfinder_private.account_invites i where i.gid=account_group.gid and i.token_hash=sha256(convert_to(tok,'UTF8')) and i.expires_at>now() for update;
    if not found then return jsonb_build_object('error','denied'); end if;
    if member_role is not null then return jsonb_build_object('role',member_role); end if;
    if (select count(*) from wayfinder_private.account_members m where m.gid=account_group.gid)>=30 then return jsonb_build_object('error','limit'); end if;
    insert into wayfinder_private.account_members(gid,uid,role) values(account_group.gid,me,invite.role);
    delete from wayfinder_private.account_invites i where i.token_hash=invite.token_hash;
    return jsonb_build_object('role',invite.role);
  end if;
  if member_role is null then return jsonb_build_object('error','denied'); end if;
  if action='read' then
    return jsonb_build_object('role',member_role,'itinerary',g.document->>'itinerary','revision',g.revision,
      'checks',case when member_role='viewer' then '[]'::jsonb else g.document->'checks' end,
      'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label,'ext',t.ext,'bytes',t.bytes,'published',t.published))
        from wayfinder_private.shared_tickets t where t.gid=account_group.gid and (t.published or member_role='owner')),'[]'::jsonb),
      'members',case when member_role='owner' then coalesce((select jsonb_agg(jsonb_build_object('uid',m.uid,'role',m.role))
        from wayfinder_private.account_members m where m.gid=account_group.gid),'[]'::jsonb) else '[]'::jsonb end);
  end if;
  if action='toggle' and member_role in ('owner','collaborator') then
    if (args->>'revision')::integer is distinct from g.revision then return jsonb_build_object('error','conflict'); end if;
    declare pos integer;
    begin
      select (ordinality-1)::integer into pos from jsonb_array_elements(g.document->'checks') with ordinality where value->>'id'=args->>'item';
      if pos is null or jsonb_typeof(args->'done') is distinct from 'boolean' then return jsonb_build_object('error','missing'); end if;
      update wayfinder_private.groups gr set document=jsonb_set(g.document,array['checks',pos::text,'done'],args->'done',false),revision=revision+1,updated_at=now() where gr.id=account_group.gid;
      return jsonb_build_object('ok',true);
    end;
  end if;
  if member_role<>'owner' then return jsonb_build_object('error','denied'); end if;
  if action='invite' then
    wanted_role=args->>'role';
    if tok is null or tok !~ '^[0-9a-f]{64}$' or wanted_role not in ('collaborator','viewer')
      or sha256(convert_to(tok,'UTF8')) in (g.owner_hash,g.viewer_hash,g.collaborator_hash) then return jsonb_build_object('error','denied'); end if;
    delete from wayfinder_private.account_invites i where i.gid=account_group.gid and i.expires_at<=now();
    if (select count(*) from wayfinder_private.account_invites i where i.gid=account_group.gid)>=30 then return jsonb_build_object('error','limit'); end if;
    insert into wayfinder_private.account_invites(gid,token_hash,role,expires_at) values(account_group.gid,sha256(convert_to(tok,'UTF8')),wanted_role,least(g.expires_at,now()+interval '24 hours'));
    return jsonb_build_object('ok',true);
  elsif action='revoke_member' then
    delete from wayfinder_private.account_members m where m.gid=account_group.gid and m.uid=(args->>'uid')::uuid and m.role<>'owner';
    return jsonb_build_object('ok',true);
  elsif action='revoke_invites' then
    delete from wayfinder_private.account_invites i where i.gid=account_group.gid;
    return jsonb_build_object('ok',true);
  elsif action='reserve_ticket' then
    tid=(args->>'id')::uuid; wanted_label=args->>'label';wanted_ext=args->>'ext';wanted_bytes=(args->>'bytes')::integer;
    if wanted_ext not in ('pdf','jpg','png') or wanted_label is null or length(wanted_label) not between 1 and 160 or wanted_bytes not between 1 and 4194304 then return jsonb_build_object('error','invalid');end if;
    if (select count(*) from wayfinder_private.shared_tickets t where t.gid=account_group.gid)>=12 then return jsonb_build_object('error','limit');end if;
    insert into wayfinder_private.shared_tickets(gid,id,uploader,label,ext,bytes) values(account_group.gid,tid,me,wanted_label,wanted_ext,wanted_bytes);
    return jsonb_build_object('ok',true);
  elsif action='publish_ticket' then
    tid=(args->>'id')::uuid;
    -- Publish only after the actual Storage API has created the object.
    if not exists(select 1 from wayfinder_private.shared_tickets t join storage.objects o
      on o.bucket_id='wayfinder-shared-tickets' and o.name=t.gid::text||'/'||t.id::text||'.'||t.ext
      where t.gid=account_group.gid and t.id=tid and t.uploader=me and o.owner_id=me::text)
    then return jsonb_build_object('error','missing');end if;
    update wayfinder_private.shared_tickets t set published=true where t.gid=account_group.gid and t.id=tid;
    return jsonb_build_object('ok',true);
  elsif action='unpublish_ticket' then
    tid=(args->>'id')::uuid;
    -- Remove authorization immediately, then the caller deletes the object using Storage API.
    update wayfinder_private.shared_tickets t set published=false where t.gid=account_group.gid and t.id=tid and t.uploader=me;
    return jsonb_build_object('ok',true);
  elsif action='forget_ticket' then
    tid=(args->>'id')::uuid;
    delete from wayfinder_private.shared_tickets t where t.gid=account_group.gid and t.id=tid and t.uploader=me and not t.published
      and not exists(select 1 from storage.objects o where o.bucket_id='wayfinder-shared-tickets' and o.name=t.gid::text||'/'||t.id::text||'.'||t.ext);
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('error','invalid');
exception when invalid_text_representation or not_null_violation or check_violation or unique_violation or numeric_value_out_of_range then
  return jsonb_build_object('error','invalid');
end;
$$;
revoke all on function wayfinder_private.account_group(text,uuid,jsonb) from public,anon,authenticated;
grant usage on schema wayfinder_private to authenticated;
grant execute on function wayfinder_private.account_group(text,uuid,jsonb) to authenticated;

create or replace function public.wayfinder_account_group(action text,gid uuid,args jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select wayfinder_private.account_group(action,gid,args);
$$;
revoke all on function public.wayfinder_account_group(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.wayfinder_account_group(text,uuid,jsonb) to authenticated;

create or replace function wayfinder_private.can_access_ticket(object_name text, writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) and exists (
   select 1 from wayfinder_private.shared_tickets t
   join wayfinder_private.groups g on g.id=t.gid and g.expires_at>now()
   join wayfinder_private.account_members m on m.gid=g.id and m.uid=auth.uid()
   where object_name=t.gid::text||'/'||t.id::text||'.'||t.ext
   and (case when writing then m.role='owner' and t.uploader=auth.uid() and not t.published
      and (select count(*) from storage.objects o where o.bucket_id='wayfinder-shared-tickets' and o.owner_id=auth.uid()::text)<30
      else t.published or (m.role='owner' and t.uploader=auth.uid()) end)
 );
$$;
revoke all on function wayfinder_private.can_access_ticket(text,boolean) from public,anon,authenticated;
grant execute on function wayfinder_private.can_access_ticket(text,boolean) to authenticated;

-- Supabase Storage API exclusively owns object write/delete; no raw SQL object mutations.
-- Original uploader can inspect/delete their own object even after group expires,
-- so revoked/expired uploads can be cleaned without granting access to former members.
create policy wayfinder_ticket_read on storage.objects for select to authenticated
 using(bucket_id='wayfinder-shared-tickets' and (owner_id=(select auth.uid())::text or wayfinder_private.can_access_ticket(name,false)));
create policy wayfinder_ticket_insert on storage.objects for insert to authenticated
 with check(bucket_id='wayfinder-shared-tickets' and wayfinder_private.can_access_ticket(name,true));
create policy wayfinder_ticket_delete on storage.objects for delete to authenticated
 using(bucket_id='wayfinder-shared-tickets' and owner_id=(select auth.uid())::text);
-- No UPDATE policy: overwrite/upsert denied. A dedicated restrictive policy
-- prevents unrelated permissive policies from broadening this bucket.
create policy wayfinder_ticket_read_guard on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'wayfinder-shared-tickets' or owner_id=(select auth.uid())::text or wayfinder_private.can_access_ticket(name,false));
create policy wayfinder_ticket_insert_guard on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'wayfinder-shared-tickets' or wayfinder_private.can_access_ticket(name,true));
create policy wayfinder_ticket_update_guard on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'wayfinder-shared-tickets') with check(bucket_id<>'wayfinder-shared-tickets');
create policy wayfinder_ticket_delete_guard on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'wayfinder-shared-tickets' or owner_id=(select auth.uid())::text);
create policy wayfinder_ticket_anon_guard on storage.objects as restrictive for all to anon
 using(bucket_id<>'wayfinder-shared-tickets') with check(bucket_id<>'wayfinder-shared-tickets');
