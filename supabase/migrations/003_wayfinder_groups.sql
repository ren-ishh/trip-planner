-- Anonymous recipients get a narrow trip projection. No ticket table, storage
-- path, owner identity, or backup is joined or exposed to them.
create schema if not exists wayfinder_private;
revoke all on schema wayfinder_private from public, anon, authenticated;
create table wayfinder_private.worker_access (
  id boolean primary key default true check (id),
  fingerprint bytea not null
);
create table wayfinder_private.groups (
  id uuid primary key,
  owner_hash bytea not null,
  viewer_hash bytea not null,
  collaborator_hash bytea not null,
  document jsonb not null check (jsonb_typeof(document) = 'object' and octet_length(document::text) <= 100000),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  check (owner_hash <> viewer_hash and owner_hash <> collaborator_hash and viewer_hash <> collaborator_hash)
);
create index groups_expiry on wayfinder_private.groups(expires_at);
alter table wayfinder_private.groups enable row level security;
alter table wayfinder_private.worker_access enable row level security;
revoke all on all tables in schema wayfinder_private from public, anon, authenticated;
-- The gate fingerprint is provisioned out-of-band with the Worker secret.
-- The only write available to a collaborator is a boolean on an existing row.
create or replace function public.wayfinder_group(
  gate text, action text, gid uuid, credential text, args jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g wayfinder_private.groups%rowtype;
  who text;
  h bytea := sha256(convert_to(credential,'UTF8'));
  pos integer;
begin
  if not exists (select 1 from wayfinder_private.worker_access
    where fingerprint = sha256(convert_to(gate,'UTF8'))) then
    return jsonb_build_object('error','denied');
  end if;
  if action = 'create' then
    delete from wayfinder_private.groups where expires_at < now();
    insert into wayfinder_private.groups (id, owner_hash, viewer_hash, collaborator_hash, document)
    values (gid,h,sha256(convert_to(args->>'viewer','UTF8')),
      sha256(convert_to(args->>'collaborator','UTF8')),args->'document')
    on conflict do nothing;
  end if;
  select * into g from wayfinder_private.groups where id = gid and expires_at > now() for update;
  if not found then return jsonb_build_object('error','missing'); end if;
  who := case h when g.owner_hash then 'owner' when g.collaborator_hash then 'collaborator'
    when g.viewer_hash then 'viewer' else null end;
  if who is null or (action not in ('read','toggle') and who <> 'owner')
    or (action = 'toggle' and who = 'viewer') then
    return jsonb_build_object('error','denied');
  end if;
  if action = 'revoke' then
    delete from wayfinder_private.groups where id=gid;
    return jsonb_build_object('revoked',true);
  elsif action in ('update','toggle') then
    if (args->>'revision')::integer is distinct from g.revision then
      return jsonb_build_object('error','conflict');
    end if;
    if action = 'toggle' then
      select (ordinality-1)::integer into pos from jsonb_array_elements(g.document->'checks')
        with ordinality where value->>'id'=args->>'item';
      if pos is null or jsonb_typeof(args->'done') is distinct from 'boolean' then
        return jsonb_build_object('error','missing');
      end if;
      g.document := jsonb_set(g.document,array['checks',pos::text,'done'],args->'done',false);
    else
      g.document := args->'document';
    end if;
    update wayfinder_private.groups set document=g.document,revision=revision+1,updated_at=now()
      where id=gid returning * into g;
  end if;
  return jsonb_build_object('role',who,'revision',g.revision,'document',g.document,'expires',g.expires_at);
end $$;
revoke all on function public.wayfinder_group(text,text,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.wayfinder_group(text,text,uuid,text,jsonb) to anon, authenticated;
