# KaamSaathi / कामसाथी

A Hindi-first local work community for India. Workers can list their skills, hirers can post nearby work, and neighbors can share completed jobs.

## Live project

- App: https://kaam-saathi-community-in.pages.dev
- Public source: https://github.com/adiru33/kaam-saathi
- Coordinator review page: https://kaam-saathi-community-in.pages.dev/admin.html
- Vendor profile and inquiry inbox: https://kaam-saathi-community-in.pages.dev/account.html

The public homepage currently includes sample listings for demonstration. New real profiles, jobs, and work stories are submitted for review before they appear publicly.

## What the app does

- Search local workers by area or PIN code and by work category.
- Browse and post local jobs, worker profiles, and completed-work stories.
- Let vendors sign in, maintain a profile, and see private inquiries from hirers.
- Save a hirer’s inquiry to the vendor inbox and open a prefilled WhatsApp chat link.
- Match requests against the local worker directory in Hindi or English.
- Give trusted coordinators a review queue for in-person checks.

The WhatsApp handoff uses click-to-chat links. It is not the WhatsApp Business API, and messages are not automatically sent or synced back from WhatsApp.

The matching helper searches this app’s local directory. It does not send personal details to a hosted AI service and does not require an AI API.

## Services and privacy

- Cloudflare Pages hosts the static website.
- Supabase provides authentication, the Postgres database, row-level security, and five Edge Functions.
- Cloudflare Turnstile and server-side rate limits protect public submissions.
- Phone numbers are not included in public directory results. The app returns contact details only after someone chooses to contact a worker.
- Community verification is performed by a trusted person in person. The app does not collect Aadhaar numbers or identity-card photos.
- Turnstile’s server secret and the rate-limit secret are stored in Supabase Function Secrets. Never put them in this repository or browser code.

These services have free tiers with limits. This setup is suitable for a small community pilot; provider quotas and free-plan terms can change.

## Activate the first coordinator

The site is deployed, but no coordinator is allowlisted yet. A trusted local coordinator must have a Supabase email/password account before they can review submissions.

1. In the Supabase project, open Authentication and create the coordinator’s email/password user.
2. Copy that user’s UUID from the user list.
3. In the Supabase SQL Editor, allowlist that UUID:

    insert into public.coordinators(user_id)
    values ('COORDINATOR_USER_UUID')
    on conflict do nothing;

4. Sign in at the Coordinator review page linked above.

Only add people who will do the agreed in-person identity, phone, and work checks. New worker and hirer submissions stay pending until approved.

## Local demo

From the project folder, run:

    python3 -m http.server 8000 --directory public

Then open http://localhost:8000. Without backend settings, the site uses sample listings and browser-only storage. Use fictional contact details in demos.

## Updating the live site

The Cloudflare Pages project is currently deployed by direct upload. To publish a frontend change, upload the contents of the public folder from this repository to the existing Pages project. Keep the project name kaam-saathi-community-in so the live URL stays the same.

Backend changes are in supabase/functions and database changes are in supabase/migrations. Deploy Edge Function changes to the existing Supabase project and apply migrations in timestamp order. Keep all server secrets in Supabase Function Secrets.
