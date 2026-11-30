// ai-assist: the website's AI features, answered by Claude through the Anthropic API.
// Deploy with --no-verify-jwt: the bearer token is checked explicitly below.
// Needs the ANTHROPIC_API_KEY secret; without it every request gets 503 "not switched on yet".
// The key never leaves this function. Résumé text is read from the person's own profile.
import { MIN_DESCRIPTION, fetchDescription, locate } from "./describe.ts";
import { DISABLED_TASKS, EMPLOYER_TASKS, InputError, LIMITS, REFUNDABLE, RESUME_TASKS, buildPrompt, clean, isTask, labelShortlist, readInput, stripTags, usable, type TaskName } from "./tasks.ts";

const BASE = Deno.env.get("SUPABASE_URL") || "https://hqgakkcxcyspqhnlnscv.supabase.co";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ORIGINS = ["https://fortunejobsai.com", "https://www.fortunejobsai.com"];
const MODEL = Deno.env.get("AI_MODEL") || "claude-haiku-5-5";
const MAX_BODY = 200_000;

async function db(path: string, init: RequestInit = {}, headers: Record<string, string> = {}) {
  const r = await fetch(BASE + "/rest/v1/" + path, { ...init, headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", ...headers }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("db " + r.status);
  return r;
}
// One atomic reservation per AI call (see migrations/pending/20261106d_ai_usage.sql), so parallel
// requests can't slip past the daily limits. A reservation is refunded only when Anthropic refuses
// the request before processing it (4xx); 5xx, timeouts and network errors stay counted.
// Pro members (an active Stripe subscription) get a higher daily limit.
async function dailyLimit(user: string) {
  try { return (await (await db("rpc/is_pro", { method: "POST", body: JSON.stringify({ p_user: user }) })).json()) === true ? LIMITS.proPerUserPerDay : LIMITS.perUserPerDay; }
  catch { return LIMITS.perUserPerDay; }
}
async function reserve(user: string, task: TaskName, limit: number) {
  const r = await db("rpc/ai_reserve", { method: "POST", body: JSON.stringify({ p_user: user, p_task: task, p_model: MODEL, p_user_limit: limit, p_global_limit: LIMITS.globalPerDay }) });
  return await r.json() as { id?: number; used?: number; error?: "user_limit" | "global_limit" };
}
class Refused extends Error { constructor(public status: number) { super("ai " + status); } }

async function callClaude(spec: ReturnType<typeof buildPrompt>, apiKey: string) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: spec.max_tokens, system: spec.system, messages: [{ role: "user", content: spec.user }], tools: [spec.tool], tool_choice: { type: "tool", name: spec.tool.name } }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Refused(r.status);
  const data = await r.json();
  const block = (data.content || []).find((b: { type: string; name?: string }) => b.type === "tool_use" && b.name === spec.tool.name);
  if (!block?.input) throw new Error("ai empty");
  return { result: block.input, usage: data.usage || {} };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const cors = { "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS", Vary: "Origin", "Cache-Control": "no-store" };
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (origin && !ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403);
  if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return json({ error: "Request too large" }, 413);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY") || "";
  if (!apiKey) return json({ error: "AI features are not switched on yet." }, 503);

  try {
    const bearer = req.headers.get("Authorization");
    if (!bearer?.startsWith("Bearer ")) return json({ error: "Sign in to use AI features." }, 401);
    const check = await fetch(BASE + "/auth/v1/user", { headers: { apikey: KEY, Authorization: bearer }, signal: AbortSignal.timeout(8000) });
    if (!check.ok) return json({ error: "Your session has expired. Sign in again." }, 401);
    const user = await check.json();
    if (!user?.id) return json({ error: "Sign in to use AI features." }, 401);
    if (!user.email_confirmed_at) return json({ error: "Confirm your email address first." }, 403);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: "Request too large" }, 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return json({ error: "Invalid request" }, 400); }
    if (!body || typeof body !== "object" || !isTask(body.task)) return json({ error: "Unknown AI task" }, 400);
    const task: TaskName = body.task;
    if (DISABLED_TASKS.includes(task) && Deno.env.get("AI_SHORTLIST_ENABLED") !== "true") return json({ error: "This AI tool isn't available yet." }, 403);
    // deno-lint-ignore no-explicit-any
    let input: any;
    try { input = readInput(task, body); } catch (e) { if (e instanceof InputError) return json({ error: e.message }, 400); throw e; }

    if (EMPLOYER_TASKS.includes(task)) {
      const rows = await (await db(`employer_org_members?user_id=eq.${user.id}&status=eq.active&select=org_id,employer_orgs!inner(status)&employer_orgs.status=eq.verified&limit=1`)).json();
      if (!rows.length) return json({ error: "Employer AI tools are for verified employer accounts." }, 403);
    }
    if (RESUME_TASKS.includes(task) && !input.resume_text) {
      const rows = await (await db(`profiles?id=eq.${user.id}&select=resume_text`)).json();
      input.resume_text = stripTags(String(rows[0]?.resume_text || "").replace(/\u0000/g, "")).slice(0, 15000).trim();
      if (!input.resume_text) return json({ error: "Add your résumé to your profile first.", need: "resume" }, 400);
    }

    const limit = await dailyLimit(user.id);
    const spot = await reserve(user.id, task, limit);
    if (spot.error === "user_limit") return json({ error: `You've used today's ${limit} AI actions. They reset at midnight UTC.${limit < LIMITS.proPerUserPerDay ? " Pro members get " + LIMITS.proPerUserPerDay + " a day." : ""}`, remaining: 0 }, 429);
    if (spot.error === "global_limit") return json({ error: "AI features are busy today. Please try again tomorrow." }, 429);
    if (!spot.id) throw new Error("no reservation");


    // Only after a reservation, so an over-quota request never spends the USAJOBS key or calls a board.
    // Jobs from company career boards and USAJOBS are stored as links only; read the description
    // from the employer's board for this request (not stored). If that fails, the AI works from the
    // title and says so.
    if (input.job && (input.job.description || "").length < MIN_DESCRIPTION && input.job.apply_url) {
      try {
        const row = (await (await db(`pre_scraped_jobs?apply_url=eq.${encodeURIComponent(input.job.apply_url)}&select=source,source_listing_id,job_description&limit=1`)).json())[0];
        let text = String(row?.job_description || "");
        const where = row && text.length < MIN_DESCRIPTION ? locate(row.source, row.source_listing_id, input.job.apply_url) : null;
        if (where) {
          const get = async (url: string, headers: Record<string, string> = {}) => {
            const r = await fetch(url, { headers: { accept: "application/json", ...headers }, signal: AbortSignal.timeout(10000) });
            if (!r.ok) throw new Error("board " + r.status);
            return r.json();
          };
          text = await fetchDescription({ ...where, title: input.job.title }, get, { key: Deno.env.get("USAJOBS_API_KEY") || "", email: "info@fortunejobsai.com" });
        }
        if (text.length > (input.job.description || "").length) input.job.description = stripTags(text.replace(/\u0000/g, "")).slice(0, 12000).trim();
      } catch { /* keep what we have */ }
    }

    const spec = buildPrompt(task, input);
    let answer;
    try { answer = await callClaude(spec, apiKey); } catch (e) {
      if (e instanceof Refused && REFUNDABLE.has(e.status)) await db(`ai_usage?id=eq.${spot.id}`, { method: "DELETE" }, { Prefer: "return=minimal" }).catch(() => {});
      throw e;
    }
    await db(`ai_usage?id=eq.${spot.id}`, { method: "PATCH", body: JSON.stringify({ input_tokens: answer.usage.input_tokens || 0, output_tokens: answer.usage.output_tokens || 0 }) }, { Prefer: "return=minimal" }).catch(() => {});
    const result = clean(spec.tool.input_schema, answer.result);
    if (!usable(task, result)) return json({ error: "The AI couldn't produce a usable answer. Please try again." }, 502);
    return json({ task, result: task === "candidate_shortlist" ? labelShortlist(result, input.candidates) : result, remaining: Math.max(0, limit - (spot.used || 0) - 1) });
  } catch {
    return json({ error: "The AI assistant is unavailable right now. Please try again in a minute." }, 503);
  }
});
