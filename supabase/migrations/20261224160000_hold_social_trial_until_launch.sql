update public.marriage_social_settings
set trial_enabled=false,
    trial_started_at=now(),
    trial_ends_at=now()+interval '7 days',
    updated_at=now()
where id=true;
