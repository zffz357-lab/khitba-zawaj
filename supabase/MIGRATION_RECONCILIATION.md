# Supabase migration reconciliation

**Checked:** 2026-12-16  
**Project:** `wjqconzpvuzmnmzsyebw`  
**Scope:** GitHub migration filenames versus the live `supabase_migrations.schema_migrations` ledger.

## Verified counts

- Live Supabase migration ledger: **53 records**.
- GitHub repository: **48 SQL migration files**.
- Exact version-number overlap: **14 records**.
- Live records without a local filename match: **18 records**.
- Local migration files without a matching remote migration name: **15 files**.
- Some live records use the full local filename as their recorded name, and some remote names are repeated. Name similarity alone does not prove that SQL contents are identical.

## Live records without a matching local filename

```text
20261207195227 create_marriage_app_schema
20261207195349 prepare_legacy_member_import_and_admin_invite
20261207195452 support_legacy_member_device_relink
20261207195501 secure_independent_admin_membership
20261207195523 tighten_marriage_rpc_permissions
20261207195530 secure_legacy_trigger_and_like_lookup
20261208095816 create_public_vip_banners
20261208100000 allow_approved_members_submit_private_requests
20261208100319 revoke_unused_device_availability_rpc
20261215130753 add_private_request_contact
20261215131229 add_public_request_contact_phone
20261215172911 add_profile_name_cooldown_request_photos_hobbies_education
20261215173506 restrict_marriage_request_photo_storage_to_approved_members
20261215173529 allow_admin_nickname_exception_management
20261215173654 align_education_level_values_with_request_form
20261215181038 profile_income_currency_fix
20261216122404 admin_member_moderation_device_bans
20261216122530 enforce_banned_devices_on_login
```

## Local files without a matching remote migration name

```text
20261215110000_lock_admin_invite_claim
20261215120000_hide_admin_notes
20261215140000_private_request_contact
20261215172000_profile_income_currency
20261215173000_contact_profile_review_flow
20261215174100_women_free_vip_safe_teasers
20261215175000_contact_requests_realtime
20261215180000_mutual_compatibility_profiles
20261215205000_family_planning_smoking_fields
20261216122500_restrict_nickname_trigger_functions
20261216133000_secure_accepted_private_chat
20261216140000_private_marriage_request_photos
20261216150000_profile_rls_and_fk_indexes
20261216180000_admin_member_moderation_device_bans
20261216181000_enforce_banned_devices_on_login
```

## Safety status

**The live database schema and application references were checked separately.** All table names and RPC names referenced by the current public and admin JavaScript files exist in the live project. This is a useful runtime consistency check, but it does not prove that every local migration file is represented exactly once in the remote migration ledger.

**Do not run `supabase db push`, `supabase migration repair`, or a database reset against production yet.** The version/name differences can cause already-applied changes to be replayed or local files to be skipped. No production migration history was modified during this audit.

## Safe reconciliation plan

1. Preserve a fresh schema-only export and the current remote migration ledger.
2. Compare each unmatched local SQL file with the SQL effects represented in the live schema and verified Git history. Do not infer equivalence from filenames.
3. Recover the original SQL for the 16 remote-only records from repository history or a trusted backup.
4. Identify whether the 13 local-only files are already represented by differently named remote records or were never applied. Confirm SQL contents before deciding.
5. Reconstruct and test the ordered migration chain on a separate, disposable database.
6. Only after the mapping is proven, make a reviewed migration-ledger reconciliation plan. Do not reset production or blindly mark migrations applied.

The GitHub Actions validation checks local syntax and asset references. The live Pages smoke test checks the deployed domain and critical assets. Neither workflow is a substitute for the migration-content comparison above.
