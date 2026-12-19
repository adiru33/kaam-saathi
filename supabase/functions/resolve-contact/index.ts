import { adminRest, bodyJson, json, limit, preflight } from "../_shared/http.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const payload = await bodyJson(request);
    const kind = payload.kind;
    const id = typeof payload.id === "string" ? payload.id : "";
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["worker", "job"].includes(kind)) return json({ error: "Listing not found." }, 404);
    const requesterHash = await limit(request, "contact", 15, 3600);
    let profileId = id;
    if (kind === "job") {
      const rows = await adminRest(`jobs?id=eq.${id}&status=eq.approved&select=hirer_profile_id`);
      if (!rows?.length) return json({ error: "This job is no longer available." }, 404);
      profileId = rows[0].hirer_profile_id;
    }
    const profiles = await adminRest(`profiles?id=eq.${profileId}&status=eq.approved&select=phone,role,verified_at`);
    if (!profiles?.length || !profiles[0].verified_at || (kind === "worker" && profiles[0].role !== "worker")) return json({ error: "This contact is not available yet." }, 404);
    await adminRest("contact_events", { method: "POST", body: JSON.stringify({ listing_type: kind, listing_id: id, requester_hash: requesterHash }) });
    return json({ phone: profiles[0].phone, countryCode: "+91" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not retrieve this contact.";
    return json({ error: message }, message.includes("Too many requests") ? 429 : 400);
  }
});
