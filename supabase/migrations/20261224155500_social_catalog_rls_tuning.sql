drop policy if exists marriage_social_catalog_admin on public.marriage_social_inventory_catalog;
drop policy if exists marriage_social_catalog_read on public.marriage_social_inventory_catalog;
create policy marriage_social_catalog_read on public.marriage_social_inventory_catalog for select to authenticated
using(active or public.marriage_is_admin());
create policy marriage_social_catalog_admin_insert on public.marriage_social_inventory_catalog for insert to authenticated
with check(public.marriage_is_admin());
create policy marriage_social_catalog_admin_update on public.marriage_social_inventory_catalog for update to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
create policy marriage_social_catalog_admin_delete on public.marriage_social_inventory_catalog for delete to authenticated
using(public.marriage_is_admin());

drop policy if exists marriage_social_achievements_admin on public.marriage_social_achievements;
drop policy if exists marriage_social_achievements_read on public.marriage_social_achievements;
create policy marriage_social_achievements_read on public.marriage_social_achievements for select to authenticated
using(active or public.marriage_is_admin());
create policy marriage_social_achievements_admin_insert on public.marriage_social_achievements for insert to authenticated
with check(public.marriage_is_admin());
create policy marriage_social_achievements_admin_update on public.marriage_social_achievements for update to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
create policy marriage_social_achievements_admin_delete on public.marriage_social_achievements for delete to authenticated
using(public.marriage_is_admin());
