import { adminRest, bodyJson, clean, json, limit, preflight, services, verifyTurnstile } from "../_shared/http.ts";

const phonePattern = /^[6-9][0-9]{9}$/;
const pinPattern = /^[0-9]{6}$/;

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const payload = await bodyJson(request);
    const kind = payload.kind;
    if (!["worker", "hirer", "story"].includes(kind)) return json({ error: "Unknown submission type." }, 400);
    const form = payload.form || {};
    if (clean(form.website, 120)) return json({ error: "Could not accept this submission." }, 400);
    await verifyTurnstile(clean(payload.turnstileToken, 4096), request);
    await limit(request, `submit:${kind}`, kind === "worker" ? 4 : 8);
    if (!form.consent) return json({ error: "Consent is required before listing your details." }, 400);

    if (kind === "worker" || kind === "hirer") {
      const name = clean(form.name, 70);
      const phone = clean(form.phone, 10).replace(/\D/g, "");
      const area = clean(form.area, 100);
      const pin = clean(form.pin, 6);
      const service = clean(form.skill, 30);
      if (name.length < 2 || !phonePattern.test(phone) || area.length < 2 || (pin && !pinPattern.test(pin)) || !services.has(service)) {
        return json({ error: "Check your name, Indian phone number, area, PIN and service." }, 400);
      }
      const profile = await adminRest("profiles", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ role: kind, full_name: name, phone, service, area, pin: pin || null, experience: kind === "worker" ? Math.min(70, Math.max(0, Number(form.exp) || 0)) : 0, bio: kind === "worker" ? clean(form.about, 500) : "" }),
      });
      if (kind === "hirer") {
        const title = clean(form.title, 100);
        if (title.length < 3) {
          await adminRest(`profiles?id=eq.${profile[0].id}`, { method: "DELETE" });
          return json({ error: "Add a clear title for the work." }, 400);
        }
        await adminRest("jobs", { method: "POST", body: JSON.stringify({ hirer_profile_id: profile[0].id, title, service, area, pin: pin || null, pay: clean(form.pay, 70) || "Discuss with hirer", details: clean(form.details, 600) }) });
      }
      return json({ ok: true, status: "pending", message: "Submitted for local coordinator review." }, 201);
    }

    const author = clean(form.name, 70), service = clean(form.skill, 30), story = clean(form.text, 600);
    if (author.length < 2 || !services.has(service) || story.length < 8) return json({ error: "Add your name, service and a short work story." }, 400);
    const title = story.split(/[.!?।\n]/)[0].slice(0, 90) || story.slice(0, 90);
    await adminRest("work_stories", { method: "POST", body: JSON.stringify({ author_name: author, service, title, story }) });
    return json({ ok: true, status: "pending", message: "Story submitted for community review." }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save this listing.";
    const status = message.includes("Too many requests") ? 429 : message.includes("phone number already") ? 409 : 400;
    return json({ error: message }, status);
  }
});
