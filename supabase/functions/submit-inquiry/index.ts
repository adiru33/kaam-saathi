import { adminRest, bodyJson, clean, json, limit, preflight, verifyTurnstile } from "../_shared/http.ts";

const phonePattern = /^[6-9][0-9]{9}$/;

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const payload = await bodyJson(request);
    if (clean(payload.website, 120)) return json({ error: "Could not accept this inquiry." }, 400);
    const workerId = typeof payload.workerId === "string" ? payload.workerId : "";
    if (!/^[0-9a-f-]{36}$/i.test(workerId)) return json({ error: "This worker is unavailable." }, 404);

    await verifyTurnstile(clean(payload.turnstileToken, 4096), request);
    await limit(request, "submit_inquiry", 5, 3600);
    if (payload.consent !== true) return json({ error: "Consent is required before sending your inquiry." }, 400);

    const senderName = clean(payload.senderName, 70);
    const senderPhone = clean(payload.senderPhone, 10).replace(/\D/g, "");
    const message = clean(payload.message, 500);
    if (senderName.length < 2 || !phonePattern.test(senderPhone) || message.length < 3) {
      return json({ error: "Add your name, valid 10-digit Indian phone number and a short message." }, 400);
    }

    const workers = await adminRest("profiles?id=eq." + workerId + "&role=eq.worker&status=eq.approved&verified_at=not.is.null&inbox_enabled=eq.true&select=id,full_name,service,phone&limit=1");
    if (!workers?.length) return json({ error: "This worker is not accepting saved messages yet." }, 404);
    const worker = workers[0];
    await adminRest("inquiries", {
      method: "POST",
      body: JSON.stringify({ worker_profile_id: worker.id, sender_name: senderName, sender_phone: senderPhone, message }),
    });
    return json({ ok: true, workerPhone: worker.phone, workerName: worker.full_name, service: worker.service }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send this inquiry.";
    const status = message.includes("Too many requests") ? 429 : message.includes("not configured") ? 503 : 400;
    return json({ error: message }, status);
  }
});
