-- Sick days (Connor, 2026-12-23): tapping "Who's sick" marks a person sick.
-- While they're sick the Health box shows their medicine buttons and the
-- Agenda shows a chip with when their next dose is OK. Several people can be
-- sick at once (one row each). It ends with a tap ("Better"), or by itself
-- 24 hours after their last health entry (worked out by the app).

create table public.sick_days (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade,
  check (ended_at is null or ended_at >= started_at)
);
-- One open sick day per person at a time.
create unique index sick_days_one_open_idx on public.sick_days (member_id) where ended_at is null;
create index sick_days_household_idx on public.sick_days (household_id);
create trigger sick_days_set_updated_at before update on public.sick_days
for each row execute function public.set_updated_at();

alter table public.sick_days enable row level security;
revoke all on public.sick_days from anon;
grant select, insert, update, delete on public.sick_days to authenticated;
create policy "Households manage their own sick days" on public.sick_days for all to authenticated
  using (household_id = (select public.current_household_id()))
  with check (household_id = (select public.current_household_id()));
