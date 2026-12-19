import { adminRest, bodyJson, clean, json, limit, preflight, services } from "../_shared/http.ts";

const phonePattern = /^[6-9][0-9]{9}$/;
const pinPattern = /^[0-9]{6}$/;

async function signedInUser(request: Request) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization") || "";
  if (!url || !key || !authorization.startsWith("Bearer ")) throw new Error("Please sign in to your vendor account.");
  const response = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: authorization } });
  if (!response.ok) throw new Error("Your sign-in has expired. Please sign in again.");
  const user = await response.json();
  if (!user?.id) throw new Error("Please sign in to your vendor account.");
  return user;
}

async function loadProfile(userId: string) {
  const rows = await adminRest("profiles?auth_user_id=eq." + userId + "&role=eq.worker&select=id,full_name,phone,service,area,pin,experience,bio,status,verified_at,inbox_enabled&limit=1");
  return rows?.[0] || null;
}

async function loadInquiries(profileId: string) {
  return await adminRest("inquiries?worker_profile_id=eq." + profileId + "&select=id,sender_name,sender_phone,message,read_at,created_at&order=created_at.desc&limit=50") || [];
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const user = await signedInUser(request);
    const payload = await bodyJson(request);
    const action = payload.action;

    if (action === "load") {
      const profile = await loadProfile(user.id);
      return json({ profile, inquiries: profile ? await loadInquiries(profile.id) : [] });
    }

    if (action === "save-profile") {
      await limit(request, "merchant_profile", 8, 3600);
      const fullName = clean(payload.fullName, 70);
      const phone = clean(payload.phone, 10).replace(/\D/g, "");
      const service = clean(payload.service, 30);
      const area = clean(payload.area, 100);
      const pin = clean(payload.pin, 6);
      const experience = Number(payload.experience) || 0;
      const bio = clean(payload.bio, 500);
      if (fullName.length < 2 || !phonePattern.test(phone) || !services.has(service) || area.length < 2 || (pin && !pinPattern.test(pin)) || experience < 0 || experience > 70) {
        return json({ error: "Check your name, phone, service, area, PIN and experience." }, 400);
      }
      if (payload.consent !== true) return json({ error: "Consent is required before listing your profile." }, 400);

      const existing = await loadProfile(user.id);
      const profileData = {
        role: "worker",
        auth_user_id: user.id,
        inbox_enabled: true,
        full_name: fullName,
        phone,
        service,
        area,
        pin: pin || null,
        experience,
        bio,
        status: "pending",
        verified_at: null,
        moderated_by: null,
        moderation_note: null,
        consented_at: new Date().toISOString(),
      };
      let saved;
      if (existing) {
        saved = await adminRest("profiles?id=eq." + existing.id + "&auth_user_id=eq." + user.id, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(profileData),
        });
      } else {
        saved = await adminRest("profiles", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(profileData),
        });
      }
      return json({ profile: saved?.[0] || null, message: "Your profile is waiting for an in-person community review." }, existing ? 200 : 201);
    }

    if (action === "mark-read") {
      const inquiryId = typeof payload.inquiryId === "string" ? payload.inquiryId : "";
      if (!/^[0-9a-f-]{36}$/i.test(inquiryId)) return json({ error: "Message not found." }, 404);
      const profile = await loadProfile(user.id);
      if (!profile) return json({ error: "Create your vendor profile first." }, 404);
      await adminRest("inquiries?id=eq." + inquiryId + "&worker_profile_id=eq." + profile.id + "&read_at=is.null", {
        method: "PATCH",
        body: JSON.stringify({ read_at: new Date().toISOString() }),
      });
      return json({ ok: true });
    }

    return json({ error: "Unknown vendor action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the vendor account.";
    const status = message.includes("expired") || message.includes("sign in") ? 401 : message.includes("Too many requests") ? 429 : message.includes("phone number already") ? 409 : 400;
    return json({ error: message }, status);
  }
});
