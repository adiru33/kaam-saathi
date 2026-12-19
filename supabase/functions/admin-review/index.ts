import { adminRest, bodyJson, clean, json, preflight } from "../_shared/http.ts";

async function currentCoordinator(request: Request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!token || !url || !key) throw new Error("Sign in with a coordinator account.");
  const response = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Coordinator sign-in expired. Sign in again.");
  const user = await response.json();
  const rows = await adminRest(`coordinators?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`);
  if (!rows?.length) throw new Error("This account is not listed as a community coordinator.");
  return user.id as string;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const coordinatorId = await currentCoordinator(request);
    const payload = await bodyJson(request);
    if (payload.action === "pending") {
      const [profiles, jobs, stories] = await Promise.all([
        adminRest("profiles?status=eq.pending&role=eq.worker&select=id,role,full_name,phone,service,area,pin,experience,bio,created_at&order=created_at.asc"),
        adminRest("jobs?status=eq.pending&select=id,hirer_profile_id,title,service,area,pin,pay,details,created_at&order=created_at.asc"),
        adminRest("work_stories?status=eq.pending&select=id,author_name,service,title,story,created_at&order=created_at.asc"),
      ]);
      const withHirers = await Promise.all(jobs.map(async (job: Record<string, unknown>) => {
        const owners = await adminRest(`profiles?id=eq.${job.hirer_profile_id}&select=full_name,phone,verified_at`);
        return { ...job, hirer: owners?.[0] || null };
      }));
      return json({ profiles, jobs: withHirers, stories });
    }
    if (payload.action !== "review") return json({ error: "Unknown coordinator action." }, 400);
    const entity = payload.entity, id = typeof payload.id === "string" ? payload.id : "", decision = payload.decision;
    const inPersonChecked = payload.inPersonChecked === true, note = clean(payload.note, 300);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["worker", "job", "story"].includes(entity) || !["approve", "reject"].includes(decision)) return json({ error: "Invalid review action." }, 400);
    if (entity === "worker") {
      if (decision === "approve" && !inPersonChecked) return json({ error: "Confirm the in-person phone and skills check before approval." }, 400);
      const rows = await adminRest(`profiles?id=eq.${id}&status=eq.pending&role=eq.worker&select=id`);
      if (!rows?.length) return json({ error: "Worker profile not found or already reviewed." }, 404);
      await adminRest(`profiles?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ status: decision === "approve" ? "approved" : "rejected", verified_at: decision === "approve" ? new Date().toISOString() : null, moderated_by: coordinatorId, moderation_note: note || null }) });
    } else if (entity === "job") {
      const rows = await adminRest(`jobs?id=eq.${id}&status=eq.pending&select=id,hirer_profile_id`);
      if (!rows?.length) return json({ error: "Job not found or already reviewed." }, 404);
      if (decision === "approve") {
        const owners = await adminRest(`profiles?id=eq.${rows[0].hirer_profile_id}&select=id,status,verified_at`);
        if (!owners?.length) return json({ error: "Hirer profile not found." }, 404);
        if (!owners[0].verified_at) {
          if (!inPersonChecked) return json({ error: "Meet the hirer and check their phone before approving this job." }, 400);
          await adminRest(`profiles?id=eq.${rows[0].hirer_profile_id}`, { method: "PATCH", body: JSON.stringify({ status: "approved", verified_at: new Date().toISOString(), moderated_by: coordinatorId, moderation_note: note || null }) });
        }
      }
      await adminRest(`jobs?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ status: decision === "approve" ? "approved" : "rejected", moderated_by: coordinatorId, moderation_note: note || null }) });
    } else {
      const rows = await adminRest(`work_stories?id=eq.${id}&status=eq.pending&select=id`);
      if (!rows?.length) return json({ error: "Story not found or already reviewed." }, 404);
      await adminRest(`work_stories?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ status: decision === "approve" ? "approved" : "rejected", moderated_by: coordinatorId, moderation_note: note || null }) });
    }
    return json({ ok: true, message: "Review saved." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not complete that review.";
    return json({ error: message }, message.includes("Sign in") || message.includes("coordinator") ? 401 : 400);
  }
});
