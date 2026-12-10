-- Bloodline Esports Host/PT portal — initial Supabase schema draft.
-- Review in a test Supabase project before production use.
-- Phone OTP is handled by Supabase Auth; phone numbers are not duplicated in public.profiles.

create extension if not exists pgcrypto;

do $$ begin
  create type public.staff_role as enum ('host', 'pt_maker', 'both');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lobby_category as enum ('B2B 6', 'B2B 4', 'B2B 3');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.work_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  staff_code text not null unique,
  full_name text not null,
  ign text,
  upi_id text,
  role public.staff_role not null,
  is_admin boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  phone_number text not null,
  role public.staff_role not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create unique index if not exists staff_invitations_one_unused_phone
  on public.staff_invitations(phone_number) where used_at is null;

create table if not exists public.rate_cards (
  category public.lobby_category primary key,
  host_rate numeric(10,2) not null check (host_rate >= 0),
  pt_rate numeric(10,2) not null check (pt_rate >= 0),
  full_mgm_rate numeric(10,2) not null check (full_mgm_rate >= 0),
  pp_clear_rate numeric(10,2) not null check (pp_clear_rate >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.rate_cards(category, host_rate, pt_rate, full_mgm_rate, pp_clear_rate)
values
  ('B2B 6', 25, 10, 37, 1),
  ('B2B 4', 17, 8, 26, 1),
  ('B2B 3', 14, 6, 21, 1)
on conflict (category) do nothing;

create table if not exists public.lobbies (
  id uuid primary key default gen_random_uuid(),
  lobby_date date not null,
  lobby_time time not null,
  lobby_code text not null,
  category public.lobby_category not null,
  created_by uuid not null references public.profiles(id),
  host_user_id uuid references public.profiles(id),
  pt_user_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (length(trim(lobby_code)) > 0)
);
create unique index if not exists lobbies_unique_identity
  on public.lobbies(lobby_date, lobby_time, upper(trim(lobby_code)));
create index if not exists lobbies_date_time_idx on public.lobbies(lobby_date, lobby_time);

create table if not exists public.work_submissions (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies(id),
  staff_user_id uuid not null references public.profiles(id),
  role_submitted text not null check (role_submitted in ('host', 'pt_maker', 'both')),
  matches_count integer not null check (matches_count >= 0),
  pp_clear_count integer not null default 0 check (pp_clear_count >= 0),
  hosted_work_link text,
  base_rate_snapshot numeric(10,2) not null check (base_rate_snapshot >= 0),
  pp_rate_snapshot numeric(10,2) not null check (pp_rate_snapshot >= 0),
  requested_amount numeric(10,2) not null check (requested_amount >= 0),
  approved_amount numeric(10,2) not null default 0 check (approved_amount >= 0),
  status public.work_status not null default 'pending',
  rejection_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(lobby_id, staff_user_id)
);
create index if not exists work_submissions_staff_date_idx on public.work_submissions(staff_user_id, created_at desc);
create index if not exists work_submissions_status_idx on public.work_submissions(status, created_at desc);

create table if not exists public.work_proofs (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.work_submissions(id) on delete cascade,
  storage_path text not null,
  original_filename text not null,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.weekly_payments (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references public.profiles(id),
  week_start date not null,
  week_end date not null,
  total_amount numeric(10,2) not null check (total_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  payment_reference text,
  recorded_by uuid references public.profiles(id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (week_end >= week_start)
);

create table if not exists public.weekly_payment_items (
  payment_id uuid not null references public.weekly_payments(id) on delete cascade,
  submission_id uuid not null unique references public.work_submissions(id),
  primary key(payment_id, submission_id)
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true and p.is_active = true); $$;

-- Profiles can be read by their owner; admins can read all. Only safe profile fields may be changed by staff.
alter table public.profiles enable row level security;
alter table public.staff_invitations enable row level security;
alter table public.rate_cards enable row level security;
alter table public.lobbies enable row level security;
alter table public.work_submissions enable row level security;
alter table public.work_proofs enable row level security;
alter table public.weekly_payments enable row level security;
alter table public.weekly_payment_items enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Trigger prevents staff changing sensitive role/admin/activation/staff-code fields via profile updates.
create or replace function public.guard_profile_sensitive_fields()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.is_admin is distinct from old.is_admin
       or new.is_active is distinct from old.is_active
       or new.staff_code is distinct from old.staff_code then
      raise exception 'These profile fields can only be changed by an admin';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_sensitive on public.profiles;
create trigger profiles_guard_sensitive before update on public.profiles
for each row execute function public.guard_profile_sensitive_fields();

drop policy if exists invitations_admin_only on public.staff_invitations;
create policy invitations_admin_only on public.staff_invitations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists rates_read_authenticated on public.rate_cards;
create policy rates_read_authenticated on public.rate_cards for select to authenticated using (true);
drop policy if exists rates_admin_manage on public.rate_cards;
create policy rates_admin_manage on public.rate_cards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists lobbies_read_authenticated on public.lobbies;
create policy lobbies_read_authenticated on public.lobbies for select to authenticated using (true);
-- No direct lobby INSERT/UPDATE policies: use the SECURITY DEFINER functions below.

drop policy if exists submissions_read_owner_or_admin on public.work_submissions;
create policy submissions_read_owner_or_admin on public.work_submissions for select to authenticated
  using (staff_user_id = auth.uid() or public.is_admin());
-- No direct submission INSERT/UPDATE policies: submit/review through server-side functions.

drop policy if exists proofs_read_owner_or_admin on public.work_proofs;
create policy proofs_read_owner_or_admin on public.work_proofs for select to authenticated
  using (public.is_admin() or exists(select 1 from public.work_submissions s where s.id = submission_id and s.staff_user_id = auth.uid()));
drop policy if exists proofs_insert_owner on public.work_proofs;
create policy proofs_insert_owner on public.work_proofs for insert to authenticated
  with check (uploaded_by = auth.uid() and exists(select 1 from public.work_submissions s where s.id = submission_id and s.staff_user_id = auth.uid() and s.status = 'pending'));

drop policy if exists payments_read_owner_or_admin on public.weekly_payments;
create policy payments_read_owner_or_admin on public.weekly_payments for select to authenticated
  using (staff_user_id = auth.uid() or public.is_admin());
drop policy if exists payment_items_read_owner_or_admin on public.weekly_payment_items;
create policy payment_items_read_owner_or_admin on public.weekly_payment_items for select to authenticated
  using (public.is_admin() or exists(select 1 from public.weekly_payments p where p.id = payment_id and p.staff_user_id = auth.uid()));
drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());

-- Invite-only account provisioning: attach this trigger to auth.users after setting up phone OTP.
-- Invitation phone numbers must be normalized to E.164 before being inserted.
create or replace function public.provision_invited_staff()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare inv public.staff_invitations%rowtype;
        display_name text;
        assigned_code text;
begin
  if new.phone is null then raise exception 'A verified phone number is required'; end if;
  select * into inv from public.staff_invitations
    where phone_number = new.phone and used_at is null and expires_at > now()
    order by created_at desc limit 1 for update;
  if not found then raise exception 'This phone number does not have a valid staff invitation'; end if;

  display_name := coalesce(nullif(new.raw_user_meta_data->>'full_name',''), 'Bloodline Staff');
  assigned_code := 'BL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.profiles(id, staff_code, full_name, ign, role)
  values(new.id, assigned_code, display_name, new.raw_user_meta_data->>'ign', inv.role);
  update public.staff_invitations set used_at = now() where id = inv.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_invited_staff on auth.users;
create trigger on_auth_user_created_invited_staff
after insert on auth.users for each row execute function public.provision_invited_staff();

-- Lobby creation: role automatically reserves eligible slots. Unique index blocks duplicate lobby identities.
create or replace function public.create_staff_lobby(
  p_lobby_date date, p_lobby_time time, p_lobby_code text, p_category public.lobby_category
) returns uuid language plpgsql security definer set search_path = public
as $$
declare p public.profiles%rowtype; new_id uuid;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if not found then raise exception 'Active staff profile required'; end if;
  insert into public.lobbies(lobby_date,lobby_time,lobby_code,category,created_by,host_user_id,pt_user_id)
  values(p_lobby_date,p_lobby_time,upper(trim(p_lobby_code)),p_category,p.id,
    case when p.role in ('host','both') then p.id else null end,
    case when p.role in ('pt_maker','both') then p.id else null end)
  returning id into new_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
  values(p.id,'create_lobby','lobby',new_id::text);
  return new_id;
exception when unique_violation then raise exception 'This lobby already exists. Find it on the lobby board.';
end;
$$;

-- Claiming is serialized by SELECT FOR UPDATE, preventing two accounts claiming one slot concurrently.
create or replace function public.claim_lobby_position(p_lobby_id uuid, p_position text)
returns void language plpgsql security definer set search_path = public
as $$
declare p public.profiles%rowtype; l public.lobbies%rowtype;
begin
  if p_position not in ('host','pt') then raise exception 'Invalid lobby position'; end if;
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if not found then raise exception 'Active staff profile required'; end if;
  if (p_position = 'host' and p.role = 'pt_maker') or (p_position = 'pt' and p.role = 'host') then
    raise exception 'Your staff role cannot claim that position';
  end if;
  select * into l from public.lobbies where id = p_lobby_id for update;
  if not found then raise exception 'Lobby not found'; end if;
  if p.role = 'both' and l.host_user_id is null and l.pt_user_id is null then
    update public.lobbies set host_user_id = p.id, pt_user_id = p.id where id = p_lobby_id;
  elsif p_position = 'host' then
    if l.host_user_id is not null then raise exception 'Host position is already filled'; end if;
    update public.lobbies set host_user_id = p.id where id = p_lobby_id;
  else
    if l.pt_user_id is not null then raise exception 'PT position is already filled'; end if;
    update public.lobbies set pt_user_id = p.id where id = p_lobby_id;
  end if;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(p.id,'claim_lobby_position','lobby',p_lobby_id::text,jsonb_build_object('position',p_position));
end;
$$;

create or replace function public.release_lobby_position(p_lobby_id uuid, p_position text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_position = 'host' then update public.lobbies set host_user_id = null where id = p_lobby_id;
  elsif p_position = 'pt' then update public.lobbies set pt_user_id = null where id = p_lobby_id;
  else raise exception 'Invalid lobby position'; end if;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),'release_lobby_position','lobby',p_lobby_id::text,jsonb_build_object('position',p_position));
end;
$$;

-- One work submission per staff member per lobby. Base rates are currently treated as per lobby submission;
-- PP Clear adds ₹1 per reported clear. Confirm these rate units before production payroll.
create or replace function public.submit_lobby_work(
  p_lobby_id uuid, p_matches_count integer, p_pp_clear_count integer, p_hosted_work_link text default null
) returns uuid language plpgsql security definer set search_path = public
as $$
declare p public.profiles%rowtype; l public.lobbies%rowtype; r public.rate_cards%rowtype;
        submitted_role text; base_amount numeric(10,2); requested numeric(10,2); new_id uuid;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if not found then raise exception 'Active staff profile required'; end if;
  select * into l from public.lobbies where id = p_lobby_id;
  if not found then raise exception 'Lobby not found'; end if;
  if l.host_user_id = p.id and l.pt_user_id = p.id then submitted_role := 'both'; base_amount := (select full_mgm_rate from public.rate_cards where category = l.category and active);
  elsif l.host_user_id = p.id then submitted_role := 'host'; base_amount := (select host_rate from public.rate_cards where category = l.category and active);
  elsif l.pt_user_id = p.id then submitted_role := 'pt_maker'; base_amount := (select pt_rate from public.rate_cards where category = l.category and active);
  else raise exception 'You are not assigned to this lobby'; end if;
  if p_matches_count < 0 or p_pp_clear_count < 0 then raise exception 'Counts cannot be negative'; end if;
  select * into r from public.rate_cards where category = l.category and active;
  requested := base_amount + (p_pp_clear_count * r.pp_clear_rate);
  insert into public.work_submissions(lobby_id,staff_user_id,role_submitted,matches_count,pp_clear_count,hosted_work_link,base_rate_snapshot,pp_rate_snapshot,requested_amount)
  values(l.id,p.id,submitted_role,p_matches_count,p_pp_clear_count,nullif(trim(p_hosted_work_link),''),base_amount,r.pp_clear_rate,requested)
  returning id into new_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
  values(p.id,'submit_work','work_submission',new_id::text);
  return new_id;
end;
$$;

create or replace function public.review_work_submission(p_submission_id uuid, p_approved boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public
as $$
declare s public.work_submissions%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  select * into s from public.work_submissions where id = p_submission_id for update;
  if not found then raise exception 'Submission not found'; end if;
  update public.work_submissions set status = case when p_approved then 'approved'::public.work_status else 'rejected'::public.work_status end,
    approved_amount = case when p_approved then requested_amount else 0 end,
    rejection_reason = case when p_approved then null else coalesce(nullif(trim(p_reason),''),'Please resubmit valid proof.') end,
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_submission_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_approved then 'approve_work' else 'reject_work' end,'work_submission',p_submission_id::text,jsonb_build_object('reason',p_reason));
end;
$$;

-- RPCs are callable by authenticated staff; each function checks the caller's identity and role.
grant execute on function public.is_admin() to authenticated;
grant execute on function public.create_staff_lobby(date,time,text,public.lobby_category) to authenticated;
grant execute on function public.claim_lobby_position(uuid,text) to authenticated;
grant execute on function public.release_lobby_position(uuid,text) to authenticated;
grant execute on function public.submit_lobby_work(uuid,integer,integer,text) to authenticated;
grant execute on function public.review_work_submission(uuid,boolean,text) to authenticated;

-- Bootstrap: create the first admin manually in the Supabase SQL editor after signing that phone in.
-- Example (replace with the real auth user UUID, and run only from the trusted SQL editor):
-- update public.profiles set is_admin = true where id = 'YOUR-AUTH-USER-UUID';
