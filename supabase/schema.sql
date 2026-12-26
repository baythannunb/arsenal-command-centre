-- Mentality Men's Club: database setup.
-- A snapshot of the live Supabase project's structure, taken 26 December 2026. It holds no member data, messages or keys.
-- It is a record and a way to rebuild an EMPTY project. Do not run it on the live one. See README.md in this folder.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create schema if not exists club_private;

/* ---------- tables ---------- */

create table public.club_admins (
  user_id uuid not null,
  email text not null,
  role text not null,
  created_at timestamp with time zone default now() not null,
  username text,
  constraint club_admins_pkey primary key (user_id),
  constraint club_admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint club_admins_role_check check (role = any (array['master'::text, 'editor'::text, 'helper'::text]))
);

create table public.club_published (
  key text not null,
  data jsonb not null,
  version integer not null,
  updated_at timestamp with time zone default now() not null,
  constraint club_published_pkey primary key (key),
  constraint club_published_key_check check (key ~ '^[a-z_]{1,40}$'::text)
);

create table public.club_draft (
  key text not null,
  data jsonb not null,
  updated_at timestamp with time zone default now() not null,
  updated_by uuid,
  constraint club_draft_pkey primary key (key),
  constraint club_draft_key_check check (key ~ '^[a-z_]{1,40}$'::text),
  constraint club_draft_updated_by_fkey foreign key (updated_by) references auth.users(id) on delete set null
);

create table public.club_versions (
  version integer not null,
  label text,
  note text,
  snapshot jsonb not null,
  created_at timestamp with time zone default now() not null,
  created_by uuid,
  constraint club_versions_pkey primary key (version),
  constraint club_versions_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null
);

create table public.club_posts (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  body text default ''::text not null,
  media_path text,
  media_type text,
  publish_at timestamp with time zone default now() not null,
  wa_sent boolean default false not null,
  created_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  to_app boolean default true not null,
  to_wa boolean default true not null,
  to_fb boolean default true not null,
  to_ig boolean default true not null,
  push_notified boolean default false not null,
  push_sent boolean default false not null,
  social_claimed boolean default false not null,
  fb_done boolean default false not null,
  ig_done boolean default false not null,
  social_note text,
  constraint club_posts_pkey primary key (id),
  constraint club_posts_kind_check check (kind = any (array['session'::text, 'general'::text])),
  constraint club_posts_body_check check (char_length(body) <= 2000),
  constraint club_posts_media_type_check check (media_type = any (array['image'::text, 'video'::text]))
);

create table public.club_messages (
  id uuid default gen_random_uuid() not null,
  token uuid default gen_random_uuid() not null,
  body text not null,
  name text,
  contact text,
  status text default 'new'::text not null,
  reply text,
  replied_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  replied_by text,
  constraint club_messages_pkey primary key (id),
  constraint club_messages_body_check check ((char_length(body) >= 1) and (char_length(body) <= 2000)),
  constraint club_messages_name_check check (char_length(name) <= 60),
  constraint club_messages_contact_check check (char_length(contact) <= 120),
  constraint club_messages_status_check check (status = any (array['new'::text, 'done'::text])),
  constraint club_messages_reply_check check (char_length(reply) <= 2000)
);

create table public.club_members (
  user_id uuid not null,
  username text not null,
  pin_hash text not null,
  pin_salt text not null,
  fails integer default 0 not null,
  locked_until timestamp with time zone,
  reset_hash text,
  reset_expires timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint club_members_pkey primary key (user_id),
  constraint club_members_username_key unique (username),
  constraint club_members_username_check check (username ~ '^[a-z0-9_]{3,20}$'::text),
  constraint club_members_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table public.club_signup_log (
  id bigserial not null,
  at timestamp with time zone default now() not null,
  constraint club_signup_log_pkey primary key (id)
);

create table public.club_chats (
  id uuid default gen_random_uuid() not null,
  token uuid,
  user_id uuid,
  username text,
  name text,
  created_at timestamp with time zone default now() not null,
  last_at timestamp with time zone default now() not null,
  admin_seen_at timestamp with time zone default '1970-01-01 00:00:00+00'::timestamp with time zone not null,
  member_seen_at timestamp with time zone default '1970-01-01 00:00:00+00'::timestamp with time zone not null,
  constraint club_chats_pkey primary key (id),
  constraint club_chats_token_key unique (token),
  constraint club_chats_user_id_key unique (user_id),
  constraint club_chats_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null
);

create table public.club_chat_msgs (
  id bigserial not null,
  chat_id uuid not null,
  sender text not null,
  admin_name text,
  body text not null,
  created_at timestamp with time zone default now() not null,
  pushed boolean default false not null,
  constraint club_chat_msgs_pkey primary key (id),
  constraint club_chat_msgs_sender_check check (sender = any (array['member'::text, 'admin'::text])),
  constraint club_chat_msgs_body_check check ((char_length(body) >= 1) and (char_length(body) <= 2000)),
  constraint club_chat_msgs_chat_id_fkey foreign key (chat_id) references public.club_chats(id) on delete cascade
);
create index club_chat_msgs_chat on public.club_chat_msgs using btree (chat_id, id);

create table public.club_invites (
  email text not null,
  role text not null,
  code_hash text not null,
  code_salt text not null,
  fails integer default 0 not null,
  locked_until timestamp with time zone,
  expires_at timestamp with time zone not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint club_invites_pkey primary key (email),
  constraint club_invites_role_check check (role = any (array['master'::text, 'editor'::text, 'helper'::text]))
);

-- push-send makes the key pair and stores it here the first time it is needed
create table public.club_push_keys (
  id integer default 1 not null,
  pub text not null,
  priv text not null,
  constraint club_push_keys_pkey primary key (id),
  constraint club_push_keys_id_check check (id = 1)
);

create table public.club_push_subs (
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  kind text not null,
  chat_id uuid,
  user_id uuid,
  prefs jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  constraint club_push_subs_pkey primary key (endpoint),
  constraint club_push_subs_kind_check check (kind = any (array['member'::text, 'admin'::text])),
  constraint club_push_subs_chat_id_fkey foreign key (chat_id) references public.club_chats(id) on delete cascade,
  constraint club_push_subs_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table public.club_user_prefs (
  user_id uuid not null,
  prefs jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now() not null,
  constraint club_user_prefs_pkey primary key (user_id),
  constraint club_user_prefs_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table public.club_backups (
  id bigint generated always as identity not null,
  created_at timestamp with time zone default now() not null,
  created_by uuid,
  data jsonb not null,
  constraint club_backups_pkey primary key (id)
);

create table public.club_access_requests (
  user_id uuid not null,
  email text not null,
  name text,
  status text default 'pending'::text not null,
  requested_at timestamp with time zone default now() not null,
  notified boolean default false not null,
  constraint club_access_requests_pkey primary key (user_id),
  constraint club_access_requests_status_check check (status = any (array['pending'::text, 'approved'::text, 'declined'::text])),
  constraint club_access_requests_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

/* ---------- functions ---------- */

CREATE OR REPLACE FUNCTION club_private.my_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select a.role from public.club_admins a where a.user_id = (select auth.uid()) $function$
;

CREATE OR REPLACE FUNCTION public.club_access_count()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is distinct from 'master' then return 0; end if;
  return (select count(*)::int from public.club_access_requests where status='pending');
end $function$
;

CREATE OR REPLACE FUNCTION public.club_access_decide(p_user uuid, p_role text, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare em text;
begin
  if club_private.my_role() is distinct from 'master' then raise exception 'Only the master can do this' using errcode='42501'; end if;
  if p_approve then
    if p_role not in ('editor','helper') then raise exception 'Choose Editor or Helper' using errcode='22023'; end if;
    select u.email into em from auth.users u where u.id = p_user and u.email_confirmed_at is not null;
    if em is null then raise exception 'That account is not confirmed' using errcode='22023'; end if;
    insert into public.club_admins (user_id, email, role) values (p_user, lower(em), p_role)
      on conflict (user_id) do update set role = excluded.role;
    update public.club_access_requests set status='approved' where user_id = p_user;
  else
    update public.club_access_requests set status='declined' where user_id = p_user;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_access_list()
 RETURNS TABLE(user_id uuid, email text, name text, status text, requested_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is distinct from 'master' then raise exception 'Only the master can do this' using errcode='42501'; end if;
  return query select r.user_id, r.email, r.name, r.status, r.requested_at
    from public.club_access_requests r
    where r.status = 'pending' or r.requested_at > now() - interval '14 days'
    order by (r.status = 'pending') desc, r.requested_at desc limit 50;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_add_admin(p_email text, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid; em text;
begin
  if club_private.my_role() is distinct from 'master' then raise exception 'Only the master can change the team' using errcode = '42501'; end if;
  if p_role not in ('master', 'editor', 'helper') then raise exception 'Role must be master, editor or helper' using errcode = '22023'; end if;
  select u.id, u.email into uid, em from auth.users u where lower(u.email) = lower(trim(p_email)) and u.email_confirmed_at is not null;
  if uid is null then
    raise exception 'No confirmed account with that email. Ask them to create an account in the app and confirm the email first.' using errcode = '22023';
  end if;
  insert into public.club_admins (user_id, email, role) values (uid, lower(em), p_role)
  on conflict (user_id) do update set role = excluded.role;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.club_backup_get(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb;
begin
  if not exists (select 1 from club_admins where user_id = auth.uid() and role = 'master') then
    raise exception 'Only the main organiser can do this.';
  end if;
  select data into d from club_backups where id = p_id;
  return d;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_backup_list()
 RETURNS TABLE(id bigint, created_at timestamp with time zone, size integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from club_admins where user_id = auth.uid() and role = 'master') then
    raise exception 'Only the main organiser can do this.';
  end if;
  return query select b.id, b.created_at, length(b.data::text) from club_backups b order by b.id desc limit 10;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_backup_now()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb; nid bigint; ts timestamptz;
begin
  if not exists (select 1 from club_admins where user_id = auth.uid() and role = 'master') then
    raise exception 'Only the main organiser can do this.';
  end if;
  d := jsonb_build_object(
    'app','mentality-club','kind','full-database-backup','saved', now(),
    'note','Pin hashes, invite codes and push keys are left out on purpose.',
    'published', coalesce((select jsonb_agg(to_jsonb(t)) from club_published t),'[]'),
    'draft', coalesce((select jsonb_agg(to_jsonb(t)) from club_draft t),'[]'),
    'versions', coalesce((select jsonb_agg(to_jsonb(t)) from club_versions t),'[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(t)) from club_posts t),'[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(t)) from club_messages t),'[]'),
    'chats', coalesce((select jsonb_agg(to_jsonb(t)) from club_chats t),'[]'),
    'chat_messages', coalesce((select jsonb_agg(to_jsonb(t)) from club_chat_msgs t),'[]'),
    'admins', coalesce((select jsonb_agg(to_jsonb(t)) from club_admins t),'[]'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id',user_id,'username',username,'created_at',created_at)) from club_members),'[]'),
    'user_prefs', coalesce((select jsonb_agg(to_jsonb(t)) from club_user_prefs t),'[]')
  );
  insert into club_backups (created_by, data) values (auth.uid(), d) returning id, created_at into nid, ts;
  delete from club_backups where id not in (select id from club_backups order by id desc limit 10);
  return jsonb_build_object('id', nid, 'created_at', ts, 'data', d);
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_auto_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prev record; norm text; first boolean; worry boolean; nm constant text := 'Mentality Men''s Club';
  numbers constant text := E'Thank you for telling us. You don''t have to go through this alone. These are free and you can use them right now:\n\n\u2022 Samaritans: call 116 123 (24 hours)\n\u2022 Shout: text SHOUT to 85258 (24 hours)\n\u2022 CALM: call 0800 58 58 58 (5pm to midnight)\n\u2022 NHS 111: call 111 and choose the mental health option\n\u2022 If you are in danger or have hurt yourself: call 999\n\nOne of us will reply here as soon as we can.';
begin
  if new.sender <> 'member' then return new; end if;
  norm := regexp_replace(translate(lower(trim(new.body)), '’‘''', ''), '[^a-z]+', ' ', 'g');
  worry := norm ~ '\m(kill(ing)? (my ?self|me)|suicid[a-z]*|end (it all|my life)|(take|taking) my (own )?life|want(ed)? to die|wanna die|dont want to (be here|live|be alive|wake up|go on)|no (point|reason) (in )?(living|going on)|cant (go on|do this any ?more)|better off (dead|without me)|(hurt(ing)?|cut(ting)?) my ?self|self ?harm[a-z]*|overdos[a-z]*|not worth living)\M';
  first := (select count(*) from public.club_chat_msgs where chat_id = new.chat_id) = 1;
  if first and not worry then
    insert into public.club_chat_msgs(chat_id, sender, admin_name, body, created_at) values (new.chat_id, 'admin', nm,
      E'Hey, thanks for messaging us \U0001F44B We''ll be with you as soon as we can!\n\nDo you need immediate help right now? Reply YES and I''ll send you some numbers you can call straight away.', clock_timestamp());
    return new;
  end if;
  select sender, admin_name, body into prev from public.club_chat_msgs where chat_id = new.chat_id and id < new.id order by id desc limit 1;
  if (worry and not exists (select 1 from public.club_chat_msgs where chat_id = new.chat_id and sender = 'admin' and admin_name = nm and body = numbers and created_at > now() - interval '1 hour'))
     or (norm ~ '^ ?(y|ye|yes|yeah|yea|yep|yup|please|help|i do|i need help)\M' and prev.sender = 'admin' and prev.admin_name = nm and prev.body like '%Do you need immediate help right now?%') then
    insert into public.club_chat_msgs(chat_id, sender, admin_name, body, created_at) values (new.chat_id, 'admin', nm, numbers, clock_timestamp());
  end if;
  return new;
exception when others then return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_delete(p_chat uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  delete from public.club_chats where id = p_chat;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_find(p_token uuid, p_create boolean, p_name text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); cid uuid; un text;
begin
  if uid is not null then
    select id into cid from public.club_chats where user_id = uid;
    select coalesce((select username from public.club_members where user_id = uid),
                    nullif(regexp_replace(lower(split_part((select email from auth.users where id = uid),'@',1)),'[^a-z0-9_]','','g'),'')) into un;
    if cid is null and p_token is not null then
      update public.club_chats set user_id = uid, username = un where token = p_token and user_id is null returning id into cid;
    end if;
    if cid is null and p_create then
      insert into public.club_chats(user_id, username, name) values (uid, un, left(nullif(trim(coalesce(p_name,'')),''),60)) returning id into cid;
    end if;
    return cid;
  end if;
  if p_token is null then return null; end if;
  select id into cid from public.club_chats where token = p_token;
  if cid is null and p_create then
    insert into public.club_chats(token, name) values (p_token, left(nullif(trim(coalesce(p_name,'')),''),60)) returning id into cid;
  end if;
  return cid;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_get(p_token uuid, p_mark boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := public.club_chat_find(p_token, false);
begin
  if cid is null then return jsonb_build_object('messages','[]'::jsonb); end if;
  if p_mark then update public.club_chats set member_seen_at = now() where id = cid; end if;
  return jsonb_build_object('messages', coalesce((select jsonb_agg(jsonb_build_object('id',id,'sender',sender,'admin_name',admin_name,'body',body,'at',created_at) order by id)
    from (select * from public.club_chat_msgs where chat_id = cid order by id desc limit 200) x), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'who',coalesce(c.username, c.name),'guest',c.user_id is null,'last_at',c.last_at,
      'unread', exists(select 1 from public.club_chat_msgs m where m.chat_id=c.id and m.sender='member' and m.created_at > c.admin_seen_at),
      'last', (select left(m.body,90) from public.club_chat_msgs m where m.chat_id=c.id order by m.id desc limit 1),
      'last_sender', (select m.sender from public.club_chat_msgs m where m.chat_id=c.id order by m.id desc limit 1)) order by c.last_at desc)
    from public.club_chats c where exists (select 1 from public.club_chat_msgs m where m.chat_id=c.id)), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_reply(p_chat uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare who text; b text := left(trim(coalesce(p_body,'')),2000);
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  if b = '' then raise exception 'Write a reply first'; end if;
  select 'admin.' || coalesce(nullif(username,''), nullif(regexp_replace(lower(split_part(email,'@',1)),'[^a-z0-9_]','','g'),''), 'organiser') into who from public.club_admins where user_id = auth.uid();
  insert into public.club_chat_msgs(chat_id, sender, admin_name, body) values (p_chat,'admin',who,b);
  update public.club_chats set last_at = now(), admin_seen_at = now() where id = p_chat;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_send(p_token uuid, p_body text, p_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; b text := left(trim(coalesce(p_body,'')),2000); n int;
begin
  if b = '' then raise exception 'Write a message first'; end if;
  if auth.uid() is null and p_token is null then raise exception 'Missing device id'; end if;
  select count(*) into n from public.club_chat_msgs where sender='member' and created_at > now() - interval '1 hour';
  if n >= 200 then raise exception 'Lots of messages just now. Please try again later.'; end if;
  delete from public.club_chats where last_at < now() - interval '90 days';
  cid := public.club_chat_find(p_token, true, p_name);
  select count(*) into n from public.club_chat_msgs where chat_id=cid and sender='member' and created_at > now() - interval '1 hour';
  if n >= 20 then raise exception 'That''s a lot of messages. Please wait a bit and try again.'; end if;
  insert into public.club_chat_msgs(chat_id, sender, body) values (cid,'member',b);
  update public.club_chats set last_at = now(), member_seen_at = now(), name = coalesce(name, left(nullif(trim(coalesce(p_name,'')),''),60)) where id = cid;
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_thread(p_chat uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  update public.club_chats set admin_seen_at = now() where id = p_chat;
  return jsonb_build_object('messages', coalesce((select jsonb_agg(jsonb_build_object('id',id,'sender',sender,'admin_name',admin_name,'body',body,'at',created_at) order by id)
    from (select * from public.club_chat_msgs where chat_id = p_chat order by id desc limit 200) x), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_unread(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := public.club_chat_find(p_token, false); seen timestamptz; c int; nm text;
begin
  if cid is null then return jsonb_build_object('count',0); end if;
  select member_seen_at into seen from public.club_chats where id = cid;
  select count(*), (array_agg(admin_name order by id desc))[1] into c, nm from public.club_chat_msgs where chat_id = cid and sender='admin' and created_at > seen;
  return jsonb_build_object('count', c, 'from', nm);
end $function$
;

CREATE OR REPLACE FUNCTION public.club_chat_unread_count()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then return 0; end if;
  return (select count(*) from public.club_chats c where exists(select 1 from public.club_chat_msgs m where m.chat_id=c.id and m.sender='member' and m.created_at > c.admin_seen_at));
end $function$
;

CREATE OR REPLACE FUNCTION public.club_discard_draft()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null or club_private.my_role() not in ('master','editor') then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.club_draft (key, data, updated_at, updated_by) select key, data, now(), (select auth.uid()) from public.club_published
  on conflict (key) do update set data = excluded.data, updated_at = now(), updated_by = excluded.updated_by;
end; $function$
;

CREATE OR REPLACE FUNCTION public.club_erase_member(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ids jsonb;
begin
  if exists (select 1 from public.club_admins where user_id = p_user) then raise exception 'Organiser accounts are not erased here' using errcode='42501'; end if;
  -- saved backups hold copies of chats, so take this member out of those too
  select coalesce(jsonb_agg(c.id), '[]'::jsonb) into ids from (
    select id::text from public.club_chats where user_id = p_user
    union select x->>'id' from public.club_backups b, jsonb_array_elements(b.data->'chats') x where x->>'user_id' = p_user::text) c;
  update public.club_backups b set data = b.data || jsonb_build_object(
    'chats', coalesce((select jsonb_agg(x) from jsonb_array_elements(b.data->'chats') x where not ids ? (x->>'id')), '[]'::jsonb),
    'chat_messages', coalesce((select jsonb_agg(x) from jsonb_array_elements(b.data->'chat_messages') x where not ids ? (x->>'chat_id')), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(x) from jsonb_array_elements(b.data->'members') x where x->>'user_id' is distinct from p_user::text), '[]'::jsonb),
    'user_prefs', coalesce((select jsonb_agg(x) from jsonb_array_elements(b.data->'user_prefs') x where x->>'user_id' is distinct from p_user::text), '[]'::jsonb));
  delete from public.club_chats where user_id = p_user;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_message_delete(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  delete from public.club_messages where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_message_get(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select jsonb_build_object('status',status,'reply',reply,'replied_at',replied_at,'replied_by',replied_by,'created_at',created_at,'body',body)
    from public.club_messages where token = p_token), 'null'::jsonb)
$function$
;

CREATE OR REPLACE FUNCTION public.club_message_reply(p_id uuid, p_reply text, p_done boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare who text;
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  select 'admin.' || coalesce(nullif(username,''), nullif(regexp_replace(lower(split_part(email,'@',1)),'[^a-z0-9_]','','g'),''), 'organiser')
    into who from public.club_admins where user_id = auth.uid();
  update public.club_messages set
    reply = case when p_reply is null then reply else nullif(left(trim(p_reply),2000),'') end,
    replied_at = case when p_reply is null or trim(p_reply)='' then replied_at else now() end,
    replied_by = case when p_reply is null or trim(p_reply)='' then replied_by else who end,
    status = case when p_done then 'done' else 'new' end
  where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_message_send(p_body text, p_name text, p_contact text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t uuid; i uuid;
begin
  if coalesce(trim(p_body),'') = '' then raise exception 'Please write a message first.'; end if;
  if (select count(*) from public.club_messages where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Too many messages right now. Please try again later.';
  end if;
  delete from public.club_messages where created_at < now() - interval '90 days';
  insert into public.club_messages(body,name,contact)
    values (left(trim(p_body),2000), nullif(left(trim(coalesce(p_name,'')),60),''), nullif(left(trim(coalesce(p_contact,'')),120),''))
    returning id, token into i, t;
  return jsonb_build_object('token', t);
end $function$
;

CREATE OR REPLACE FUNCTION public.club_my_access()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select status from public.club_access_requests where user_id = auth.uid();
$function$
;

CREATE OR REPLACE FUNCTION public.club_post_create(p_kind text, p_body text, p_media_path text, p_media_type text, p_publish_at timestamp with time zone, p_to_app boolean DEFAULT true, p_to_wa boolean DEFAULT true, p_to_fb boolean DEFAULT true, p_to_ig boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_id uuid; live_id uuid; old_paths text[];
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  if p_kind not in ('session','general') then raise exception 'Unknown post type'; end if;
  if coalesce(trim(p_body),'') = '' and p_media_path is null then raise exception 'Add some text or a picture first'; end if;
  if p_media_path is not null and (p_media_path !~ '^(session|general)/[A-Za-z0-9._-]+$' or p_media_type not in ('image','video')) then raise exception 'Bad media'; end if;
  p_publish_at := coalesce(p_publish_at, now());
  if p_publish_at > now() + interval '120 days' then raise exception 'That date is too far ahead'; end if;
  select id into live_id from public.club_posts where kind=p_kind and publish_at<=now() order by publish_at desc, created_at desc limit 1;
  with gone as (
    delete from public.club_posts where kind=p_kind and id is distinct from live_id returning media_path
  ) select coalesce(array_agg(media_path) filter (where media_path is not null), '{}') into old_paths from gone;
  insert into public.club_posts(kind,body,media_path,media_type,publish_at,wa_sent,to_app,to_wa,to_fb,to_ig)
    values (p_kind, left(coalesce(p_body,''),2000), p_media_path, p_media_type, p_publish_at,
      (p_kind='general' or not coalesce(p_to_wa,true)), coalesce(p_to_app,true), coalesce(p_to_wa,true), coalesce(p_to_fb,true), coalesce(p_to_ig,true))
    returning id into new_id;
  return jsonb_build_object('id', new_id, 'delete', to_jsonb(old_paths));
end $function$
;

CREATE OR REPLACE FUNCTION public.club_post_delete(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mp text;
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  delete from public.club_posts where id=p_id returning media_path into mp;
  return mp;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_post_mark_sent(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
  update public.club_posts set wa_sent=true where id=p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_publish(p_label text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v integer; nav jsonb; hl jsonb;
begin
  if club_private.my_role() is null or club_private.my_role() not in ('master','editor') then raise exception 'Not allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(7710001);
  select data into nav from public.club_draft where key = 'nav';
  select data into hl  from public.club_draft where key = 'helplines';
  if nav is null or not jsonb_path_exists(nav, '$.tabs[*] ? (@.id == "help" && @.on == true)') then
    raise exception 'The Help tab must stay switched on.' using errcode = '23514';
  end if;
  if hl is null or not jsonb_path_exists(hl, '$.items[*] ? (@.id == "999")') then
    raise exception 'The 999 entry must stay on the Help page.' using errcode = '23514';
  end if;
  select coalesce(max(version), 0) + 1 into v from public.club_versions;
  insert into public.club_published (key, data, version, updated_at)
  select key, data, v, now() from public.club_draft
  on conflict (key) do update set data = excluded.data, version = excluded.version, updated_at = excluded.updated_at;
  insert into public.club_versions (version, label, note, snapshot, created_by)
  select v, nullif(left(trim(coalesce(p_label, '')), 80), ''), nullif(left(trim(coalesce(p_note, '')), 400), ''),
         (select jsonb_object_agg(key, data) from public.club_draft), (select auth.uid());
  return v;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.club_push_due_posts()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record;
begin
  for r in update public.club_posts set push_notified = true
    where kind='session' and to_wa is not false and not wa_sent and not push_notified and publish_at <= now() and publish_at > created_at + interval '2 minutes'
    returning id loop
    perform net.http_post(url := 'https://lycxezozibarezcwlrrd.supabase.co/functions/v1/push-send',
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('action','post','post_id',r.id));
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_push_get(p_endpoint text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select prefs from public.club_push_subs where endpoint = p_endpoint $function$
;

CREATE OR REPLACE FUNCTION public.club_push_on_msg()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform net.http_post(url := 'https://lycxezozibarezcwlrrd.supabase.co/functions/v1/push-send',
    headers := jsonb_build_object('Content-Type','application/json'),
    body := jsonb_build_object('action','notify','msg_id',new.id));
  return new;
exception when others then return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_push_prefs(p_endpoint text, p_prefs jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ update public.club_push_subs set prefs = p_prefs where endpoint = p_endpoint $function$
;

CREATE OR REPLACE FUNCTION public.club_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_kind text, p_token uuid, p_prefs jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; uid uuid := auth.uid();
begin
  if p_endpoint is null or p_endpoint !~ '^https://' then raise exception 'Bad subscription'; end if;
  if p_kind = 'admin' then
    if club_private.my_role() is null then raise exception 'Organiser sign-in required' using errcode='42501'; end if;
    insert into public.club_push_subs(endpoint,p256dh,auth,kind,user_id,prefs) values (p_endpoint,p_p256dh,p_auth,'admin',uid,coalesce(p_prefs,'{}'))
      on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth, kind='admin', user_id=excluded.user_id, chat_id=null, prefs=coalesce(p_prefs, public.club_push_subs.prefs);
  else
    cid := public.club_chat_find(p_token, true);
    insert into public.club_push_subs(endpoint,p256dh,auth,kind,chat_id,user_id,prefs) values (p_endpoint,p_p256dh,p_auth,'member',cid,uid,coalesce(p_prefs,'{}'))
      on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth, kind='member', chat_id=excluded.chat_id, user_id=excluded.user_id, prefs=coalesce(p_prefs, public.club_push_subs.prefs);
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_push_unsubscribe(p_endpoint text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ delete from public.club_push_subs where endpoint = p_endpoint $function$
;

CREATE OR REPLACE FUNCTION public.club_remove_admin(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if club_private.my_role() is distinct from 'master' then raise exception 'Only the master can change the team' using errcode = '42501'; end if;
  if (select role from public.club_admins where user_id = p_user) = 'master'
     and (select count(*) from public.club_admins where role = 'master') <= 1 then
    raise exception 'There must always be one master.' using errcode = '23514';
  end if;
  delete from public.club_admins where user_id = p_user;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.club_request_access(p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare em text;
begin
  if auth.uid() is null then raise exception 'Please sign in first.' using errcode='42501'; end if;
  if exists (select 1 from public.club_admins where user_id = auth.uid()) then return; end if;
  select u.email into em from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if em is null then raise exception 'Confirm your email first.' using errcode='22023'; end if;
  insert into public.club_access_requests (user_id, email, name, status, notified)
  values (auth.uid(), lower(em), left(trim(coalesce(p_name,'')),60), 'pending', false)
  on conflict (user_id) do update set name = excluded.name, status = 'pending', requested_at = now(), notified = false
    where public.club_access_requests.status <> 'pending';
  begin
    perform net.http_post(url := 'https://lycxezozibarezcwlrrd.supabase.co/functions/v1/push-send',
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('action','access','user_id',auth.uid()));
  exception when others then null; end;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_restore_to_draft(p_version integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare snap jsonb;
begin
  if club_private.my_role() is distinct from 'master' then raise exception 'Only the master can restore a version' using errcode = '42501'; end if;
  select snapshot into snap from public.club_versions where version = p_version;
  if snap is null then raise exception 'No such version' using errcode = '22023'; end if;
  insert into public.club_draft (key, data, updated_at, updated_by)
  select e.key, e.value, now(), (select auth.uid()) from jsonb_each(snap) e
  on conflict (key) do update set data = excluded.data, updated_at = now(), updated_by = excluded.updated_by;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.club_save_draft(p_key text, p_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r text := club_private.my_role();
begin
  if r is null then raise exception 'Organiser sign-in required' using errcode = '42501'; end if;
  if r not in ('master','editor') then raise exception 'Your account can post and reply, but not change the app''s pages' using errcode = '42501'; end if;
  if not (p_key = any (array['brand','session','this_week','notices','home','first_night','tools','prompts','helplines','links','footer','nav','features'])) then raise exception 'Unknown content block: %', p_key using errcode = '22023'; end if;
  if p_key = any (array['nav','features']) and r <> 'master' then raise exception 'Only the master can change this block' using errcode = '42501'; end if;
  if p_data is null or length(p_data::text) > 60000 then raise exception 'That block is empty or too large' using errcode = '22023'; end if;
  insert into public.club_draft (key, data, updated_at, updated_by) values (p_key, p_data, now(), (select auth.uid()))
  on conflict (key) do update set data = excluded.data, updated_at = now(), updated_by = excluded.updated_by;
end; $function$
;

CREATE OR REPLACE FUNCTION public.club_set_my_username(p_username text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_username is null or lower(p_username) !~ '^[a-z0-9_]{3,20}$' then raise exception 'Use 3 to 20 letters, numbers or underscores'; end if;
  update public.club_admins set username = lower(p_username) where user_id = auth.uid();
  if not found then raise exception 'Not an organiser'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.club_social_due_posts()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record;
begin
  for r in select id from public.club_posts where (to_fb or to_ig) and not social_claimed and publish_at <= now() and publish_at > now() - interval '2 days' loop
    perform net.http_post(url := 'https://lycxezozibarezcwlrrd.supabase.co/functions/v1/meta-post', headers := jsonb_build_object('Content-Type','application/json'), body := jsonb_build_object('action','publish','post_id',r.id));
  end loop;
end $function$
;

/* ---------- triggers ---------- */

create trigger club_push_on_msg after insert on public.club_chat_msgs for each row execute function public.club_push_on_msg();
create trigger club_auto_reply after insert on public.club_chat_msgs for each row when (new.sender = 'member') execute function public.club_chat_auto_reply();

/* ---------- row level security: a table with no policy below is reachable only through the functions ---------- */

alter table public.club_admins enable row level security;
alter table public.club_published enable row level security;
alter table public.club_draft enable row level security;
alter table public.club_versions enable row level security;
alter table public.club_posts enable row level security;
alter table public.club_messages enable row level security;
alter table public.club_members enable row level security;
alter table public.club_signup_log enable row level security;
alter table public.club_chats enable row level security;
alter table public.club_chat_msgs enable row level security;
alter table public.club_invites enable row level security;
alter table public.club_push_keys enable row level security;
alter table public.club_push_subs enable row level security;
alter table public.club_user_prefs enable row level security;
alter table public.club_backups enable row level security;
alter table public.club_access_requests enable row level security;

create policy club_admins_read on public.club_admins for select to authenticated using ((user_id = (select auth.uid())) or ((select club_private.my_role()) = 'master'));
create policy club_published_read on public.club_published for select to anon, authenticated using (true);
create policy club_draft_read on public.club_draft for select to authenticated using ((select club_private.my_role()) is not null);
create policy club_versions_read on public.club_versions for select to authenticated using ((select club_private.my_role()) is not null);
create policy posts_public_session on public.club_posts for select to anon, authenticated using ((kind = 'session') and to_app and (publish_at <= now()));
create policy posts_admin_read on public.club_posts for select to authenticated using ((select club_private.my_role()) is not null);
create policy msgs_admin_read on public.club_messages for select to authenticated using ((select club_private.my_role()) is not null);
create policy up_select on public.club_user_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy up_insert on public.club_user_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy up_update on public.club_user_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

/* ---------- who may use what ---------- */

grant usage on schema club_private to authenticated;
revoke all on function club_private.my_role() from public;
grant execute on function club_private.my_role() to authenticated;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant select on public.club_published to anon, authenticated;
grant select on public.club_admins, public.club_draft, public.club_versions to authenticated;
grant all on public.club_messages, public.club_user_prefs to authenticated;
grant all on public.club_posts to anon, authenticated;
revoke all on sequence public.club_chat_msgs_id_seq from anon, authenticated;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- anyone, signed in or not (the organiser ones check the caller's role inside)
grant execute on function
  public.club_chat_delete(uuid), public.club_chat_get(uuid, boolean), public.club_chat_list(), public.club_chat_reply(uuid, text),
  public.club_chat_send(uuid, text, text), public.club_chat_thread(uuid), public.club_chat_unread(uuid), public.club_chat_unread_count(),
  public.club_message_get(uuid), public.club_message_send(text, text, text),
  public.club_push_get(text), public.club_push_prefs(text, jsonb), public.club_push_subscribe(text, text, text, text, uuid, jsonb), public.club_push_unsubscribe(text)
  to anon, authenticated;

-- signed-in accounts only (each one checks the caller's role inside)
grant execute on function
  public.club_access_count(), public.club_access_decide(uuid, text, boolean), public.club_access_list(), public.club_add_admin(text, text),
  public.club_backup_get(bigint), public.club_backup_list(), public.club_backup_now(), public.club_discard_draft(),
  public.club_message_delete(uuid), public.club_message_reply(uuid, text, boolean), public.club_my_access(),
  public.club_post_create(text, text, text, text, timestamp with time zone, boolean, boolean, boolean, boolean), public.club_post_delete(uuid), public.club_post_mark_sent(uuid),
  public.club_publish(text, text), public.club_remove_admin(uuid), public.club_request_access(text), public.club_restore_to_draft(integer),
  public.club_save_draft(text, jsonb), public.club_set_my_username(text)
  to authenticated;

/* ---------- pictures and videos for posts ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-media', 'club-media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;
create policy club_media_admin_write on storage.objects for insert to authenticated with check ((bucket_id = 'club-media') and ((select club_private.my_role()) is not null));
create policy club_media_admin_delete on storage.objects for delete to authenticated using ((bucket_id = 'club-media') and ((select club_private.my_role()) is not null));

/* ---------- timers: every minute, send whatever has come due ---------- */

select cron.schedule('club-push-due-posts', '* * * * *', 'select public.club_push_due_posts()');
select cron.schedule('club-social-due-posts', '* * * * *', 'select public.club_social_due_posts()');
