-- 0050: review school suggestions from /platform.
--
-- review_school_recommendation(id, action, …) is the one call behind the
-- School suggestions tab. Platform admins only.
--   approve: optionally correct name / type / city / state first, then add
--            the school to the directory (approve_school_recommendation).
--   reject:  needs a note of at least 5 characters, which the member sees.
--   link:    the school is already listed; point the suggestion at it.
-- The member gets an in-app notification either way.

create or replace function public.review_school_recommendation(
  p_id uuid,
  p_action text,
  p_name text default null,
  p_type institution_type default null,
  p_city text default null,
  p_state text default null,
  p_note text default null,
  p_institution uuid default null
) returns uuid language plpgsql security definer set search_path = public, app, extensions as $$
declare
  r school_recommendations;
  inst institutions;
  v_inst uuid;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not app.is_platform_admin() then
    raise exception 'Only SetHub admins can review school suggestions.';
  end if;
  select * into r from school_recommendations where id = p_id for update;
  if not found then raise exception 'Suggestion not found.'; end if;
  if r.status in ('verified', 'rejected') then
    raise exception 'This suggestion has already been reviewed.';
  end if;

  if p_action = 'approve' then
    if nullif(trim(coalesce(p_name, '')), '') is not null or p_type is not null
       or p_city is not null or p_state is not null then
      update school_recommendations
         set name  = coalesce(nullif(trim(p_name), ''), name),
             type  = coalesce(p_type, type),
             city  = case when p_city  is null then city  else nullif(trim(p_city), '') end,
             state = case when p_state is null then state else nullif(trim(p_state), '') end
       where id = p_id;
    end if;
    v_inst := approve_school_recommendation(p_id);
    update school_recommendations set review_note = v_note where id = p_id;
    select * into inst from institutions where id = v_inst;
    insert into notifications (user_id, kind, title, body, icon, href, actor_id, source_type, source_id)
    values (r.submitted_by, 'school.suggestion_approved',
            inst.name || ' is now on SetHub',
            coalesce(v_note, 'Thanks for suggesting it. You can now find or start your set there.'),
            'school', '/onboarding/join', auth.uid(), 'school_recommendation', p_id);
    return v_inst;

  elsif p_action = 'reject' then
    if v_note is null or length(v_note) < 5 then
      raise exception 'Add a short reason for the member (at least 5 characters).';
    end if;
    update school_recommendations
       set status = 'rejected', review_note = v_note, reviewed_by = auth.uid(), reviewed_at = now()
     where id = p_id;
    insert into notifications (user_id, kind, title, body, icon, href, actor_id, source_type, source_id)
    values (r.submitted_by, 'school.suggestion_rejected',
            'We couldn''t add ' || r.name, v_note,
            'school', '/onboarding/recommend', auth.uid(), 'school_recommendation', p_id);
    return null;

  elsif p_action = 'link' then
    select * into inst from institutions where id = p_institution;
    if not found then raise exception 'Choose the school that''s already listed.'; end if;
    update school_recommendations
       set status = 'verified', institution_id = inst.id,
           review_note = coalesce(v_note, 'Already on SetHub as ' || inst.name || '.'),
           reviewed_by = auth.uid(), reviewed_at = now()
     where id = p_id;
    insert into notifications (user_id, kind, title, body, icon, href, actor_id, source_type, source_id)
    values (r.submitted_by, 'school.suggestion_linked',
            inst.name || ' is already on SetHub',
            coalesce(v_note, 'Your suggestion matched a school that''s already listed. Search for it to find your set.'),
            'school', '/onboarding/join', auth.uid(), 'school_recommendation', p_id);
    return inst.id;
  end if;

  raise exception 'Unknown action.';
end $$;
revoke all on function public.review_school_recommendation(uuid, text, text, institution_type, text, text, text, uuid) from public, anon;
grant execute on function public.review_school_recommendation(uuid, text, text, institution_type, text, text, text, uuid) to authenticated;
