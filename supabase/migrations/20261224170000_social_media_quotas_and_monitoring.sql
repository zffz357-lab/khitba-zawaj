alter table public.marriage_social_settings
 add column if not exists daily_media_upload_limit integer not null default 5 check(daily_media_upload_limit between 1 and 30),
 add column if not exists max_member_media_bytes bigint not null default 104857600 check(max_member_media_bytes between 10485760 and 1073741824);

create or replace function public.marriage_social_can_upload_media()
returns boolean language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare s public.marriage_social_settings%rowtype; v_count integer; v_bytes bigint;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved')
 or not public.marriage_social_feature_allowed('publish_media',auth.uid()) then return false; end if;
 select * into s from public.marriage_social_settings where id=true;
 select count(*),coalesce(sum(coalesce(nullif(o.metadata->>'size','')::bigint,0)),0)
 into v_count,v_bytes
 from storage.objects o
 where o.bucket_id='marriage-social-media'
 and (storage.foldername(o.name))[1]=(select auth.uid()::text)
 and o.created_at>=date_trunc('day',now());
 if v_count>=s.daily_media_upload_limit then return false; end if;
 if v_bytes>=s.max_member_media_bytes then return false; end if;
 return true;
end; $$;
revoke all on function public.marriage_social_can_upload_media() from public,anon;
grant execute on function public.marriage_social_can_upload_media() to authenticated;

create or replace function public.marriage_social_admin_storage_stats()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_files bigint; v_bytes bigint; v_stories bigint; v_expired bigint;
begin
 if auth.uid() is null or not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 select count(*),coalesce(sum(coalesce(nullif(metadata->>'size','')::bigint,0)),0)
 into v_files,v_bytes from storage.objects where bucket_id='marriage-social-media';
 select count(*) into v_stories from public.marriage_social_posts where post_type='story' and expires_at>now();
 select count(*) into v_expired from public.marriage_social_posts where post_type='story' and expires_at<=now();
 return jsonb_build_object('files',v_files,'bytes',v_bytes,'active_stories',v_stories,'expired_pending_cleanup',v_expired);
end; $$;
revoke all on function public.marriage_social_admin_storage_stats() from public,anon;
grant execute on function public.marriage_social_admin_storage_stats() to authenticated;
