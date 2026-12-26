import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DOMAIN = "members.mentalitymensclub.co.uk";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const bad = (m: string, s = 400) => out({ error: m }, s);
const H = { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" };
const rest = (p: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + p, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers || {}) } });
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function pbk(secret: string, salt: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256));
}
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const uname = (v: unknown) => String(v || "").trim().toLowerCase();
const UOK = /^[a-z0-9_]{3,20}$/;
const EOK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const emailFor = (u: string) => u + "@" + DOMAIN;
async function getMember(u: string) { const r = await rest("club_members?select=*&username=eq." + encodeURIComponent(u)); const j = await r.json(); return Array.isArray(j) && j.length ? j[0] : null; }
async function patchMember(id: string, body: Record<string, unknown>) { await rest("club_members?user_id=eq." + id, { method: "PATCH", body: JSON.stringify(body) }); }
async function setPassword(id: string, password: string) {
  const r = await fetch(URL_ + "/auth/v1/admin/users/" + id, { method: "PUT", headers: H, body: JSON.stringify({ password }) });
  if (!r.ok) { let j: any = {}; try { j = await r.json(); } catch (_) {} throw new Error(j.msg || j.message || "Couldn't set the password"); }
}
async function failAttempt(m: any) {
  const f = (m.fails || 0) + 1;
  if (f >= 5) { await patchMember(m.user_id, { fails: 0, locked_until: new Date(Date.now() + 3600e3).toISOString() }); return "Too many wrong tries. This is locked for an hour. An organiser can unlock it sooner."; }
  await patchMember(m.user_id, { fails: f }); return "That didn't match. " + (5 - f) + " tries left.";
}
const locked = (m: any) => m.locked_until && new Date(m.locked_until).getTime() > Date.now();
async function masterFrom(req: Request) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
  const ur = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: SRV, Authorization: "Bearer " + tok } });
  if (!ur.ok) return { err: bad("Sign in as an organiser first.", 401) };
  const uj: any = await ur.json();
  const ar = await rest("club_admins?select=role&user_id=eq." + uj.id); const aj = await ar.json();
  if (!Array.isArray(aj) || !aj.length) return { err: bad("Organisers only.", 403) };
  return { id: uj.id as string, role: aj[0].role as string };
}
function inviteCode() {
  const U = "ABCDEFGHJKLMNPQRSTUVWXYZ", L = "abcdefghijkmnpqrstuvwxyz", D = "23456789", S = "!@#$%&*?", ALL = U + L + D + S;
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const c = [pick(U), pick(L), pick(D), pick(S), pick(ALL), pick(ALL)];
  for (let i = c.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  return c.join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return bad("POST only", 405);
  let b: any; try { b = await req.json(); } catch (_) { return bad("Bad request"); }
  try {
    const act = String(b.action || "");
    if (act === "signup") {
      const u = uname(b.username), pw = String(b.password || ""), pin = String(b.pin || "");
      if (!UOK.test(u)) return bad("Username: 3 to 20 letters, numbers or underscores.");
      if (pw.length < 8) return bad("Password needs at least 8 characters.");
      if (!/^[0-9]{4}$/.test(pin)) return bad("PIN must be exactly 4 digits.");
      const since = new Date(Date.now() - 3600e3).toISOString();
      const cr = await rest("club_signup_log?select=id&at=gte." + since); const cl = await cr.json();
      if (Array.isArray(cl) && cl.length >= 30) return bad("Lots of sign-ups just now. Please try again later.", 429);
      if (await getMember(u)) return bad("That username is taken. Try another.", 409);
      const cu = await fetch(URL_ + "/auth/v1/admin/users", { method: "POST", headers: H, body: JSON.stringify({ email: emailFor(u), password: pw, email_confirm: true, user_metadata: { username: u } }) });
      const cj: any = await cu.json().catch(() => ({}));
      if (!cu.ok) return bad(cj.msg || cj.message || "Couldn't create the account.");
      const salt = crypto.randomUUID(), ph = await pbk(pin, salt);
      const ins = await rest("club_members", { method: "POST", body: JSON.stringify({ user_id: cj.id, username: u, pin_hash: ph, pin_salt: salt }) });
      if (!ins.ok) { await fetch(URL_ + "/auth/v1/admin/users/" + cj.id, { method: "DELETE", headers: H }); return bad("That username is taken. Try another.", 409); }
      await rest("club_signup_log", { method: "POST", body: JSON.stringify({}) });
      return out({ ok: true, email: emailFor(u) });
    }
    if (act === "reset_request") {
      const u = uname(b.username), pin = String(b.pin || "");
      const m = await getMember(u);
      if (!m) { await pbk(pin, "x"); return bad("That didn't match. Check your username and PIN.", 401); }
      if (locked(m)) return bad("Too many wrong tries. This is locked for an hour. An organiser can unlock it sooner.", 429);
      const ok = same(await pbk(pin, m.pin_salt), m.pin_hash);
      if (!ok) return bad(await failAttempt(m), 401);
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const rb = crypto.getRandomValues(new Uint8Array(8));
      const code = [...rb].map(x => A[x % A.length]).join("");
      await patchMember(m.user_id, { fails: 0, reset_hash: await pbk(code, m.pin_salt), reset_expires: new Date(Date.now() + 600e3).toISOString() });
      return out({ ok: true, code: code.slice(0, 4) + "-" + code.slice(4) });
    }
    if (act === "reset_confirm") {
      const u = uname(b.username), code = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), pw = String(b.password || "");
      if (pw.length < 8) return bad("Password needs at least 8 characters.");
      const m = await getMember(u);
      if (!m || !m.reset_hash) return bad("That code didn't work. Start again from Forgot password.", 401);
      if (locked(m)) return bad("Too many wrong tries. This is locked for an hour.", 429);
      if (!m.reset_expires || new Date(m.reset_expires).getTime() < Date.now()) return bad("That code has run out. Start again from Forgot password.", 401);
      if (!same(await pbk(code, m.pin_salt), m.reset_hash)) return bad(await failAttempt(m), 401);
      await setPassword(m.user_id, pw);
      await patchMember(m.user_id, { reset_hash: null, reset_expires: null, fails: 0, locked_until: null });
      return out({ ok: true, email: emailFor(u) });
    }
    if (act === "delete_account") {
      // a member deleting their own account: they must be signed in and type their password again
      const tok = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
      const ur = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: SRV, Authorization: "Bearer " + tok } });
      if (!ur.ok) return bad("Sign in first.", 401);
      const uj: any = await ur.json();
      const ar = await rest("club_admins?select=role&user_id=eq." + uj.id), aj = await ar.json();
      if (!ar.ok || !Array.isArray(aj)) return bad("Couldn't check your account. Please try again.", 500);
      if (aj.length) return bad("Organiser accounts can't be deleted here. Ask the main organiser.", 403);
      const pr = await fetch(URL_ + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: SRV, "Content-Type": "application/json" }, body: JSON.stringify({ email: uj.email, password: String(b.password || "") }) });
      if (pr.status === 429) return bad("Too many tries. Please wait a few minutes.", 429);
      if (!pr.ok) return bad("That password isn't right.", 401);
      // messages first: once the account has gone, nothing links it to its chat
      const dr = await rest("rpc/club_erase_member", { method: "POST", body: JSON.stringify({ p_user: uj.id }) });
      if (!dr.ok) return bad("Couldn't delete your account. Please try again.", 500);
      const xr = await fetch(URL_ + "/auth/v1/admin/users/" + uj.id, { method: "DELETE", headers: H });
      if (!xr.ok) return bad("Your messages are deleted, but your account isn't yet. Please try again.", 500);
      return out({ ok: true });
    }
    if (act === "admin_reset") {
      const me = await masterFrom(req); if (me.err) return me.err;
      if (me.role !== "master" && me.role !== "editor") return bad("Your account can't reset members.", 403);
      const u = uname(b.username), m = await getMember(u);
      if (!m) return bad("No member with that username.", 404);
      const patch: Record<string, unknown> = { fails: 0, locked_until: null, reset_hash: null, reset_expires: null };
      const pw = String(b.password || ""), pin = String(b.pin || "");
      if (pw) { if (pw.length < 8) return bad("Password needs at least 8 characters."); await setPassword(m.user_id, pw); }
      if (pin) { if (!/^[0-9]{4}$/.test(pin)) return bad("PIN must be exactly 4 digits."); const salt = crypto.randomUUID(); patch.pin_salt = salt; patch.pin_hash = await pbk(pin, salt); }
      await patchMember(m.user_id, patch);
      return out({ ok: true });
    }
    if (act === "invite_create") {
      const me = await masterFrom(req); if (me.err) return me.err;
      if (me.role !== "master") return bad("Only the master can invite organisers.", 403);
      const email = String(b.email || "").trim().toLowerCase(), role = b.role === "master" ? "master" : b.role === "helper" ? "helper" : "editor";
      if (!EOK.test(email) || email.endsWith("@" + DOMAIN)) return bad("Enter a valid email address.");
      const code = inviteCode(), salt = crypto.randomUUID();
      const row = { email, role, code_hash: await pbk(code, salt), code_salt: salt, fails: 0, locked_until: null, expires_at: new Date(Date.now() + 86400e3).toISOString(), created_by: me.id };
      const r = await rest("club_invites?on_conflict=email", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
      if (!r.ok) return bad("Couldn't create the invite.", 500);
      return out({ ok: true, code, expires_hours: 24 });
    }
    if (act === "invite_claim") {
      const email = String(b.email || "").trim().toLowerCase(), code = String(b.code || ""), pw = String(b.password || "");
      if (pw.length < 8) return bad("Password needs at least 8 characters.");
      const r = await rest("club_invites?select=*&email=eq." + encodeURIComponent(email)); const j = await r.json(); const inv = Array.isArray(j) && j.length ? j[0] : null;
      const gen = "That didn't match. Check the email and code with the person who invited you.";
      if (!inv) { await pbk(code, "x"); return bad(gen, 401); }
      if (inv.locked_until && new Date(inv.locked_until).getTime() > Date.now()) return bad("Too many wrong tries. Ask for a new invite.", 429);
      if (new Date(inv.expires_at).getTime() < Date.now()) return bad("This invite has run out. Ask for a new one.", 401);
      if (!same(await pbk(code, inv.code_salt), inv.code_hash)) {
        const f = (inv.fails || 0) + 1;
        if (f >= 5) { await rest("club_invites?email=eq." + encodeURIComponent(email), { method: "DELETE" }); return bad("Too many wrong tries. That invite is cancelled. Ask for a new one.", 429); }
        await rest("club_invites?email=eq." + encodeURIComponent(email), { method: "PATCH", body: JSON.stringify({ fails: f }) });
        return bad("That didn't match. " + (5 - f) + " tries left.", 401);
      }
      const cu = await fetch(URL_ + "/auth/v1/admin/users", { method: "POST", headers: H, body: JSON.stringify({ email, password: pw, email_confirm: true }) });
      const cj: any = await cu.json().catch(() => ({}));
      if (!cu.ok) return bad(/already|registered|exists/i.test(cj.msg || cj.message || "") ? "An account with that email already exists. Ask the master to add it from Team." : (cj.msg || cj.message || "Couldn't create the account."));
      const ins = await rest("club_admins?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: cj.id, email, role: inv.role }) });
      if (!ins.ok) { await fetch(URL_ + "/auth/v1/admin/users/" + cj.id, { method: "DELETE", headers: H }); return bad("Couldn't add you as an organiser.", 500); }
      await rest("club_invites?email=eq." + encodeURIComponent(email), { method: "DELETE" });
      return out({ ok: true });
    }
    return bad("Unknown action");
  } catch (e) { return bad((e as Error).message || "Something went wrong", 500); }
});
