create or replace function public.marriage_social_get_orphan_media_paths()
returns text[] language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_paths text[];
begin
 if auth.role()<>'service_role' then raise exception 'غير مصرح'; end if;
 select coalesce(array_agg(x.name),'{}'::text[]) into v_paths
 from (
   select o.name
   from storage.objects o
   where o.bucket_id='marriage-social-media'
     and o.created_at<now()-interval '24 hours'
     and not exists(select 1 from public.marriage_social_posts p where p.media_path=o.name)
   order by o.created_at
   limit 200
 ) x;
 return v_paths;
end; $$;
revoke all on function public.marriage_social_get_orphan_media_paths() from public,anon,authenticated;
grant execute on function public.marriage_social_get_orphan_media_paths() to service_role;
