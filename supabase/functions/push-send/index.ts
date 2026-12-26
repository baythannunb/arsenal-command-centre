import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import webpush from "npm:web-push@3.6.7";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const H = { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" };
const rest = (p: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + p, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers || {}) } });
const SUBJECT = "https://baythannunb.github.io/mentality-club/";

async function keys(): Promise<{ pub: string; priv: string }> {
  const r = await rest("club_push_keys?select=pub,priv&id=eq.1"); const j = await r.json();
  if (Array.isArray(j) && j.length) return j[0];
  const k = webpush.generateVAPIDKeys();
  const ins = await rest("club_push_keys?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ id: 1, pub: k.publicKey, priv: k.privateKey }) });
  const again = await (await rest("club_push_keys?select=pub,priv&id=eq.1")).json();
  if (!ins.ok && !(Array.isArray(again) && again.length)) throw new Error("Couldn't save keys");
  return again[0];
}

async function sendAll(subs: any[], payload: unknown, pref: string) {
  const k = await keys(); webpush.setVapidDetails(SUBJECT, k.pub, k.priv);
  let sent = 0;
  for (const s of subs) {
    if (s.prefs && s.prefs[pref] === false) continue;
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "high" }); sent++; }
    catch (e: any) { if (e && (e.statusCode === 404 || e.statusCode === 410)) await rest("club_push_subs?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE" }); }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch (_) {}
  try {
    if (b.action === "key") return out({ key: (await keys()).pub });
    if (b.action === "access") {
      const uid = String(b.user_id || ""); if (!/^[0-9a-f-]{36}$/i.test(uid)) return out({ ok: false });
      const c = await rest("club_access_requests?user_id=eq." + uid + "&status=eq.pending&notified=eq.false", { method: "PATCH", body: JSON.stringify({ notified: true }) });
      const rows = await c.json(); if (!Array.isArray(rows) || !rows.length) return out({ ok: true, skipped: true });
      const masters = await (await rest("club_admins?select=user_id&role=eq.master")).json();
      const ids = new Set((Array.isArray(masters) ? masters : []).map((m: any) => m.user_id));
      const subs = (await (await rest("club_push_subs?select=*&kind=eq.admin")).json()).filter((s: any) => ids.has(s.user_id));
      const n = await sendAll(subs, { title: "Mentality Admin", body: "Someone is asking for organiser access", tag: "access-request", url: "./#approvals" }, "access");
      return out({ ok: true, sent: n });
    }
    if (b.action === "notify") {
      const id = Number(b.msg_id); if (!id) return out({ ok: false });
      // claim the message so it is only ever pushed once
      const c = await rest("club_chat_msgs?id=eq." + id + "&pushed=eq.false", { method: "PATCH", body: JSON.stringify({ pushed: true }) });
      const rows = await c.json(); if (!Array.isArray(rows) || !rows.length) return out({ ok: true, skipped: true });
      const m = rows[0];
      if (m.sender === "member") {
        const subs = await (await rest("club_push_subs?select=*&kind=eq.admin")).json();
        const n = await sendAll(subs, { title: "Mentality Admin", body: "A member sent you a message", tag: "chat-admin", url: "./#chat/" + m.chat_id }, "messages");
        return out({ ok: true, sent: n });
      }
      let urgent = 0;
      if (m.sender === "admin" && String(m.body || "").startsWith("Thank you for telling us.")) {
        // a member said YES to the immediate-help question: alert every organiser, whatever their switches say
        const asubs = await (await rest("club_push_subs?select=*&kind=eq.admin")).json();
        urgent = await sendAll(asubs, { title: "Mentality Admin: please check now", body: "A member said they need immediate help. Open the chat and reply.", tag: "urgent-" + m.chat_id, url: "./#chat/" + m.chat_id }, "urgent");
      }
      const subs = await (await rest("club_push_subs?select=*&kind=eq.member&chat_id=eq." + m.chat_id)).json();
      const n = await sendAll(subs, { title: "Mentality Men's Club", body: "New message from " + (m.admin_name || "the organisers"), tag: "chat-member", url: "./#messages" }, "replies");
      return out({ ok: true, sent: n, urgent });
    }
    if (b.action === "post") {
      const pid = String(b.post_id || ""); if (!/^[0-9a-f-]{36}$/i.test(pid)) return out({ ok: false });
      const c = await rest("club_posts?id=eq." + pid + "&push_notified=eq.true&push_sent=eq.false", { method: "PATCH", body: JSON.stringify({ push_sent: true }) });
      const rows = await c.json(); if (!Array.isArray(rows) || !rows.length) return out({ ok: true, skipped: true });
      const subs = await (await rest("club_push_subs?select=*&kind=eq.admin")).json();
      const n = await sendAll(subs, { title: "Mentality Admin", body: "A session update is ready to send to WhatsApp", tag: "post-due", url: "./#home" }, "posts");
      return out({ ok: true, sent: n });
    }
    return out({ error: "Unknown action" }, 400);
  } catch (e) { return out({ error: (e as Error).message || "Something went wrong" }, 500); }
});
