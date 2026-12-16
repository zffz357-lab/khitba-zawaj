# Supabase migration reconciliation

**Checked:** 2026-12-16  
**Project:** `wjqconzpvuzmnmzsyebw`

## Current state

- The linked Supabase project reports **48 applied migration records**.
- The repository contains **43 SQL migration files**.
- Only **11 version numbers match exactly** between the remote history and the local filenames.
- Several remote records appear to correspond to local files by migration name but use a different version number. There are also remote records with no matching local filename.
- The six migrations added during the 2026-12-16 hardening pass are recorded in Supabase and have matching local files:
  - `20261216093719_revoke_anon_admin_settings_access`
  - `20261216093806_revoke_anon_access_to_private_tables`
  - `20261216093821_limit_anon_banner_access_to_read_only`
  - `20261216093908_consolidate_admin_rls_policies`
  - `20261216093926_remove_duplicate_member_insert_policy`
  - `20261216094910_isolate_legacy_device_definer_helper`

## Important safety rule

**Do not run `supabase db push`, `supabase migration repair`, or a database reset against production until this history is reconciled.** Version mismatches can make the CLI treat already-applied schema changes as pending and attempt to execute them again.

The production schema has been updated and verified independently. The mismatch is in the migration ledger and local migration filenames; it does not mean the current production tables are absent.

## Safe reconciliation plan

1. Export and preserve the current production schema and migration ledger.
2. Map each local migration's SQL to the exact remote migration record; matching names alone is not sufficient.
3. Restore missing historical migration files from verified source material. Do not invent the original base schema from partial snippets.
4. For changes already applied directly to production, create a matching migration record/file only after confirming the SQL is repeatable and does not downgrade a newer function or policy.
5. Test the reconstructed migration chain on an isolated database before any production migration operation.
6. Re-check the remote ledger and repository filenames; only then consider a production push.

The static GitHub Actions validation checks local JavaScript syntax, local HTML asset references, and duplicate migration version numbers. It does **not** certify that local migration history matches the remote database.
