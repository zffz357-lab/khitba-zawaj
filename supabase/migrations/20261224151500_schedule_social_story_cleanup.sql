create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

select cron.schedule(
  'social-story-media-cleanup',
  '*/10 * * * *',
  $job$
    select net.http_post(
      url := 'https://wjqconzpvuzmnmzsyebw.supabase.co/functions/v1/social-story-cleanup',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb
    ) as request_id;
  $job$
);
