-- Backup meals are gone (Connor, 2026-12-15): Meals is just dishes.
-- Any backup meal someone made becomes an ordinary main dish, so nothing
-- is lost and it can be edited or removed on the Dishes page. Its parts
-- (backup_parts) and recipes.is_backup are kept, unused, for a later cleanup
-- with the other old meal tables.

update public.recipes set is_backup = false, role = 'main' where is_backup;
