import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!url || !serviceKey || !token) return json({ error: "Missing server configuration or login" }, 401);

  const adminDb = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: { user }, error: userError } = await adminDb.auth.getUser(token);
  if (userError || !user) return json({ error: "جلسة المدير غير صالحة. سجّل الدخول مجدداً." }, 401);

  const { data: admin, error: adminError } = await adminDb.from("marriage_admins")
    .select("user_id").eq("user_id", user.id).maybeSingle();
  if (adminError || !admin) return json({ error: "غير مصرح بتنفيذ هذا الإجراء." }, 403);

  let body: { action?: string; user_id?: string; confirmation?: string };
  try { body = await req.json(); } catch { return json({ error: "طلب غير صالح." }, 400); }
  const targetId = body.user_id || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId))
    return json({ error: "معرّف العضو غير صالح." }, 400);
  if (targetId === user.id) return json({ error: "لا يمكنك تنفيذ هذا الإجراء على حساب المدير الحالي." }, 400);

  const { data: targetAdmin } = await adminDb.from("marriage_admins")
    .select("user_id").eq("user_id", targetId).maybeSingle();
  if (targetAdmin) return json({ error: "لا يمكن حظر أو حذف حساب إداري من هنا." }, 403);
  const { data: member, error: memberError } = await adminDb.from("marriage_members")
    .select("user_id,status").eq("user_id", targetId).maybeSingle();
  if (memberError || !member) return json({ error: "العضو غير موجود." }, 404);

  if (body.action === "ban") {
    const { error: rowError } = await adminDb.from("marriage_members")
      .update({ status: "banned", reviewed_at: new Date().toISOString() }).eq("user_id", targetId);
    if (rowError) return json({ error: rowError.message }, 400);
    const { error: banError } = await adminDb.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
    if (banError) {
      await adminDb.from("marriage_members").update({ status: member.status }).eq("user_id", targetId);
      return json({ error: "تعذر تطبيق حظر تسجيل الدخول: " + banError.message }, 400);
    }
    return json({ success: true, action: "banned" });
  }

  if (body.action === "unban") {
    const { error: unbanError } = await adminDb.auth.admin.updateUserById(targetId, { ban_duration: "none" });
    if (unbanError) return json({ error: unbanError.message }, 400);
    const { error: rowError } = await adminDb.from("marriage_members")
      .update({ status: "approved", reviewed_at: new Date().toISOString() }).eq("user_id", targetId);
    if (rowError) return json({ error: rowError.message }, 400);
    return json({ success: true, action: "unbanned" });
  }

  if (body.action === "delete") {
    if (body.confirmation !== "DELETE") return json({ error: "تأكيد الحذف غير صحيح." }, 400);
    const { error: deleteError } = await adminDb.auth.admin.deleteUser(targetId);
    if (deleteError) return json({ error: "تعذر الحذف النهائي: " + deleteError.message }, 400);
    return json({ success: true, action: "deleted" });
  }

  return json({ error: "إجراء غير معروف." }, 400);
});
