create or replace function public.marriage_social_get_story_viewers(p_story_id uuid)
returns table(viewer_id uuid,nickname text,avatar text,viewed_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if not exists(select 1 from public.marriage_social_posts p where p.id=p_story_id and p.author_id=auth.uid() and p.post_type='story') then raise exception 'يمكن لصاحب الستوري فقط مشاهدة قائمة المشاهدين'; end if;
 return query
 select v.viewer_id,coalesce(mp.nickname,'عضو المجتمع'),mp.avatar,v.viewed_at
 from public.marriage_social_story_views v
 left join public.marriage_member_profiles mp on mp.user_id=v.viewer_id
 where v.story_id=p_story_id
 order by v.viewed_at desc;
end; $$;
revoke all on function public.marriage_social_get_story_viewers(uuid) from public,anon;
grant execute on function public.marriage_social_get_story_viewers(uuid) to authenticated;
