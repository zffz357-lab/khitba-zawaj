import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST only" }), { status: 405, headers: { "content-type": "application/json" } });
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date();
  const nowIso = now.toISOString();
  const { data: state, error: stateError } = await supabase.from("marriage_social_cleanup_state").select("last_run_at").eq("id", true).maybeSingle();
  if (stateError) return new Response(JSON.stringify({ error: stateError.message }), { status: 500, headers: { "content-type": "application/json" } });
  if (state?.last_run_at && now.getTime() - new Date(state.last_run_at).getTime() < 8 * 60 * 1000) {
    return new Response(JSON.stringify({ skipped: true, reason: "rate-limited" }), { status: 200, headers: { "content-type": "application/json" } });
  }
  const { error: lockError } = await supabase.from("marriage_social_cleanup_state").update({ last_run_at: nowIso, updated_at: nowIso }).eq("id", true);
  if (lockError) return new Response(JSON.stringify({ error: lockError.message }), { status: 500, headers: { "content-type": "application/json" } });

  const { data: expired, error: expiredError } = await supabase.from("marriage_social_posts")
    .select("id,media_path").eq("post_type", "story").lte("expires_at", nowIso).limit(200);
  if (expiredError) {
    await supabase.from("marriage_social_cleanup_state").update({ last_run_at: null }).eq("id", true);
    return new Response(JSON.stringify({ error: expiredError.message }), { status: 500, headers: { "content-type": "application/json" } });
  }
  const rows = expired ?? [];
  const paths = [...new Set(rows.map((row) => row.media_path).filter((path): path is string => !!path))];
  if (paths.length) {
    const { error } = await supabase.storage.from("marriage-social-media").remove(paths);
    if (error) {
      await supabase.from("marriage_social_cleanup_state").update({ last_run_at: null }).eq("id", true);
      return new Response(JSON.stringify({ error: error.message, pending: rows.length }), { status: 500, headers: { "content-type": "application/json" } });
    }
  }
  const ids = rows.map((row) => row.id);
  if (ids.length) {
    const { error } = await supabase.from("marriage_social_posts").delete().in("id", ids);
    if (error) {
      await supabase.from("marriage_social_cleanup_state").update({ last_run_at: null }).eq("id", true);
      return new Response(JSON.stringify({ error: error.message, media_deleted: paths.length }), { status: 500, headers: { "content-type": "application/json" } });
    }
  }

  const { data: orphanPaths, error: orphanError } = await supabase.rpc("marriage_social_get_orphan_media_paths");
  if (orphanError) {
    await supabase.from("marriage_social_cleanup_state").update({ last_run_at: null }).eq("id", true);
    return new Response(JSON.stringify({ error: orphanError.message, expired_stories_removed: rows.length }), { status: 500, headers: { "content-type": "application/json" } });
  }
  const orphans = Array.isArray(orphanPaths) ? orphanPaths : [];
  if (orphans.length) {
    const { error } = await supabase.storage.from("marriage-social-media").remove(orphans);
    if (error) {
      await supabase.from("marriage_social_cleanup_state").update({ last_run_at: null }).eq("id", true);
      return new Response(JSON.stringify({ error: error.message, expired_stories_removed: rows.length }), { status: 500, headers: { "content-type": "application/json" } });
    }
  }
  await supabase.from("marriage_social_cleanup_state").update({ last_deleted: rows.length + orphans.length, updated_at: nowIso }).eq("id", true);
  return new Response(JSON.stringify({ success: true, expired_stories_removed: rows.length, story_media_deleted: paths.length, abandoned_uploads_deleted: orphans.length }), {
    status: 200, headers: { "content-type": "application/json" },
  });
});