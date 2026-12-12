-- Audit log, recorded by the database. Before this, only a handful of screens
-- called log_audit, so most admin actions (approving a payment, assigning a
-- role, appointing an officer...) left no trace. These triggers log every
-- meaningful change whichever screen, RPC or integration makes it.
--
-- Action names are "<category>.<verb>"; the category drives the audit page's
-- filter: finance, member, role, exco, invite, department, group, channel,
-- content, election, resource, moderation, set.

-- Write one entry. Never blocks the change it describes.
create or replace function app.audit_write(
  p_set uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_label text, p_summary text, p_dept uuid default null,
  p_before jsonb default null, p_after jsonb default null
) returns void language plpgsql security definer set search_path = public, app as $$
declare v_name text;
begin
  if p_set is null then return; end if;
  if auth.uid() is not null then
    select display_name into v_name from profiles where id = auth.uid();
  end if;
  insert into audit_log (set_id, department_id, actor_id, actor_name, action, entity_type,
                         entity_id, entity_label, summary, before_data, after_data)
  values (p_set, p_dept, auth.uid(), coalesce(v_name, case when auth.uid() is null then 'SetHub (automatic)' end),
          left(p_action, 80), left(p_entity_type, 60), p_entity_id,
          left(p_label, 200), left(p_summary, 1000), p_before, p_after);
exception when others then
  raise warning 'audit_write failed: %', sqlerrm;
end $$;

create or replace function app.member_label(p_membership uuid)
returns text language sql stable security definer set search_path = public, app as $$
  select coalesce(p.display_name, 'A member') from set_memberships m
    left join profiles p on p.id = m.user_id where m.id = p_membership;
$$;

create or replace function app.money_label(p_amount numeric, p_currency text)
returns text language sql immutable as $$
  select coalesce(case upper(coalesce(p_currency, 'NGN'))
    when 'NGN' then '₦' when 'USD' then '$' when 'GBP' then '£' when 'EUR' then '€'
    when 'GHS' then 'GH₵' when 'KES' then 'KSh ' when 'ZAR' then 'R' else upper(p_currency) || ' ' end, '')
    || to_char(coalesce(p_amount, 0), 'FM999,999,999,990.##');
$$;

create or replace function app.audit_trigger()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  r jsonb := coalesce(n, o);
  v_set uuid; v_dept uuid := nullif(r->>'department_id', '')::uuid;
  v_id uuid := (r->>'id')::uuid;
  t text; label text; who text;
  changed boolean;
begin
  -- ── Finance ──────────────────────────────────────────────────────────────
  if tg_table_name = 'payments' then
    v_set := (r->>'set_id')::uuid;
    who := coalesce(nullif(r->>'payer_name', ''), app.member_label((r->>'membership_id')::uuid), 'A member');
    label := who || ' · ' || app.money_label((r->>'amount')::numeric, r->>'currency')
      || coalesce(' · ' || (select title from dues where id = (r->>'dues_id')::uuid), '');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.payment_recorded', 'payment', v_id, label,
        case when r->>'status' = 'confirmed' then 'Payment recorded and confirmed' else 'Payment recorded, waiting for confirmation' end, v_dept);
    elsif tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' then
      t := case n->>'status' when 'confirmed' then 'finance.payment_confirmed' when 'failed' then 'finance.payment_rejected'
             when 'refunded' then 'finance.payment_refunded' when 'waived' then 'finance.payment_waived' else 'finance.payment_updated' end;
      perform app.audit_write(v_set, t, 'payment', v_id, label,
        case n->>'status' when 'confirmed' then 'Payment approved' when 'failed' then 'Payment not approved' || coalesce(': ' || nullif(n->>'rejected_reason', ''), '')
          else 'Payment status changed from ' || (o->>'status') || ' to ' || (n->>'status') end,
        v_dept, jsonb_build_object('status', o->>'status'), jsonb_build_object('status', n->>'status'));
    elsif tg_op = 'UPDATE' and (n->>'amount') is distinct from (o->>'amount') then
      perform app.audit_write(v_set, 'finance.payment_updated', 'payment', v_id, label,
        'Amount changed from ' || app.money_label((o->>'amount')::numeric, o->>'currency'), v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.payment_deleted', 'payment', v_id, label, 'Payment record deleted', v_dept);
    end if;

  elsif tg_table_name = 'dues' then
    v_set := (r->>'set_id')::uuid;
    label := (r->>'title') || ' · ' || app.money_label((r->>'amount')::numeric, r->>'currency');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.dues_created', 'dues', v_id, label, 'Dues created', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.dues_deleted', 'dues', v_id, label, 'Dues deleted', v_dept);
    elsif n->>'status' is distinct from o->>'status' and n->>'status' in ('closed', 'cancelled') then
      perform app.audit_write(v_set, 'finance.dues_closed', 'dues', v_id, label, 'Dues ' || (n->>'status'), v_dept);
    elsif (n->>'amount', n->>'due_date', n->>'account_id', n->>'title', n->>'status')
          is distinct from (o->>'amount', o->>'due_date', o->>'account_id', o->>'title', o->>'status') then
      perform app.audit_write(v_set, 'finance.dues_updated', 'dues', v_id, label, 'Dues details changed', v_dept,
        jsonb_build_object('amount', o->'amount', 'due_date', o->'due_date', 'account_id', o->'account_id', 'title', o->'title'),
        jsonb_build_object('amount', n->'amount', 'due_date', n->'due_date', 'account_id', n->'account_id', 'title', n->'title'));
    end if;

  elsif tg_table_name = 'dues_assignments' then
    if tg_op = 'UPDATE' and n->>'status' = 'waived' and o->>'status' is distinct from 'waived' then
      select d.set_id, d.department_id, d.title into v_set, v_dept, label from dues d where d.id = (r->>'dues_id')::uuid;
      perform app.audit_write(v_set, 'finance.dues_waived', 'dues_assignment', v_id,
        app.member_label((r->>'membership_id')::uuid) || ' · ' || label,
        'Dues waived' || coalesce(': ' || nullif(n->>'waived_reason', ''), ''), v_dept);
    end if;

  elsif tg_table_name = 'expenses' then
    v_set := (r->>'set_id')::uuid;
    label := (r->>'title') || ' · ' || app.money_label((r->>'amount')::numeric, r->>'currency');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.expense_recorded', 'expense', v_id, label, 'Expense recorded', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.expense_deleted', 'expense', v_id, label, 'Expense deleted', v_dept);
    elsif n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'finance.expense_' || (n->>'status'), 'expense', v_id, label,
        case n->>'status' when 'approved' then 'Expense approved' when 'rejected' then 'Expense rejected' || coalesce(': ' || nullif(n->>'rejected_reason', ''), '')
          when 'paid' then 'Expense marked paid' when 'void' then 'Expense voided' else 'Expense ' || (n->>'status') end, v_dept);
    elsif (n->>'amount', n->>'title') is distinct from (o->>'amount', o->>'title') then
      perform app.audit_write(v_set, 'finance.expense_updated', 'expense', v_id, label, 'Expense details changed', v_dept);
    end if;

  elsif tg_table_name = 'finance_accounts' then
    v_set := (r->>'set_id')::uuid;
    label := (r->>'name') || coalesce(' · ' || nullif(r->>'bank_name', ''), '');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.account_added', 'finance_account', v_id, label, 'Payment account added', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.account_deleted', 'finance_account', v_id, label, 'Payment account deleted', v_dept);
    elsif (n->>'account_number', n->>'account_name', n->>'bank_name', n->>'name') is distinct from (o->>'account_number', o->>'account_name', o->>'bank_name', o->>'name') then
      perform app.audit_write(v_set, 'finance.account_updated', 'finance_account', v_id, label,
        case when n->>'account_number' is distinct from o->>'account_number' then 'Account number changed' else 'Account details changed' end, v_dept);
    elsif n->>'is_active' is distinct from o->>'is_active' then
      perform app.audit_write(v_set, 'finance.account_' || case when (n->>'is_active')::boolean then 'reactivated' else 'deactivated' end,
        'finance_account', v_id, label, case when (n->>'is_active')::boolean then 'Account switched on' else 'Account switched off' end, v_dept);
    end if;

  elsif tg_table_name = 'financial_statements' then
    v_set := (r->>'set_id')::uuid; label := r->>'title';
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.statement_uploaded', 'statement', v_id, label, 'Statement uploaded', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.statement_deleted', 'statement', v_id, label, 'Statement deleted', v_dept);
    elsif n->>'is_published' is distinct from o->>'is_published' then
      perform app.audit_write(v_set, 'finance.statement_' || case when (n->>'is_published')::boolean then 'published' else 'unpublished' end,
        'statement', v_id, label, case when (n->>'is_published')::boolean then 'Statement published to members' else 'Statement taken down' end, v_dept);
    end if;

  elsif tg_table_name = 'donation_campaigns' then
    v_set := (r->>'set_id')::uuid; label := r->>'title';
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'finance.campaign_created', 'campaign', v_id, label, 'Fundraising campaign created', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'finance.campaign_deleted', 'campaign', v_id, label, 'Campaign deleted', v_dept);
    elsif n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'finance.campaign_' || (n->>'status'), 'campaign', v_id, label, 'Campaign ' || (n->>'status'), v_dept);
    end if;

  -- ── Members, roles, EXCO, invites ────────────────────────────────────────
  elsif tg_table_name = 'set_memberships' then
    v_set := (r->>'set_id')::uuid; label := app.member_label(v_id);
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, case when r->>'status' = 'pending' then 'member.requested' else 'member.joined' end,
        'membership', v_id, label, case when r->>'status' = 'pending' then 'Asked to join' else 'Joined the set' end);
    elsif tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' then
      t := case
        when o->>'status' = 'pending' and n->>'status' = 'active' then 'member.approved'
        when o->>'status' = 'suspended' and n->>'status' = 'active' then 'member.reinstated'
        when n->>'status' = 'active' then 'member.restored'
        else 'member.' || (n->>'status') end;
      perform app.audit_write(v_set, t, 'membership', v_id, label,
        case n->>'status'
          when 'active' then case o->>'status' when 'pending' then 'Join request approved' when 'suspended' then 'Suspension lifted' else 'Membership restored' end
          when 'suspended' then 'Suspended' || coalesce(': ' || nullif(n->>'suspension_reason', ''), '')
          when 'rejected' then 'Join request declined'
          when 'removed' then 'Removed from the set'
          when 'left' then 'Left the set'
          else 'Status changed to ' || (n->>'status') end,
        null, jsonb_build_object('status', o->>'status'), jsonb_build_object('status', n->>'status'));
    elsif tg_op = 'UPDATE' and (n->>'verification') is distinct from (o->>'verification') then
      perform app.audit_write(v_set, 'member.verification_changed', 'membership', v_id, label,
        'Verification set to ' || coalesce(n->>'verification', 'none'));
    end if;

  elsif tg_table_name = 'member_roles' then
    select m.set_id into v_set from set_memberships m where m.id = (r->>'membership_id')::uuid;
    select sr.name, sr.department_id into t, v_dept from set_roles sr where sr.id = (r->>'role_id')::uuid;
    label := app.member_label((r->>'membership_id')::uuid) || ' · ' || coalesce(t, 'a role');
    -- Department "member" roles come and go with department membership; skip that noise.
    if (select key from set_roles where id = (r->>'role_id')::uuid) = 'dept_member' then return null; end if;
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'role.assigned', 'member_role', v_id, label,
        case when r->>'status' = 'pending' then 'Role offered' else 'Role given' end, v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'role.removed', 'member_role', v_id, label, 'Role taken away', v_dept);
    elsif n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'role.' || (n->>'status'), 'member_role', v_id, label, 'Role ' || (n->>'status'), v_dept);
    end if;

  elsif tg_table_name = 'set_roles' then
    v_set := (r->>'set_id')::uuid; label := r->>'name';
    if tg_op = 'INSERT' then
      if auth.uid() is null then return null; end if; -- system roles seeded with a new set/department
      perform app.audit_write(v_set, 'role.created', 'role', v_id, label, 'Role created', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'role.deleted', 'role', v_id, label, 'Role deleted', v_dept);
    elsif (n->'permissions') is distinct from (o->'permissions') then
      perform app.audit_write(v_set, 'role.permissions_changed', 'role', v_id, label,
        'Permissions changed (' || jsonb_array_length(coalesce(o->'permissions', '[]')) || ' → ' || jsonb_array_length(coalesce(n->'permissions', '[]')) || ')', v_dept,
        jsonb_build_object('permissions', o->'permissions'), jsonb_build_object('permissions', n->'permissions'));
    elsif (n->>'name', n->>'description') is distinct from (o->>'name', o->>'description') then
      perform app.audit_write(v_set, 'role.updated', 'role', v_id, label, 'Role renamed or described', v_dept);
    end if;

  elsif tg_table_name = 'exco_appointments' then
    select tm.set_id into v_set from exco_terms tm where tm.id = (r->>'term_id')::uuid;
    select p.name into t from exco_positions p where p.id = (r->>'position_id')::uuid;
    label := coalesce(app.member_label((r->>'membership_id')::uuid), nullif(r->>'holder_name', ''), 'Someone') || ' · ' || coalesce(t, 'EXCO');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, case when r->>'status' = 'invited' then 'exco.invited' else 'exco.appointed' end, 'exco_appointment', v_id, label,
        case when r->>'status' = 'invited' then 'Invited to an EXCO position' else 'Appointed to an EXCO position' end);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'exco.removed', 'exco_appointment', v_id, label, 'EXCO appointment deleted');
    elsif n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'exco.' || (n->>'status'), 'exco_appointment', v_id, label,
        case n->>'status' when 'accepted' then 'Accepted the position' when 'declined' then 'Declined the position'
          when 'removed' then 'Removed from the position' || coalesce(': ' || nullif(n->>'removal_reason', ''), '') when 'completed' then 'Term completed' else n->>'status' end);
    end if;

  elsif tg_table_name = 'exco_positions' then
    v_set := (r->>'set_id')::uuid; label := r->>'name';
    if tg_op = 'INSERT' then
      if auth.uid() is null then return null; end if;
      perform app.audit_write(v_set, 'exco.position_created', 'exco_position', v_id, label, 'EXCO position added', v_dept);
    elsif tg_op = 'DELETE' or (n->>'archived_at' is not null and o->>'archived_at' is null) then
      perform app.audit_write(v_set, 'exco.position_removed', 'exco_position', v_id, label, 'EXCO position removed', v_dept);
    elsif (n->>'name', n->>'default_role_id') is distinct from (o->>'name', o->>'default_role_id') then
      perform app.audit_write(v_set, 'exco.position_updated', 'exco_position', v_id, label, 'EXCO position changed', v_dept);
    end if;

  elsif tg_table_name = 'exco_terms' then
    v_set := (r->>'set_id')::uuid; label := r->>'name';
    if tg_op = 'INSERT' then
      if auth.uid() is null then return null; end if;
      perform app.audit_write(v_set, 'exco.term_created', 'exco_term', v_id, label, 'New EXCO term');
    elsif tg_op = 'UPDATE' and (n->>'is_current')::boolean and not coalesce((o->>'is_current')::boolean, false) then
      perform app.audit_write(v_set, 'exco.term_started', 'exco_term', v_id, label, 'Made the current term');
    end if;

  elsif tg_table_name = 'invites' then
    v_set := (r->>'set_id')::uuid; label := coalesce(nullif(r->>'label', ''), r->>'code', 'Invite link');
    -- Creation is logged by create_invite(); log revocations here.
    if tg_op = 'UPDATE' and n->>'revoked_at' is not null and o->>'revoked_at' is null then
      perform app.audit_write(v_set, 'invite.revoked', 'invite', v_id, label, 'Invite link switched off', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'invite.deleted', 'invite', v_id, label, 'Invite link deleted', v_dept);
    end if;

  -- ── Departments, groups, channels ────────────────────────────────────────
  elsif tg_table_name = 'set_departments' then
    v_set := (r->>'set_id')::uuid; label := r->>'name'; v_dept := v_id;
    if tg_op = 'INSERT' then
      if auth.uid() is null then return null; end if; -- created in bulk from the school's list
      perform app.audit_write(v_set, 'department.created', 'department', v_id, label, 'Department added', v_dept);
    elsif tg_op = 'DELETE' or (n->>'archived_at' is not null and o->>'archived_at' is null) then
      perform app.audit_write(v_set, 'department.removed', 'department', v_id, label, 'Department removed', v_dept);
    elsif (n->>'name', n->>'join_policy', n->>'is_visible_to_set') is distinct from (o->>'name', o->>'join_policy', o->>'is_visible_to_set') then
      perform app.audit_write(v_set, 'department.updated', 'department', v_id, label,
        case when n->>'join_policy' is distinct from o->>'join_policy' then 'Who can join changed to ' || (n->>'join_policy') else 'Department settings changed' end, v_dept);
    end if;

  elsif tg_table_name = 'department_memberships' then
    select d.set_id, d.name into v_set, t from set_departments d where d.id = (r->>'department_id')::uuid;
    label := app.member_label((r->>'membership_id')::uuid) || ' · ' || coalesce(t, 'a department');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, case when r->>'status' = 'pending' then 'department.join_requested' else 'department.joined' end,
        'department_membership', v_id, label, case when r->>'status' = 'pending' then 'Asked to join' else 'Joined the department' end, v_dept);
    elsif tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'department.member_' || (n->>'status'), 'department_membership', v_id, label,
        case when o->>'status' = 'pending' and n->>'status' = 'active' then 'Join request approved' else 'Status changed to ' || (n->>'status') end, v_dept);
    elsif tg_op = 'UPDATE' and n->>'role' is distinct from o->>'role' then
      perform app.audit_write(v_set, 'department.role_changed', 'department_membership', v_id, label, 'Department role changed to ' || (n->>'role'), v_dept);
    end if;
    -- Leaving is logged by leave_department().

  elsif tg_table_name = 'groups' then
    v_set := (r->>'set_id')::uuid; label := r->>'name';
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'group.created', 'group', v_id, label,
        case when r->>'visibility' = 'private' then 'Private group created' else 'Open group created' end, v_dept);
    elsif tg_op = 'DELETE' or (n->>'archived_at' is not null and o->>'archived_at' is null) then
      perform app.audit_write(v_set, 'group.deleted', 'group', v_id, label, 'Group deleted', v_dept);
    elsif n->>'visibility' is distinct from o->>'visibility' then
      perform app.audit_write(v_set, 'group.visibility_changed', 'group', v_id, label,
        case when n->>'visibility' = 'private' then 'Made private' else 'Made open to all members' end, v_dept);
    elsif n->>'name' is distinct from o->>'name' then
      perform app.audit_write(v_set, 'group.renamed', 'group', v_id, label, 'Renamed from ' || (o->>'name'), v_dept);
    end if;

  elsif tg_table_name = 'group_members' then
    select g.set_id, g.department_id, g.name into v_set, v_dept, t from groups g where g.id = (r->>'group_id')::uuid;
    if v_set is null then return null; end if; -- the group itself is being deleted
    label := app.member_label((r->>'membership_id')::uuid) || ' · ' || t;
    changed := exists (select 1 from set_memberships m where m.id = (r->>'membership_id')::uuid and m.user_id = auth.uid());
    if tg_op = 'INSERT' and r->>'status' = 'active' then
      perform app.audit_write(v_set, case when changed then 'group.joined' else 'group.member_added' end, 'group_member', v_id, label,
        case when changed then 'Joined the group' else 'Added to the group as ' || (r->>'role') end, v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, case when changed then 'group.left' else 'group.member_removed' end, 'group_member', v_id, label,
        case when changed then 'Left the group' else 'Removed from the group' end, v_dept);
    elsif tg_op = 'UPDATE' and n->>'role' is distinct from o->>'role' then
      perform app.audit_write(v_set, 'group.role_changed', 'group_member', v_id, label, 'Group role changed to ' || (n->>'role'), v_dept);
    elsif tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'group.member_' || (n->>'status'), 'group_member', v_id, label, 'Group membership ' || (n->>'status'), v_dept);
    end if;

  elsif tg_table_name = 'channels' then
    v_set := (r->>'set_id')::uuid; label := '#' || (r->>'name');
    -- Channels made automatically with a group or department aren't separate admin actions.
    if tg_op = 'INSERT' then
      if auth.uid() is null or r->>'group_id' is not null or (r->>'department_id' is not null and r->>'created_by' is null) then return null; end if;
      perform app.audit_write(v_set, 'channel.created', 'channel', v_id, label,
        case when r->>'visibility' = 'private' then 'Private channel created' else 'Channel created' end, v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'channel.deleted', 'channel', v_id, label, 'Channel deleted', v_dept);
    elsif n->>'archived_at' is not null and o->>'archived_at' is null then
      perform app.audit_write(v_set, 'channel.archived', 'channel', v_id, label, 'Channel archived', v_dept);
    elsif (n->>'name', n->>'visibility') is distinct from (o->>'name', o->>'visibility') and n->>'group_id' is null then
      perform app.audit_write(v_set, 'channel.updated', 'channel', v_id, label, 'Channel name or visibility changed', v_dept);
    end if;

  -- ── Announcements, events, polls, quizzes, elections, projects ───────────
  elsif tg_table_name in ('announcements', 'events', 'polls', 'quizzes', 'elections', 'albums') then
    v_set := (r->>'set_id')::uuid;
    label := coalesce(r->>'title', r->>'question');
    t := case tg_table_name when 'announcements' then 'announcement' when 'events' then 'event' when 'polls' then 'poll'
           when 'quizzes' then 'quiz' when 'elections' then 'election' else 'album' end;
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, case when t = 'election' then 'election.created' else 'content.' || t || '_created' end, t, v_id, label,
        initcap(t) || ' created', v_dept);
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, case when t = 'election' then 'election.deleted' else 'content.' || t || '_deleted' end, t, v_id, label,
        initcap(t) || ' deleted', v_dept);
    elsif t = 'election' and n->>'stage' is distinct from o->>'stage' then
      perform app.audit_write(v_set, 'election.' || case n->>'stage' when 'published' then 'results_published' else 'stage_' || (n->>'stage') end,
        'election', v_id, label,
        case n->>'stage' when 'published' then 'Results published' when 'nominations' then 'Nominations opened' when 'voting' then 'Voting opened'
          when 'counting' then 'Voting closed' when 'cancelled' then 'Election cancelled' else 'Moved to ' || (n->>'stage') end, v_dept);
    elsif t <> 'album' and n->>'status' is distinct from o->>'status' and n->>'status' in ('closed', 'cancelled', 'published') then
      perform app.audit_write(v_set, 'content.' || t || '_' || (n->>'status'), t, v_id, label, initcap(t) || ' ' || (n->>'status'), v_dept);
    elsif t = 'announcement' and n->>'is_pinned' is distinct from o->>'is_pinned' then
      perform app.audit_write(v_set, 'content.announcement_' || case when (n->>'is_pinned')::boolean then 'pinned' else 'unpinned' end,
        t, v_id, label, case when (n->>'is_pinned')::boolean then 'Pinned' else 'Unpinned' end, v_dept);
    end if;

  elsif tg_table_name = 'election_candidates' then
    select e.set_id, e.department_id, e.title into v_set, v_dept, t
      from election_positions ep join elections e on e.id = ep.election_id where ep.id = (r->>'election_position_id')::uuid;
    label := app.member_label((r->>'membership_id')::uuid) || ' · ' || coalesce(t, 'election');
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'election.nominated', 'candidate', v_id, label, 'Nominated', v_dept);
    elsif tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'election.candidate_' || (n->>'status'), 'candidate', v_id, label,
        case n->>'status' when 'approved' then 'Nomination approved' when 'rejected' then 'Nomination rejected' when 'withdrawn' then 'Withdrew'
          when 'elected' then 'Elected' else 'Status: ' || (n->>'status') end, v_dept);
    end if;

  elsif tg_table_name = 'projects' then
    v_set := (r->>'originating_set_id')::uuid; label := r->>'title';
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'content.project_created', 'project', v_id, label, 'Project proposed');
    elsif tg_op = 'DELETE' then
      perform app.audit_write(v_set, 'content.project_deleted', 'project', v_id, label, 'Project deleted');
    elsif n->>'status' is distinct from o->>'status' then
      perform app.audit_write(v_set, 'content.project_' || (n->>'status'), 'project', v_id, label, 'Project ' || (n->>'status'));
    end if;

  -- ── Resources (photos, documents, links) ─────────────────────────────────
  elsif tg_table_name in ('documents', 'album_media', 'useful_links') then
    if tg_table_name = 'album_media' then
      select a.set_id, a.department_id, a.title into v_set, v_dept, t from albums a where a.id = (r->>'album_id')::uuid;
      if v_set is null then return null; end if;
      label := 'Photo in ' || coalesce(t, 'an album');
    else
      v_set := (r->>'set_id')::uuid; label := r->>'title';
    end if;
    t := case tg_table_name when 'documents' then 'document' when 'album_media' then 'photo' else 'link' end;
    who := coalesce(r->>'uploaded_by', r->>'created_by');
    if tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' and n->>'status' in ('approved', 'rejected') then
      perform app.audit_write(v_set, 'resource.' || t || '_' || (n->>'status'), t, v_id, label,
        case when n->>'status' = 'approved' then 'Approved and shared' else 'Not approved' || coalesce(': ' || nullif(n->>'review_note', ''), '') end, v_dept);
    elsif tg_op = 'DELETE' and who is distinct from auth.uid()::text and auth.uid() is not null then
      perform app.audit_write(v_set, 'resource.' || t || '_removed', t, v_id, label, 'Removed by an admin', v_dept);
    end if;

  -- ── Safety ───────────────────────────────────────────────────────────────
  elsif tg_table_name = 'moderation_actions' then
    v_set := (r->>'set_id')::uuid;
    select display_name into label from profiles where id = (r->>'target_user')::uuid;
    if tg_op = 'INSERT' then
      perform app.audit_write(v_set, 'moderation.' || (r->>'action'), 'moderation', v_id, coalesce(label, 'A member'),
        initcap(replace(r->>'action', '_', ' ')) || coalesce(' for ' || (r->>'duration_hours') || 'h', '') || coalesce(': ' || nullif(r->>'reason', ''), ''));
    end if;

  elsif tg_table_name = 'reports' then
    v_set := (r->>'set_id')::uuid; label := initcap(r->>'target_type') || ' report';
    if tg_op = 'UPDATE' and n->>'status' is distinct from o->>'status' and n->>'status' in ('actioned', 'dismissed') then
      perform app.audit_write(v_set, 'moderation.report_' || (n->>'status'), 'report', v_id, label,
        case when n->>'status' = 'actioned' then 'Report acted on' else 'Report dismissed' end || coalesce(': ' || nullif(n->>'resolution', ''), ''), v_dept);
    end if;

  -- ── The set itself ───────────────────────────────────────────────────────
  elsif tg_table_name = 'sets' then
    v_set := v_id; label := r->>'name';
    if tg_op = 'UPDATE' then
      if (n->>'name', n->>'description', n->>'motto') is distinct from (o->>'name', o->>'description', o->>'motto') then
        perform app.audit_write(v_set, 'set.details_changed', 'set', v_id, label, 'Name, description or motto changed');
      end if;
      if (n->>'logo_url', n->>'logo_choice', n->>'cover_url') is distinct from (o->>'logo_url', o->>'logo_choice', o->>'cover_url') then
        perform app.audit_write(v_set, 'set.branding_changed', 'set', v_id, label, 'Logo or cover changed');
      end if;
      if (n->>'join_policy', n->>'discoverable') is distinct from (o->>'join_policy', o->>'discoverable') then
        perform app.audit_write(v_set, 'set.access_changed', 'set', v_id, label, 'Who can find or join the set changed');
      end if;
      if (n->>'departments_enabled', n->>'department_required') is distinct from (o->>'departments_enabled', o->>'department_required') then
        perform app.audit_write(v_set, 'set.departments_changed', 'set', v_id, label,
          case when (n->>'departments_enabled')::boolean then 'Departments switched on' else 'Departments switched off' end);
      end if;
      if (n->'settings') is distinct from (o->'settings') then
        perform app.audit_write(v_set, 'set.settings_updated', 'set', v_id, label, 'Set settings changed');
      end if;
    end if;
  end if;

  return null;
exception when others then
  raise warning 'audit_trigger(%): %', tg_table_name, sqlerrm;
  return null;
end $$;

-- Attach to every audited table.
do $$
declare t text;
begin
  foreach t in array array[
    'payments','dues','dues_assignments','expenses','finance_accounts','financial_statements','donation_campaigns',
    'set_memberships','member_roles','set_roles','exco_appointments','exco_positions','exco_terms','invites',
    'set_departments','department_memberships','groups','group_members','channels',
    'announcements','events','polls','quizzes','elections','albums','election_candidates','projects',
    'documents','album_media','useful_links','moderation_actions','reports','sets'
  ] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit_trigger()', t);
  end loop;
end $$;

-- Faster filtering on the audit page.
create index if not exists audit_log_set_created_idx on public.audit_log (set_id, created_at desc);
create index if not exists audit_log_set_action_idx on public.audit_log (set_id, action);
