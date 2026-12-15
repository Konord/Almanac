-- Routines are a reminder layer (Connor, 2026-12-15).
--
-- A routine now happens at a set time, for as long as it takes. It never
-- moves around events or meals, and nothing moves for it. So the anchors
-- go: no more "after wake-up", "ends by bedtime" or "after a meal" (an
-- after-dinner routine is just a set time like 6:30), and no more "Can
-- move" (loose).
--
-- Every anchored routine keeps the time it usually landed at:
--   wake  earliest wake-up of the kinds of day it's on, plus its gap
--   bed   earliest bedtime of the kinds of day it's on, minus its gap and length
--   meal  when that meal usually ends, plus its gap
-- Every routine gets a start and a length, so neither is ever blank again.

with info as (
  select
    t.id,
    t.anchor,
    t.anchor_offset,
    coalesce(t.usual_minutes, 30) as minutes,
    (select min(d.wake_time) from public.routine_assignments a join public.day_types d on d.id = a.day_type_id where a.template_id = t.id) as wake,
    (select min(d.bed_time) from public.routine_assignments a join public.day_types d on d.id = a.day_type_id where a.template_id = t.id) as bed,
    m.usual_time + make_interval(mins => m.minutes) as meal_end,
    case t.kind when 'morning' then time '07:00' when 'night' then time '19:30' else time '16:00' end as fallback
  from public.routine_templates t
  left join public.meal_times m on m.id = t.anchor_meal_time_id
)
update public.routine_templates t
set
  usual_start = case i.anchor
    when 'wake' then coalesce(i.wake, time '07:00') + make_interval(mins => i.anchor_offset)
    when 'bed' then coalesce(i.bed, time '21:30') - make_interval(mins => i.anchor_offset + i.minutes)
    when 'meal' then coalesce(i.meal_end + make_interval(mins => i.anchor_offset), t.usual_start, i.fallback)
    else coalesce(t.usual_start, i.fallback)
  end,
  usual_minutes = i.minutes
from info i
where i.id = t.id;

drop trigger routine_templates_default_anchor on public.routine_templates;
drop function public.routine_templates_default_anchor();

alter table public.routine_templates
  drop column anchor,
  drop column anchor_meal_time_id,
  drop column anchor_offset,
  drop column loose,
  alter column usual_minutes set default 30;

-- Ready-made routines (add_starter_routines) don't say a time: give them
-- one for their kind, the same default the app uses.
create function public.routine_templates_default_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.usual_start := coalesce(new.usual_start, case new.kind when 'morning' then time '07:00' when 'night' then time '19:30' else time '16:00' end);
  new.usual_minutes := coalesce(new.usual_minutes, 30);
  return new;
end;
$$;

create trigger routine_templates_default_start
before insert or update on public.routine_templates
for each row execute function public.routine_templates_default_start();

alter table public.routine_templates
  alter column usual_start set not null,
  alter column usual_minutes set not null;

comment on column public.routine_templates.usual_start is 'When the routine starts. It never moves (routines are a reminder layer on top of the day).';
comment on column public.routine_templates.usual_minutes is 'How long it takes.';
