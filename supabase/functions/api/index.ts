// Friends Golf 球友會 API（Supabase Edge Function）
//
// 前端呼叫：POST {API_URL}  body: { action, ...params }
//           header: Authorization: Bearer <LINE ID token>（liff.getIDToken()）
// 環境變數（supabase secrets set）：
//   LINE_LOGIN_CHANNEL_ID   LINE Login 頻道 ID（用來驗證 ID token）
//   LINE_MESSAGING_TOKEN    Messaging API 頻道的長期 access token（推播用，可留空＝不推播）
//   APP_URL                 LIFF 網址，例：https://liff.line.me/2000000000-xxxxxxxx（推播訊息內的連結）
//   ALLOWED_ORIGIN          前端網址，例：https://friendsgolf-club.vercel.app（CORS；留空＝允許全部）
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 由 Supabase 自動提供
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

const cors = {
  "Access-Control-Allow-Origin": env("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class ApiError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
const fail = (code: string, status = 400): never => { throw new ApiError(code, status); };

type Member = {
  id: string; phone: string; nickname: string | null; line_user_id: string | null;
  sim_avg: number | null; manner: number; is_admin: boolean;
};

// ───────── 小工具 ─────────
function todayTW(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
}
function str(v: unknown, max: number): string {
  return (typeof v === "string" ? v : "").trim().slice(0, max);
}
function int(v: unknown, min: number, max: number, field: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail("bad_" + field);
  return n;
}
function normPhone(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("886")) d = "0" + d.slice(3);
  if (!/^09\d{8}$/.test(d)) fail("bad_phone");
  return d;
}
function isDate(v: string) { return /^\d{4}-\d{2}-\d{2}$/.test(v); }
function mdLabel(d: string) { const [, m, day] = d.split("-"); return `${+m}/${+day}`; }
async function q<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) { console.error(error); fail("db_error", 500); }
  return data;
}

// ───────── LINE ─────────
async function verifyLine(idToken: string): Promise<{ sub: string; name?: string }> {
  if (!idToken) fail("no_token", 401);
  const r = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: idToken, client_id: env("LINE_LOGIN_CHANNEL_ID") }),
  });
  if (!r.ok) fail("invalid_token", 401);
  return await r.json();
}

async function push(to: string | null | undefined, text: string) {
  const token = env("LINE_MESSAGING_TOKEN");
  if (!token || !to) return;
  const url = env("APP_URL");
  try {
    const r = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to, messages: [{ type: "text", text: url ? `${text}\n${url}` : text }] }),
    });
    if (!r.ok) console.warn("push failed", r.status, await r.text());
  } catch (e) { console.warn("push error", e); }
}

// ───────── 資料讀取 ─────────
async function memberByLine(sub: string): Promise<Member | null> {
  return await q(db.from("members").select("*").eq("line_user_id", sub).maybeSingle());
}

async function getRound(id: string) {
  const r = await q(db.from("rounds").select("*, round_members(member_id, status, member:members(id, nickname, line_user_id))")
    .eq("id", str(id, 64)).maybeSingle());
  if (!r || r.status !== "open") fail("round_not_found", 404);
  return r as any;
}
function accepted(r: any) { return r.round_members.filter((m: any) => m.status === "accepted"); }
function seatsLeft(r: any) { return r.size - r.companions - accepted(r).length; }

async function feed(me: Member) {
  const today = todayTW();
  const pub = "id, nickname, sim_avg";
  const [rounds, events, posts, played] = await Promise.all([
    q(db.from("rounds").select(`*, round_members(member_id, status, member:members(${pub}))`)
      .eq("status", "open").gte("play_date", today).order("play_date").order("tee_time").limit(200)),
    q(db.from("events").select(`*, event_signups(member:members(id, nickname))`)
      .gte("event_date", today).order("event_date").limit(50)),
    q(db.from("posts").select(`*, author:members(${pub}), post_likes(member_id)`)
      .order("created_at", { ascending: false }).limit(50)),
    db.from("round_members").select("round_id, rounds!inner(play_date)", { count: "exact", head: true })
      .eq("member_id", me.id).eq("status", "accepted").lt("rounds.play_date", today),
  ]);
  const mine = (me.is_admin);
  return {
    me: { id: me.id, nickname: me.nickname, sim_avg: me.sim_avg, manner: Number(me.manner), is_admin: me.is_admin,
          rounds_played: played.count ?? 0 },
    rounds: (rounds as any[]).map((r) => ({
      id: r.id, host_id: r.host_id, course_id: r.course_id, course_name: r.course_name, play_date: r.play_date,
      tee_time: String(r.tee_time).slice(0, 5), size: r.size, companions: r.companions, cost: r.cost,
      carpool: r.carpool, level: r.level, tags: r.tags, note: r.note,
      members: r.round_members.filter((m: any) => m.status === "accepted").map((m: any) => m.member),
      // 申請者名單只給主揪看；其他人只知道自己的狀態
      applicants: r.host_id === me.id || mine
        ? r.round_members.filter((m: any) => m.status === "applied").map((m: any) => m.member) : [],
      my_status: r.round_members.find((m: any) => m.member_id === me.id)?.status ?? null,
    })),
    events: (events as any[]).map((e) => ({
      id: e.id, kind: e.kind, title: e.title, course_id: e.course_id, course_name: e.course_name,
      event_date: e.event_date, tee: e.tee, cap: e.cap, fee: e.fee, description: e.description,
      signups: e.event_signups.map((s: any) => s.member),
    })),
    posts: (posts as any[]).map((p) => ({
      id: p.id, author: p.author, course_id: p.course_id, course_name: p.course_name, score: p.score,
      played_on: p.played_on, with_names: p.with_names, body: p.body, created_at: p.created_at,
      likes: p.post_likes.map((l: any) => l.member_id),
    })),
  };
}

// ───────── 動作 ─────────
type Ctx = { me: Member; p: Record<string, unknown> };

const actions: Record<string, (c: Ctx) => Promise<unknown>> = {
  feed: ({ me }) => feed(me),

  async update_profile({ me, p }) {
    const nickname = str(p.nickname, 12); if (!nickname) fail("bad_nickname");
    await q(db.from("members").update({ nickname }).eq("id", me.id));
    return { ok: true };
  },

  async create_round({ me, p }) {
    const play_date = str(p.play_date, 10), tee_time = str(p.tee_time, 5);
    if (!isDate(play_date) || play_date < todayTW()) fail("bad_date");
    if (!/^\d{2}:\d{2}$/.test(tee_time)) fail("bad_time");
    const course_id = str(p.course_id, 16), course_name = str(p.course_name, 40);
    if (!course_id || !course_name) fail("bad_course");
    const have = int(p.have, 1, 3, "have");
    const row = await q(db.from("rounds").insert({
      host_id: me.id, course_id, course_name, play_date, tee_time, size: 4, companions: have - 1,
      cost: int(p.cost ?? 0, 0, 50000, "cost"), carpool: str(p.carpool, 40), level: str(p.level, 10),
      tags: (Array.isArray(p.tags) ? p.tags : []).map((t) => str(t, 10)).filter(Boolean).slice(0, 4),
      note: str(p.note, 120),
    }).select("id").single());
    await q(db.from("round_members").insert({ round_id: (row as any).id, member_id: me.id, status: "accepted" }));
    return { id: (row as any).id };
  },

  async apply({ me, p }) {
    const r = await getRound(p.round_id as string);
    if (r.host_id === me.id) fail("is_host");
    const cur = r.round_members.find((m: any) => m.member_id === me.id);
    if (cur && cur.status !== "declined") fail("already");
    if (seatsLeft(r) <= 0) fail("full");
    await q(db.from("round_members").upsert({ round_id: r.id, member_id: me.id, status: "applied" }));
    const host = r.round_members.find((m: any) => m.member_id === r.host_id)?.member;
    await push(host?.line_user_id, `【球友會】${me.nickname} 申請加入你 ${mdLabel(r.play_date)} ${r.course_name} 的球局，請到球友會確認。`);
    return { ok: true };
  },

  async withdraw({ me, p }) {
    await q(db.from("round_members").delete().eq("round_id", str(p.round_id, 64)).eq("member_id", me.id).eq("status", "applied"));
    return { ok: true };
  },

  async leave({ me, p }) {
    const r = await getRound(p.round_id as string);
    if (r.host_id === me.id) fail("is_host");
    await q(db.from("round_members").delete().eq("round_id", r.id).eq("member_id", me.id));
    const host = r.round_members.find((m: any) => m.member_id === r.host_id)?.member;
    await push(host?.line_user_id, `【球友會】${me.nickname} 退出了 ${mdLabel(r.play_date)} ${r.course_name} 的球局，目前多出空位。`);
    return { ok: true };
  },

  async cancel({ me, p }) {
    const r = await getRound(p.round_id as string);
    if (r.host_id !== me.id && !me.is_admin) fail("forbidden", 403);
    await q(db.from("rounds").update({ status: "cancelled" }).eq("id", r.id));
    for (const m of r.round_members) {
      if (m.member_id !== r.host_id && m.status !== "declined")
        await push(m.member?.line_user_id, `【球友會】${mdLabel(r.play_date)} ${r.course_name} 的球局已由主揪取消。`);
    }
    return { ok: true };
  },

  async decide({ me, p }) {
    const r = await getRound(p.round_id as string);
    if (r.host_id !== me.id) fail("forbidden", 403);
    const target = r.round_members.find((m: any) => m.member_id === str(p.member_id, 64) && m.status === "applied");
    if (!target) fail("no_application", 404);
    const accept = p.accept === true;
    if (accept && seatsLeft(r) <= 0) fail("full");
    await q(db.from("round_members").update({ status: accept ? "accepted" : "declined" })
      .eq("round_id", r.id).eq("member_id", target.member_id));
    await push(target.member?.line_user_id, accept
      ? `【球友會】${me.nickname} 接受了你的申請！${mdLabel(r.play_date)} ${r.tee_time.slice(0, 5)} ${r.course_name}，記得準時到場。`
      : `【球友會】很可惜，${mdLabel(r.play_date)} ${r.course_name} 的球局這次無法加入，看看其他球局吧。`);
    return { ok: true };
  },

  async event_join({ me, p }) {
    const id = str(p.event_id, 64);
    const e = await q(db.from("events").select("id, cap, title, event_date, event_signups(member_id)").eq("id", id).maybeSingle()) as any;
    if (!e || e.event_date < todayTW()) fail("event_not_found", 404);
    if (e.event_signups.some((s: any) => s.member_id === me.id)) return { ok: true };
    if (e.event_signups.length >= e.cap) fail("full");
    await q(db.from("event_signups").insert({ event_id: id, member_id: me.id }));
    await push(me.line_user_id, `【球友會】已報名「${e.title}」（${mdLabel(e.event_date)}）。`);
    return { ok: true };
  },

  async event_leave({ me, p }) {
    await q(db.from("event_signups").delete().eq("event_id", str(p.event_id, 64)).eq("member_id", me.id));
    return { ok: true };
  },

  async create_post({ me, p }) {
    const body = str(p.body, 300); if (!body) fail("bad_body");
    const course_id = str(p.course_id, 16), course_name = str(p.course_name, 40);
    if (!course_id || !course_name) fail("bad_course");
    await q(db.from("posts").insert({
      author_id: me.id, course_id, course_name, score: int(p.score, 50, 200, "score"), body, played_on: todayTW(),
      with_names: (Array.isArray(p.with_names) ? p.with_names : []).map((w) => str(w, 12)).filter(Boolean).slice(0, 3),
    }));
    return { ok: true };
  },

  async like_toggle({ me, p }) {
    const post_id = str(p.post_id, 64);
    const ex = await q(db.from("post_likes").select("post_id").eq("post_id", post_id).eq("member_id", me.id).maybeSingle());
    if (ex) await q(db.from("post_likes").delete().eq("post_id", post_id).eq("member_id", me.id));
    else await q(db.from("post_likes").insert({ post_id, member_id: me.id }));
    return { ok: true };
  },

  // ───── 管理員 ─────
  async admin_members({ me }) {
    if (!me.is_admin) fail("forbidden", 403);
    return await q(db.from("members").select("id, phone, name, nickname, sim_avg, is_admin, line_user_id, manner")
      .order("bound_at", { ascending: false, nullsFirst: false }).limit(2000));
  },

  async admin_set_member({ me, p }) {
    if (!me.is_admin) fail("forbidden", 403);
    const patch: Record<string, unknown> = {};
    if (p.sim_avg !== undefined) patch.sim_avg = p.sim_avg === null || p.sim_avg === "" ? null : int(p.sim_avg, 50, 160, "sim_avg");
    if (p.manner !== undefined) patch.manner = Number(p.manner);
    if (typeof p.is_admin === "boolean") patch.is_admin = p.is_admin;
    await q(db.from("members").update(patch).eq("id", str(p.member_id, 64)));
    return { ok: true };
  },

  // 從 17fit 匯出的名單貼上：[{ phone, name }]，以手機號碼 upsert
  async admin_import_members({ me, p }) {
    if (!me.is_admin) fail("forbidden", 403);
    const rows = (Array.isArray(p.rows) ? p.rows : []).slice(0, 5000);
    const clean = new Map<string, string>();
    let bad = 0;
    for (const r of rows as any[]) {
      try { clean.set(normPhone(r.phone), str(r.name, 40)); } catch { bad++; }
    }
    const list = [...clean].map(([phone, name]) => ({ phone, name }));
    for (let i = 0; i < list.length; i += 500)
      await q(db.from("members").upsert(list.slice(i, i + 500), { onConflict: "phone", ignoreDuplicates: false }));
    return { imported: list.length, skipped: bad };
  },

  async admin_create_event({ me, p }) {
    if (!me.is_admin) fail("forbidden", 403);
    const event_date = str(p.event_date, 10); if (!isDate(event_date)) fail("bad_date");
    const title = str(p.title, 40); if (!title) fail("bad_title");
    const course_id = str(p.course_id, 16), course_name = str(p.course_name, 40);
    if (!course_id || !course_name) fail("bad_course");
    await q(db.from("events").insert({
      kind: str(p.kind, 12) || "活動", title, course_id, course_name, event_date, tee: str(p.tee, 20),
      cap: int(p.cap, 1, 200, "cap"), fee: int(p.fee ?? 0, 0, 100000, "fee"), description: str(p.description, 300),
      created_by: me.id,
    }));
    return { ok: true };
  },

  async admin_delete_event({ me, p }) {
    if (!me.is_admin) fail("forbidden", 403);
    await q(db.from("events").delete().eq("id", str(p.event_id, 64)));
    return { ok: true };
  },
};

// ───────── 進入點 ─────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") fail("method", 405);
    const p = await req.json().catch(() => ({})) as Record<string, unknown>;
    const action = String(p.action ?? "");
    const line = await verifyLine((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
    let me = await memberByLine(line.sub);

    // 尚未綁定：只允許 whoami 與 register
    if (action === "whoami") return json({ bound: !!me, line_name: line.name ?? "" });
    if (action === "register") {
      if (me) return json({ ok: true });
      const phone = normPhone(p.phone);
      const nickname = str(p.nickname, 12) || line.name || "球友";
      const m = await q(db.from("members").select("*").eq("phone", phone).maybeSingle()) as Member | null;
      if (!m) return fail("not_member", 403);
      if (m.line_user_id && m.line_user_id !== line.sub) fail("phone_bound_to_other", 409);
      await q(db.from("members").update({ line_user_id: line.sub, nickname, bound_at: new Date().toISOString() }).eq("id", m.id));
      return json({ ok: true });
    }
    if (!me) fail("not_registered", 403);
    me = me as Member;
    const fn = actions[action]; if (!fn) fail("unknown_action", 404);
    return json(await fn({ me, p }));
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.code }, e.status);
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
});
