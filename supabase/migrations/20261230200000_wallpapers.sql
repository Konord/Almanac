-- Living wallpapers (Connor, 2026-12-30): a small, fixed set of long or live
-- YouTube videos (the Yule log, an aquarium, farm and nest cams) that the
-- kitchen screen can show full screen, without opening all of YouTube.
-- Adding or removing one needs a parent's PIN.

create table public.wallpapers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  icon text check (icon is null or length(icon) <= 16),
  -- A YouTube video's id, or a channel's id (UC…) to show whatever it's streaming live now.
  video_id text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$'),
  channel_id text check (channel_id is null or channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  live boolean not null default false,
  visibility text not null default 'everyone' check (visibility in ('everyone', 'adults', 'just_me')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((video_id is null) <> (channel_id is null))
);

create index wallpapers_household_idx on public.wallpapers (household_id, sort_order);
create trigger wallpapers_set_updated_at before update on public.wallpapers
for each row execute function public.set_updated_at();

alter table public.wallpapers enable row level security;
revoke all on public.wallpapers from anon;
-- Anyone signed in may see them; adding and removing go through the
-- PIN-checked functions below.
grant select on public.wallpapers to authenticated;

create policy "Households see their own wallpapers" on public.wallpapers for select to authenticated
using (household_id = (select public.current_household_id()));

-------------------------------------------------------------------------------
-- The starter set, for every household (and every new one)
-------------------------------------------------------------------------------
create function public.add_starter_wallpapers(hid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.wallpapers (household_id, name, icon, video_id, live, sort_order) values
    -- Long videos (they start again when they end)
    (hid, 'Yule log', '🔥', 'w3j6dMm1-fU', false, 0),
    (hid, 'Christmas cabin', '🎄', '_CPBoGSKT0E', false, 1),
    (hid, 'Snowy window', '❄️', 'v_waduKEJmI', false, 2),
    (hid, 'Aquarium', '🐠', 'NccwPo4NWVA', false, 3),
    (hid, 'Autumn stream', '🍁', 'hp7lQ3AbeUs', false, 4),
    (hid, 'Ocean waves', '🌊', 'WHPEKLQID4U', false, 5),
    -- Live cams
    (hid, 'Jellyfish', '🪼', 'eQ_foBERmzA', true, 6),
    (hid, 'Coral reef', '🐟', 'DHUnz4dyb54', true, 7),
    (hid, 'Sheep barn', '🐑', 'SnHke968zAA', true, 8),
    (hid, 'Eagle nest', '🦅', 'y-kJZZvi8Gg', true, 9);
$$;
revoke execute on function public.add_starter_wallpapers(uuid) from public, anon, authenticated;

select public.add_starter_wallpapers(id) from public.households;

create function public.households_add_wallpapers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.add_starter_wallpapers(new.id);
  return new;
end;
$$;
create trigger households_add_wallpapers after insert on public.households
for each row execute function public.households_add_wallpapers();

-------------------------------------------------------------------------------
-- Parent PIN
-------------------------------------------------------------------------------
-- Whether the PIN is any parent's in this household (so the screen only
-- asks for the PIN, not who you are).
create function public.verify_parent_pin(pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = public.current_household_id()
      and m.role = 'parent'
      and m.pin_hash is not null
      and m.pin_hash = extensions.crypt(pin, m.pin_hash)
  );
$$;

-- Whether any parent here has a PIN at all.
create function public.household_has_parent_pin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = public.current_household_id() and m.role = 'parent' and m.pin_hash is not null
  );
$$;

-- Adds a wallpaper at the end of the list, if the PIN is a parent's.
create function public.add_wallpaper(pin text, wallpaper_name text, wallpaper_icon text, video text, channel text, is_live boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := public.current_household_id();
  new_id uuid;
begin
  if hid is null then raise exception 'Not signed in to a household'; end if;
  if pin is null or pin !~ '^\d{4,8}$' or not public.verify_parent_pin(pin) then
    raise exception 'wrong pin';
  end if;
  insert into public.wallpapers (household_id, name, icon, video_id, channel_id, live, sort_order)
  values (hid, trim(wallpaper_name), nullif(wallpaper_icon, ''), video, channel, coalesce(is_live, false),
          coalesce((select max(sort_order) + 1 from public.wallpapers where household_id = hid), 0))
  returning id into new_id;
  return new_id;
end;
$$;

-- Removes a wallpaper, if the PIN is a parent's.
create function public.remove_wallpaper(pin text, wallpaper_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pin is null or pin !~ '^\d{4,8}$' or not public.verify_parent_pin(pin) then
    raise exception 'wrong pin';
  end if;
  delete from public.wallpapers where id = wallpaper_id and household_id = public.current_household_id();
end;
$$;

revoke execute on function public.verify_parent_pin(text) from public, anon;
revoke execute on function public.household_has_parent_pin() from public, anon;
revoke execute on function public.add_wallpaper(text, text, text, text, text, boolean) from public, anon;
revoke execute on function public.remove_wallpaper(text, uuid) from public, anon;
grant execute on function public.verify_parent_pin(text) to authenticated;
grant execute on function public.household_has_parent_pin() to authenticated;
grant execute on function public.add_wallpaper(text, text, text, text, text, boolean) to authenticated;
grant execute on function public.remove_wallpaper(text, uuid) to authenticated;
