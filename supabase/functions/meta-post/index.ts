import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = Deno.env.get("META_PAGE_TOKEN") || "";
const G = "https://graph.facebook.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const H = { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" };
const rest = (p: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + p, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers || {}) } });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function g(path: string, params: Record<string, string> = {}, post = false, token = TOKEN) {
  const u = new URL(G + path); const body = new URLSearchParams({ ...params, access_token: token });
  const r = post ? await fetch(u, { method: "POST", body }) : await fetch(u.toString() + (u.search ? "&" : "?") + body.toString());
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && (j.error.error_user_msg || j.error.message)) || ("Meta said " + r.status));
  return j;
}

// Find the Page, its own token, and the linked Instagram account.
async function connection() {
  if (!TOKEN) throw new Error("The Meta token isn't saved in Supabase yet.");
  let page: any = null;
  try { const a = await g("/me/accounts", { fields: "id,name,access_token", limit: "25" }); page = (a.data || [])[0] || null; } catch (_) {}
  let ptoken = TOKEN;
  if (page) ptoken = page.access_token || TOKEN;
  else { const me = await g("/me", { fields: "id,name" }); page = { id: me.id, name: me.name }; }
  let ig: any = null;
  try { const p = await g("/" + page.id, { fields: "instagram_business_account{id,username}" }, false, ptoken); ig = p.instagram_business_account || null; } catch (_) {}
  return { page, ptoken, ig };
}

async function publish(postId: string) {
  const c = await rest("club_posts?id=eq." + postId + "&social_claimed=eq.false&publish_at=lte." + encodeURIComponent(new Date().toISOString()) + "&or=(to_fb.eq.true,to_ig.eq.true)", { method: "PATCH", body: JSON.stringify({ social_claimed: true }) });
  const rows = await c.json(); if (!Array.isArray(rows) || !rows.length) return { skipped: true };
  const p = rows[0]; const notes: string[] = []; let fb = false, ig = false;
  const media = p.media_path ? URL_ + "/storage/v1/object/public/club-media/" + p.media_path : null;
  const text = String(p.body || "");
  try {
    const { page, ptoken, ig: iga } = await connection();
    if (p.to_fb) {
      try {
        if (media && p.media_type === "image") await g("/" + page.id + "/photos", { url: media, caption: text }, true, ptoken);
        else if (media && p.media_type === "video") await g("/" + page.id + "/videos", { file_url: media, description: text }, true, ptoken);
        else await g("/" + page.id + "/feed", { message: text }, true, ptoken);
        fb = true;
      } catch (e) { notes.push("Facebook: " + (e as Error).message); }
    }
    if (p.to_ig) {
      if (!media) notes.push("Instagram: needs a picture or video, so it was skipped.");
      else if (!iga) notes.push("Instagram: no Instagram account is linked to the Page.");
      else try {
        const params: Record<string, string> = { caption: text };
        if (p.media_type === "image") params.image_url = media; else { params.media_type = "REELS"; params.video_url = media; }
        const cr = await g("/" + iga.id + "/media", params, true, ptoken);
        if (p.media_type === "video") {
          let ok = false;
          for (let i = 0; i < 30; i++) { await sleep(3000); const s = await g("/" + cr.id, { fields: "status_code" }, false, ptoken); if (s.status_code === "FINISHED") { ok = true; break; } if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("Instagram couldn't process the video."); }
          if (!ok) throw new Error("Instagram took too long to process the video.");
        }
        await g("/" + iga.id + "/media_publish", { creation_id: cr.id }, true, ptoken);
        ig = true;
      } catch (e) { notes.push("Instagram: " + (e as Error).message); }
    }
  } catch (e) { notes.push((e as Error).message); }
  await rest("club_posts?id=eq." + postId, { method: "PATCH", body: JSON.stringify({ fb_done: fb, ig_done: ig, social_note: notes.join(" ") || null }) });
  return { fb, ig, notes };
}

async function isAdmin(req: Request) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /i, ""); if (!t) return false;
  const u = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: SRV, Authorization: "Bearer " + t } }); if (!u.ok) return false;
  const j = await u.json(); if (!j.id) return false;
  const r = await (await rest("club_admins?select=role&user_id=eq." + j.id)).json();
  return Array.isArray(r) && r.length > 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch (_) {}
  try {
    if (b.action === "status") {
      if (!(await isAdmin(req))) return out({ error: "Organiser sign-in required" }, 401);
      try { const { page, ig } = await connection(); return out({ ok: true, page: page.name, ig: ig ? (ig.username || "linked") : null }); }
      catch (e) { return out({ ok: false, error: (e as Error).message }); }
    }
    if (b.action === "publish") {
      const pid = String(b.post_id || ""); if (!/^[0-9a-f-]{36}$/i.test(pid)) return out({ ok: false });
      return out({ ok: true, ...(await publish(pid)) });
    }
    return out({ error: "Unknown action" }, 400);
  } catch (e) { return out({ error: (e as Error).message || "Something went wrong" }, 500); }
});
