// MYCELIUM — AI assistant (optional)
// Supabase → Edge Functions → "Deploy a new function" → name it exactly:  ai
// Paste this whole file, deploy, then add the secret ANTHROPIC_API_KEY
// (Edge Functions → Secrets). Your API key stays on the server; it is never
// sent to the app or to recruiters' devices.
//
// Optional secrets:
//   AI_MODEL        default "claude-sonnet-5-5"  (resume reading, ranking, writing)
//   AI_MODEL_QUICK  default "claude-haiku-5-5"   (plain-English search)
//   AI_DAILY_LIMIT  default "300"  (AI requests per person per day)

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const KEY = Deno.env.get("ANTHROPIC_API_KEY");
  let body: { ping?: boolean; prompt?: string; images?: string[]; tier?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }

  if (body.ping) return KEY ? json({ ok: true }) : json({ error: "not_configured" }, 503);
  if (!KEY) return json({ error: "not_configured" }, 503);

  // Only signed-in, approved team members may use AI. The database checks this
  // (and counts today's usage) using the caller's own login.
  const auth = req.headers.get("Authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? "";
  const limit = parseInt(Deno.env.get("AI_DAILY_LIMIT") ?? "300", 10) || 300;
  const gate = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/ai_bump`, {
    method: "POST",
    headers: { Authorization: auth, apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ daily_limit: limit }),
  });
  if (!gate.ok) {
    const t = await gate.text();
    if (t.includes("daily_limit")) return json({ error: "daily_limit" }, 429);
    return json({ error: "not_allowed" }, 401);
  }

  const prompt = String(body.prompt ?? "").slice(0, 200_000);
  if (!prompt.trim()) return json({ error: "bad_request" }, 400);
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, 3);
  const model = body.tier === "quick"
    ? (Deno.env.get("AI_MODEL_QUICK") ?? "claude-haiku-5-5")
    : (Deno.env.get("AI_MODEL") ?? "claude-sonnet-5-5");

  const content: unknown[] = images.map((data) => ({
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data },
  }));
  content.push({ type: "text", text: prompt });

  let r: Response;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: "You are a data assistant inside a recruitment system. Reply with only the JSON that the request asks for, with no extra commentary.",
        messages: [{ role: "user", content }],
      }),
    });
  } catch {
    return json({ error: "upstream" }, 502);
  }
  if (r.status === 429) return json({ error: "busy" }, 429);
  if (!r.ok) return json({ error: "upstream", status: r.status }, 502);

  const out = await r.json();
  if (out.stop_reason === "refusal") return json({ error: "refused" }, 422);
  const text = (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  return json({ text });
});
