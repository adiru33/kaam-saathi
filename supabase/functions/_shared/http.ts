export const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function preflight(request: Request) {
  return request.method === "OPTIONS" ? new Response("ok", { headers: corsHeaders }) : null;
}

export async function bodyJson(request: Request) {
  try { return await request.json(); } catch { throw new Error("Send valid JSON."); }
}

export function adminHeaders() {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("Supabase service key is missing from the function environment.");
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

export async function adminRest(path: string, init: RequestInit = {}) {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("SUPABASE_URL is missing.");
  const response = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...adminHeaders(), ...(init.headers || {}) } });
  const text = await response.text();
  if (!response.ok) {
    let code = "";
    try { code = JSON.parse(text).code; } catch { /* use generic error below */ }
    if (code === "23505") throw new Error("This phone number already has a profile.");
    if (["23514", "22P02"].includes(code)) throw new Error("Some details do not meet the requirements.");
    throw new Error("The database could not save this request. Please try again.");
  }
  return text ? JSON.parse(text) : null;
}

export async function hashIp(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const pepper = Deno.env.get("RATE_LIMIT_PEPPER");
  if (!pepper) throw new Error("RATE_LIMIT_PEPPER is missing from function secrets.");
  const bytes = new TextEncoder().encode(`${pepper}:${ip}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function limit(request: Request, action: string, max: number, windowSeconds = 3600) {
  const bucket = await hashIp(request);
  const result = await adminRest("rpc/consume_public_limit", {
    method: "POST",
    body: JSON.stringify({ p_bucket: bucket, p_action: action, p_limit: max, p_window_seconds: windowSeconds }),
  });
  if (result !== true) throw new Error("Too many requests. Please wait and try again later.");
  return bucket;
}

export async function verifyTurnstile(token: string, request: Request) {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret) throw new Error("Turnstile is not configured on the server.");
  if (!token || token.length > 4096) throw new Error("Complete the anti-spam check and try again.");
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);
  const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const data = await result.json();
  const allowedHost = Deno.env.get("APP_HOSTNAME");
  if (!data.success || (allowedHost && data.hostname !== allowedHost)) throw new Error("Anti-spam check expired. Please try again.");
}

export function clean(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[<>\u0000-\u001f]/g, "").slice(0, max);
}

export const services = new Set(["driver", "carpenter", "electrician", "plumber", "beauty", "tailor", "cleaning", "cook", "painter", "mason"]);
