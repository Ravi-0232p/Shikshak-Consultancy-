-- SHIKSHAK CONSULTANCY Teacher Portal: additive schema only.
-- Existing teacher_profiles, leads and historical records are not modified or deleted.

create table if not exists public.teacher_portal_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  whatsapp_number text not null,
  email text not null,
  age smallint,
  primary_area text not null,
  nearby_areas text[] not null default '{}',
  qualification text,
  experience_years numeric(4,1),
  subjects text[] not null default '{}',
  classes text[] not null default '{}',
  boards text[] not null default '{}',
  teaching_modes text[] not null default '{}',
  availability text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_portal_age_check check (age is null or age between 16 and 100),
  constraint teacher_portal_experience_check check (experience_years is null or experience_years between 0 and 80)
);
alter table public.teacher_portal_profiles enable row level security;
grant select, insert, update on public.teacher_portal_profiles to authenticated;

create or replace function private.teacher_visible_leads()
returns table (
  id uuid, enquiry_ref text, class text, location text, subjects text, duration text,
  days_per_week text, timing text, fee text, gender_preference text,
  special_requirements text, mode text, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select l.id,
    coalesce(l.details->>'enquiry_id', 'REQ-' || left(l.id::text, 8)),
    coalesce(l.details->>'class', l.details->>'classes', 'Not specified'),
    coalesce(l.details->>'location', 'Location to be confirmed'),
    coalesce(l.details->>'subjects', l.details->>'subject', 'Not specified'),
    coalesce(l.details->>'duration', 'Not specified'),
    coalesce(l.details->>'days_per_week', ''),
    coalesce(l.details->>'timing', l.details->>'preferred_time', 'To be discussed'),
    coalesce(l.details->>'fee', l.details->>'monthly_fee_min', 'To be discussed'),
    coalesce(l.details->>'gender_preference', 'Not specified'),
    coalesce(l.details->>'special_requirements', l.details->>'experience', ''),
    coalesce(l.details->>'mode', l.details->>'teaching_mode', 'Home tuition'),
    l.created_at
  from public.leads l
  where auth.uid() is not null
    and l.business_id = '9f98e102-e6eb-412e-a674-f23a5d39c76f'::uuid
    and l.lead_type = 'Parent / Student'
    and l.status in ('New','Contacted','Follow-up','Qualified')
    and exists (
      select 1 from public.teacher_portal_profiles p
      where p.user_id = auth.uid()
        and (
          lower(coalesce(l.details->>'location','')) like '%' || lower(p.primary_area) || '%'
          or lower(p.primary_area) like '%' || lower(coalesce(l.details->>'location','')) || '%'
          or exists (select 1 from unnest(p.nearby_areas) a
            where lower(coalesce(l.details->>'location','')) like '%' || lower(a) || '%'
               or lower(a) like '%' || lower(coalesce(l.details->>'location','')) || '%')
        )
        and (cardinality(p.subjects) = 0 or exists (
          select 1 from unnest(p.subjects) s
          where lower(s) = 'all subjects'
             or lower(coalesce(l.details->>'subjects', l.details->>'subject','')) like '%' || lower(s) || '%'))
        and (cardinality(p.classes) = 0 or exists (
          select 1 from unnest(p.classes) c
          where lower(coalesce(l.details->>'class', l.details->>'classes','')) like '%' || lower(c) || '%'))
    );
$$;
revoke all on function private.teacher_visible_leads() from public, anon;
grant execute on function private.teacher_visible_leads() to authenticated;

create or replace view public.teacher_visible_leads
with (security_invoker = true, security_barrier = true)
as select * from private.teacher_visible_leads();
revoke all on public.teacher_visible_leads from public, anon;
grant select on public.teacher_visible_leads to authenticated;

create table if not exists public.teacher_interest_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  status text not null default 'New' check (status in ('New','Contacted','Closed')),
  created_at timestamptz not null default now(),
  unique(user_id, lead_id)
);
alter table public.teacher_interest_requests enable row level security;
grant select, insert on public.teacher_interest_requests to authenticated;

drop policy if exists "Teachers create own portal profile" on public.teacher_portal_profiles;\ncreate policy "Teachers create own portal profile" on public.teacher_portal_profiles
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Teachers update own portal profile" on public.teacher_portal_profiles;\ncreate policy "Teachers update own portal profile" on public.teacher_portal_profiles
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Teachers and admins read permitted portal profiles" on public.teacher_portal_profiles;\ncreate policy "Teachers and admins read permitted portal profiles" on public.teacher_portal_profiles
for select to authenticated using (
  user_id = (select auth.uid())
  or private.has_business_role('9f98e102-e6eb-412e-a674-f23a5d39c76f'::uuid, array['owner','admin'])
);

drop policy if exists "Teachers create own interest requests" on public.teacher_interest_requests;\ncreate policy "Teachers create own interest requests" on public.teacher_interest_requests
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.teacher_visible_leads v where v.id = lead_id)
);
drop policy if exists "Teachers and admins read permitted interest requests" on public.teacher_interest_requests;\ncreate policy "Teachers and admins read permitted interest requests" on public.teacher_interest_requests
for select to authenticated using (
  user_id = (select auth.uid())
  or private.has_business_role('9f98e102-e6eb-412e-a674-f23a5d39c76f'::uuid, array['owner','admin'])
);
