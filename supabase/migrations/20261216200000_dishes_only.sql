-- Dishes only (Connor, 2026-12-15). Meals stop being a thing you set up:
-- you plan dishes. Every dish is a Main or a Side, and dishes carry tags
-- (Tacos, Meat & potatoes, Quick...) that the Planner filters by. A planned
-- dinner is a main with whatever you add on top: no sides, a few, or
-- another main. Sides picked often with a main come first when adding.
--
-- What goes away on screen: saved meals (the Menu tab), their set dishes
-- and "pick on the day" spots, Custom meal, Save as meal, and courses
-- (Starch, Veggie, Salad...). Their tables stay in the database, unused,
-- until a later cleanup; nothing planned loses a dish.
--
-- "Kinds of meal" (meal_categories) become the one list of tags. The old
-- separate dish tags (meal_tags: Quick, Vegetarian...) are folded into it.

-- 1. Main or Side --------------------------------------------------------

alter table public.recipes
  add column role text not null default 'main' check (role in ('main', 'side'));

comment on column public.recipes.role is 'Main or Side. The Planner offers mains first; sides are added on top.';

-- Dishes whose courses are all something other than Main (Starch, Veggie,
-- Salad, Starter, Dessert, Bread) are sides. Dishes in Main, or with no
-- course, are mains.
update public.recipes r set role = 'side'
where exists (select 1 from public.recipe_kinds rk where rk.recipe_id = r.id)
  and not exists (
    select 1 from public.recipe_kinds rk join public.dish_kinds k on k.id = rk.kind_id
    where rk.recipe_id = r.id and lower(trim(k.name)) = 'main'
  );

-- 2. One list of tags ----------------------------------------------------

-- Each old dish tag becomes a tag, unless one with that name is there already.
insert into public.meal_categories (household_id, name, icon, premade, sort_order)
select t.household_id, t.name, t.icon, false, 50 + t.sort_order
from public.meal_tags t
where not exists (
  select 1 from public.meal_categories c
  where c.household_id = t.household_id and lower(trim(c.name)) = lower(trim(t.name))
);

-- And the dishes that had it keep it.
insert into public.recipe_categories (recipe_id, category_id, household_id)
select rt.recipe_id, c.id, rt.household_id
from public.recipe_tags rt
join public.meal_tags t on t.id = rt.tag_id
join public.meal_categories c on c.household_id = t.household_id and lower(trim(c.name)) = lower(trim(t.name)) and not c.is_leftovers
on conflict do nothing;

-- A saved meal's tags go onto its first set dish, so Pork chops still
-- shows under Meat & potatoes.
insert into public.recipe_categories (recipe_id, category_id, household_id)
select first_dish.recipe_id, l.category_id, l.household_id
from public.menu_meal_categories l
join public.meal_categories c on c.id = l.category_id and not c.is_leftovers
join lateral (
  select s.recipe_id from public.menu_meal_spots s
  where s.menu_meal_id = l.menu_meal_id and s.recipe_id is not null
  order by s.position
  limit 1
) first_dish on true
on conflict do nothing;

-- 3. Usual days are tags only --------------------------------------------

-- "Tuesday is <saved meal>" becomes "Tuesday is <that meal's first tag>";
-- with no tag there's nothing left to point at.
update public.meal_presets p
set category_id = (
      select l.category_id from public.menu_meal_categories l
      join public.meal_categories c on c.id = l.category_id
      where l.menu_meal_id = p.menu_meal_id
      order by c.sort_order, c.name
      limit 1
    ),
    menu_meal_id = null
where p.menu_meal_id is not null
  and exists (select 1 from public.menu_meal_categories l where l.menu_meal_id = p.menu_meal_id);

delete from public.meal_presets where menu_meal_id is not null;

-- 4. Planned meals --------------------------------------------------------

-- Open "pick on the day" spots that were never picked go; picked dishes stay.
delete from public.meal_dishes where recipe_id is null;

-- Planned meals no longer point at a saved meal (its name stops showing;
-- the main dish's name shows instead).
update public.meals set menu_meal_id = null where menu_meal_id is not null;
