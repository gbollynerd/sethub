-- 0048: set logo or school logo.
--
-- 1. sets.logo_choice says which logo a set shows: 'school' (default) or
--    'set'. app.set_logo() resolves it: the chosen one when it exists, then
--    the other, so a set never shows nothing when either logo is there.
-- 2. set_school_logo(set, url) lets a set admin add the school's logo when
--    the school has none. Schools are shared by every set, so replacing or
--    removing an existing school logo is left to platform admins.
-- 3. my_communities and preview_invite return the resolved logo.

alter table sets add column if not exists logo_choice text not null default 'school';
alter table sets drop constraint if exists sets_logo_choice_check;
alter table sets add constraint sets_logo_choice_check check (logo_choice in ('school', 'set'));

create or replace function app.set_logo(p_choice text, p_set_logo text, p_school_logo text)
returns text language sql immutable as $$
  select case when p_choice = 'set' then coalesce(p_set_logo, p_school_logo)
              else coalesce(p_school_logo, p_set_logo) end;
$$;

create or replace function public.set_school_logo(p_set uuid, p_url text)
returns text language plpgsql security definer set search_path = public, app as $$
declare
  s sets;
  inst institutions;
  v_prefix text;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into s from sets where id = p_set;
  if not found then raise exception 'Set not found.'; end if;
  if not (app.is_set_owner(p_set) or app.has_perm(p_set, 'settings.manage') or app.is_platform_admin()) then
    raise exception 'Only set administrators can change the school logo.';
  end if;
  select * into inst from institutions where id = s.institution_id for update;

  if inst.logo_url is not null and not app.is_platform_admin() then
    raise exception '% already has a logo. Contact SetHub support to change it.', inst.name;
  end if;
  if p_url is null then
    if not app.is_platform_admin() then raise exception 'Contact SetHub support to remove a school logo.'; end if;
  else
    -- Only images uploaded for this set to the public branding bucket.
    v_prefix := '/storage/v1/object/public/branding/' || p_set::text || '/';
    if position(v_prefix in p_url) = 0 or p_url !~ '^https://' or p_url ~ '["''()\\[:space:]]' then
      raise exception 'Upload the logo through SetHub.';
    end if;
  end if;

  update institutions set logo_url = p_url where id = inst.id;
  return p_url;
end $$;
revoke all on function public.set_school_logo(uuid, text) from public, anon;
grant execute on function public.set_school_logo(uuid, text) to authenticated;

create or replace function public.my_communities()
returns table (
  membership_id uuid, set_id uuid, set_name text, set_slug text, graduation_year int,
  institution_id uuid, institution_name text, institution_short text,
  institution_type institution_type, logo_url text, member_count int,
  status membership_status, is_owner boolean, departments_enabled boolean,
  department_id uuid, department_name text, unread_count int, outstanding numeric
) language sql stable security definer set search_path = public, app as $$
  select m.id, s.id, s.name, s.slug, s.graduation_year,
    i.id, i.name, coalesce(i.short_name, i.name), i.type,
    app.set_logo(s.logo_choice, s.logo_url, i.logo_url), s.member_count,
    m.status, (s.owner_id = auth.uid()), s.departments_enabled,
    d.id, d.name,
    (select count(*)::int from messages ms
       join channels c on c.id = ms.channel_id
       join channel_members cm on cm.channel_id = c.id and cm.membership_id = m.id
      where c.set_id = s.id and ms.created_at > coalesce(cm.last_read_at, m.joined_at)
        and ms.author_id <> auth.uid()),
    coalesce((select sum(a.balance) from dues_assignments a
               where a.membership_id = m.id and a.balance > 0), 0)
  from set_memberships m
  join sets s on s.id = m.set_id
  join institutions i on i.id = s.institution_id
  left join set_departments d on d.id = m.department_id
  where m.user_id = auth.uid() and m.status in ('active','pending')
  order by m.last_active_at desc nulls last, s.graduation_year desc;
$$;

create or replace function public.preview_invite(p_token text)
returns table (invite_id uuid, scope invite_scope, set_id uuid, set_name text, institution_name text,
               institution_logo text, graduation_year integer, department_id uuid, department_name text,
               member_count integer, is_valid boolean, reason text)
language sql security definer set search_path = public, app as $$
  select i.id, i.scope, s.id, s.name, inst.name, app.set_logo(s.logo_choice, s.logo_url, inst.logo_url), s.graduation_year,
    d.id, d.name, s.member_count,
    (i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
      and (i.max_uses is null or i.use_count < i.max_uses)),
    case
      when i.revoked_at is not null then 'This invite has been revoked.'
      when i.expires_at is not null and i.expires_at <= now() then 'This invite has expired.'
      when i.max_uses is not null and i.use_count >= i.max_uses then 'This invite has been fully used.'
      else null end
  from invites i
  join sets s on s.id = i.set_id
  join institutions inst on inst.id = s.institution_id
  left join set_departments d on d.id = i.department_id
  where i.token = p_token or i.code = upper(p_token);
$$;
