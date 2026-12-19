# KaamSaathi / कामसाथी

A Hindi-first community work platform for India. Workers can list their skills, hirers can post local work, and neighbors can share completed work stories. Listings are free.

## What is included

- Responsive Hindi and English interface, worker directory, job board, completed-work gallery, vendor login/profile, private inquiry inbox, WhatsApp handoff, and local matching chat helper.
- Local demo mode that works without a backend and stores sample/user-entered data only in that browser.
- Shared listing backend using Supabase Postgres and Edge Functions. New worker and hirer listings stay private until a local coordinator checks the person in person and approves them.
- Coordinator page at `public/admin.html`, protected by Supabase email/password sign-in and an explicit coordinator allowlist.
- Phone numbers are excluded from public directory reads. The contact function returns a number only after a user taps Contact and rate-limits requests.
- Cloudflare Turnstile on public submissions, IP-hash rate limits, honeypot field, and no Aadhaar or ID-photo collection.
- PWA app shell and Cloudflare Pages headers.

Vendors create an account at account.html, submit a worker profile for in-person review, and read private buyer inquiries from their dashboard. A buyer inquiry is stored before a prefilled click-to-chat WhatsApp link opens; this uses WhatsApp links and does not require the WhatsApp Business API.

The chat helper searches the local directory with Hindi and English skill names. It does not send people’s details to an AI company or use a paid AI API.

## Run the demo locally

From this folder, run:

```sh
python3 -m http.server 8000 --directory public
```

Open `http://localhost:8000`. Without backend settings, the app uses sample listings and browser-only storage. Use fictional phone numbers for demos, especially on shared devices.

## Set up the shared free version

You need your own free GitHub, Cloudflare, Supabase, and Cloudflare Turnstile accounts. I cannot create these accounts or accept their passwords/keys for you. Supabase’s Free plan currently includes a small Postgres database and Edge Function quota; inactive projects can pause after a week, so this is best for a pilot rather than an always-on service. Cloudflare Pages can deploy from private GitHub repositories.

### 1. Create the database

1. Create a Supabase project and keep its database password private.
2. Install/use the Supabase CLI (`npx supabase`) and link this folder to that project:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

   You can also run `supabase/migrations/20261219000100_kaamsaathi.sql` in the Supabase SQL Editor.

If using the Supabase SQL Editor instead of db push, apply both migration files in timestamp order.

3. From the project API settings, copy the project URL and **publishable** key into `public/supabase-config.js`. The publishable key is meant for the browser; never put a secret or service-role key there.

### 2. Turn on spam protection

1. Create a free Cloudflare Turnstile widget for the hostname Cloudflare Pages gives your site, such as `kaam-saathi.pages.dev`.
2. Put the widget’s **site key** in `public/supabase-config.js` as `turnstileSiteKey`.
3. Set the **secret key** only in Supabase Edge Function secrets, never in this repository:

   ```sh
   npx supabase secrets set TURNSTILE_SECRET_KEY=YOUR_TURNSTILE_SECRET RATE_LIMIT_PEPPER=YOUR_RANDOM_SECRET APP_ORIGIN=https://YOUR_SITE.pages.dev APP_HOSTNAME=YOUR_SITE.pages.dev
   ```

   Make `RATE_LIMIT_PEPPER` a random value (for example, `openssl rand -hex 32`). `SUPABASE_SERVICE_ROLE_KEY` is supplied to the function environment by Supabase; keep it server-side.

### 3. Deploy the backend

From the repository folder:

```sh
npx supabase functions deploy submit-listing
npx supabase functions deploy resolve-contact
npx supabase functions deploy submit-inquiry
npx supabase functions deploy merchant-portal
npx supabase functions deploy admin-review
```

The function settings in `supabase/config.toml` allow the public listing, contact and inquiry endpoints without a signed-in user. The vendor portal and coordinator endpoint require a valid Supabase Auth session.

### 4. Add a trusted coordinator

1. In Supabase Authentication, create an email/password account for each trusted local coordinator. Do not make public coordinator sign-up available.
2. Copy that account’s user UUID and add it to the allowlist in the SQL Editor:

   ```sql
   insert into public.coordinators(user_id)
   values ('COORDINATOR_USER_UUID')
   on conflict do nothing;
   ```

3. Coordinators sign in at `/admin.html`. They can approve stories and jobs. Approving a worker requires an in-person phone/skills check; approving a hirer’s job also requires an in-person check if that hirer has not already been approved.

### 5. Publish the website for free

1. Connect this GitHub repository to a Cloudflare Pages project.
2. Choose the `main` branch, leave the build command empty, and set the output directory to `public`.
3. After the site is live, use its exact hostname and origin in the Turnstile and Supabase settings above. Keep the repository private if you prefer; Cloudflare Pages supports private GitHub repositories.

The static site is public to visitors. Do not put private keys, real phone numbers, or real user data in the repository. Pushes to the selected branch deploy automatically.

Vendor profiles use Supabase email/password sign-in. If email confirmation is enabled, new users confirm their email before signing in. New vendor profiles remain pending until a coordinator checks them in person. When a buyer sends an inquiry, the private inbox record is saved first, then a prefilled WhatsApp chat opens. No WhatsApp Business API is required.

## Product and safety limits

- Community verification is human and in person. The software never treats a submitted phone number as verified by itself.
- Phone contact is used only after an explicit message action. Inquiry names, phone numbers and messages are private to the vendor inbox, but recipients can still save or share them. Ask users for clear consent and provide a trusted person for complaints/removal requests.
- There is no paid SMS OTP, because free SMS delivery is not reliable or truly free at public scale. Coordinators verify the phone by meeting/calling the person.
- The AI-style helper is a transparent local search, not a hosted AI model.
- Supabase’s free service may pause after low activity, and its quotas/terms can change. Do not use this free setup for emergency services or as the only way someone can find work.

## Project layout

- `public/` — website, PWA files, browser configuration, and static hosting headers.
- `supabase/migrations/` — database schema and row/column access rules.
- `supabase/functions/` — moderated submissions, private contact resolution, and coordinator review.
