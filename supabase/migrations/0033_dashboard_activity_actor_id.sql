-- set_dashboard(): include af.actor_id in the activity feed so Home can link names to profiles.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.set_dashboard'::regproc);
  if position('af.actor_id, pr.display_name as actor' in d) = 0 then
    d := replace(d, 'pr.display_name as actor, pr.avatar_url', 'af.actor_id, pr.display_name as actor, pr.avatar_url');
    execute d;
  end if;
end $$;
