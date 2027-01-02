-- Planner drafts and pantry staples (Connor, 2027-01-02).
--
-- planner_drafts   The Planner keeps what you're planning for a week as a
--                  draft, saved as you go, so flipping between weeks never
--                  asks you to save. Finalize puts the draft on the menu
--                  (and the calendar, chore days and kinds of day) and
--                  then clears it. One draft per week.
-- items.is_staple  Things always in the house (salt, pepper, oil, ketchup)
--                  that a recipe never puts on the grocery list. Finalize
--                  leaves them off; you can still add one for a week.
--                  A starter list marks the usual ones, now and for items
--                  made later with one of those names.

-------------------------------------------------------------------------------
-- planner_drafts
-------------------------------------------------------------------------------
create table public.planner_drafts (
  household_id uuid not null references public.households (id) on delete cascade,
  -- The first day of the Planner week (the planning day).
  week_start date not null,
  -- The Planner's draft as the screen holds it (meals, kinds of day, chore days…).
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 200000),
  updated_at timestamptz not null default now(),
  primary key (household_id, week_start)
);

create trigger planner_drafts_set_updated_at before update on public.planner_drafts
for each row execute function public.set_updated_at();

alter table public.planner_drafts enable row level security;
revoke all on public.planner_drafts from anon;
create policy "Households manage their own planner drafts" on public.planner_drafts for all to authenticated
using (household_id = (select public.current_household_id())) with check (household_id = (select public.current_household_id()));

-------------------------------------------------------------------------------
-- items.is_staple
-------------------------------------------------------------------------------
alter table public.items add column is_staple boolean not null default false;

-- The starter list: names (lower case) that are staples unless you say not.
create function public.is_starter_staple(item_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(trim(item_name)) = any (array[
    -- Salt and pepper
    'salt', 'table salt', 'kosher salt', 'sea salt', 'flaky salt', 'pepper', 'black pepper', 'ground pepper',
    'ground black pepper', 'salt and pepper', 'white pepper',
    -- Oils and vinegars
    'oil', 'cooking oil', 'olive oil', 'extra virgin olive oil', 'vegetable oil', 'canola oil', 'sesame oil',
    'cooking spray', 'vinegar', 'white vinegar', 'apple cider vinegar', 'balsamic vinegar', 'rice vinegar',
    'red wine vinegar',
    -- Sauces and condiments
    'ketchup', 'mustard', 'yellow mustard', 'dijon mustard', 'dijon', 'mayonnaise', 'mayo', 'hot sauce',
    'sriracha', 'soy sauce', 'worcestershire sauce', 'fish sauce', 'bbq sauce', 'barbecue sauce', 'honey',
    'maple syrup',
    -- Baking
    'flour', 'all-purpose flour', 'all purpose flour', 'sugar', 'white sugar', 'granulated sugar',
    'brown sugar', 'icing sugar', 'powdered sugar', 'baking soda', 'baking powder', 'cornstarch',
    'corn starch', 'vanilla', 'vanilla extract',
    -- Dried herbs and spices
    'garlic powder', 'onion powder', 'paprika', 'smoked paprika', 'chili powder', 'chilli powder', 'cumin',
    'ground cumin', 'oregano', 'dried oregano', 'dried basil', 'dried thyme', 'dried parsley', 'cinnamon',
    'ground cinnamon', 'nutmeg', 'ground nutmeg', 'cayenne', 'cayenne pepper', 'red pepper flakes',
    'chili flakes', 'chilli flakes', 'italian seasoning', 'bay leaf', 'bay leaves', 'curry powder',
    'garam masala', 'turmeric', 'ground ginger', 'ground coriander', 'steak spice', 'seasoning salt',
    'seasoned salt',
    -- From the tap
    'water', 'ice', 'ice water', 'hot water', 'warm water', 'cold water', 'boiling water'
  ]);
$$;

update public.items set is_staple = true where public.is_starter_staple(name);

create function public.items_mark_starter_staple()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_starter_staple(new.name) then
    new.is_staple := true;
  end if;
  return new;
end;
$$;

create trigger items_mark_starter_staple before insert on public.items
for each row execute function public.items_mark_starter_staple();

-------------------------------------------------------------------------------
-- The starter staples as items, so the Staples list starts full and a
-- recipe that uses one picks up the same item. Only names not already
-- there (any spelling of case) are added; every household, and new ones.
-------------------------------------------------------------------------------
create function public.add_starter_staples(hid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.items (household_id, name, aisle, is_staple)
  select hid, s.name, 'Pantry', true
  from unnest(array[
    'Salt', 'Pepper', 'Olive oil', 'Vegetable oil', 'Canola oil', 'Sesame oil', 'Cooking spray',
    'White vinegar', 'Apple cider vinegar', 'Balsamic vinegar', 'Rice vinegar',
    'Ketchup', 'Mustard', 'Dijon mustard', 'Mayonnaise', 'Hot sauce', 'Sriracha', 'Soy sauce',
    'Worcestershire sauce', 'BBQ sauce', 'Honey', 'Maple syrup',
    'Flour', 'Sugar', 'Brown sugar', 'Icing sugar', 'Baking soda', 'Baking powder', 'Cornstarch',
    'Vanilla extract',
    'Garlic powder', 'Onion powder', 'Paprika', 'Smoked paprika', 'Chili powder', 'Cumin', 'Oregano',
    'Dried basil', 'Dried thyme', 'Cinnamon', 'Nutmeg', 'Cayenne pepper', 'Red pepper flakes',
    'Italian seasoning', 'Bay leaves', 'Curry powder', 'Turmeric', 'Ground ginger', 'Steak spice'
  ]) as s(name)
  where not exists (
    select 1 from public.items i where i.household_id = hid and lower(trim(i.name)) = lower(s.name)
  );
$$;
revoke execute on function public.add_starter_staples(uuid) from public, anon, authenticated;

select public.add_starter_staples(id) from public.households;

-- New households: after every other starter trigger (they run in name order).
create function public.households_zz_starter_staples()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.add_starter_staples(new.id);
  return new;
end;
$$;
revoke execute on function public.households_zz_starter_staples() from public, anon, authenticated;

create trigger households_zz_starter_staples
after insert on public.households
for each row execute function public.households_zz_starter_staples();
