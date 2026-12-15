-- Together routines (Connor, 2026-12-15).
--
-- routine_templates.together
--     true: one checklist for everyone on it, like a shared chore. Anyone
--     can tick a step and it's done for all of them (Cleanup after dinner).
--     false: each person has their own copy and ticks their own (brushing
--     teeth before bed).
-- routine_checks.member_id
--     null for a tick on a Together routine: it belongs to the routine,
--     not a person.
-- routine_step_members
--     dropped: steps no longer say who does them. Everyone on a routine has
--     every step of it.

alter table public.routine_templates
  add column together boolean not null default false;

comment on column public.routine_templates.together is 'One checklist for everyone on it (ticks have no member). False: each person ticks their own copy.';

alter table public.routine_checks
  alter column member_id drop not null;

create unique index routine_checks_together_key on public.routine_checks (step_id, check_date) where member_id is null;

comment on column public.routine_checks.member_id is 'Who ticked it off; null on a Together routine, where a tick counts for everyone.';

-- The after-dinner cleanup is the one Together routine Connor has.
update public.routine_templates
set together = true
where not is_template
  and name ilike '%dinner%'
  and (name ilike '%clean%' or name ilike '%tidy%');

-- Its ticks so far become shared ones: one per step and date.
insert into public.routine_checks (household_id, member_id, step_id, check_date, done_at)
select c.household_id, null, c.step_id, c.check_date, min(c.done_at)
from public.routine_checks c
join public.routine_steps s on s.id = c.step_id
join public.routine_templates t on t.id = s.template_id
where t.together and c.member_id is not null
group by c.household_id, c.step_id, c.check_date
on conflict do nothing;

delete from public.routine_checks c
using public.routine_steps s, public.routine_templates t
where s.id = c.step_id and t.id = s.template_id and t.together and c.member_id is not null;

drop table public.routine_step_members;
