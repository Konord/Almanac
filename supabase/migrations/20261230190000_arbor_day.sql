-- Arbor Day (Connor, 2026-12-30): the last Friday of April, so it can have
-- its own look (trees on green). Added to every household that doesn't
-- already have a holiday by that name; it can be changed or removed on the
-- Holidays screen like any other.

insert into public.holidays (household_id, name, icon, rule, sort_order)
select h.id, 'Arbor Day', '🌳', '{"kind":"nth","month":4,"weekday":5,"n":-1}'::jsonb, 7
from public.households h
where not exists (
  select 1 from public.holidays x where x.household_id = h.id and lower(x.name) = 'arbor day'
);
