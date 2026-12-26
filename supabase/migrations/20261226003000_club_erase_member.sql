-- Account deletion. Run on the live project before deploying member-auth.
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

revoke all on function public.club_erase_member(uuid) from public, anon, authenticated;
grant execute on function public.club_erase_member(uuid) to service_role;
