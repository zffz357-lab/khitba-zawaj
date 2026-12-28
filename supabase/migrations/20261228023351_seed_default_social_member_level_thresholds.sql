update public.marriage_social_settings
set level_thresholds='[{"level":1,"hours":0},{"level":2,"hours":3},{"level":3,"hours":8},{"level":5,"hours":20},{"level":10,"hours":50},{"level":20,"hours":120},{"level":30,"hours":250}]'::jsonb,
    updated_at=now()
where id=true and (level_thresholds is null or level_thresholds='[]'::jsonb);
