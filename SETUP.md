# Simplified ELPS — Production Setup

Enterprise Leave Planner SPA (React + Vite + TypeScript) backed by **Supabase**
(Postgres + Auth) with **Resend** email notifications.

## 1. Create the Supabase project

1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run the contents of [`supabase/schema.sql`](./supabase/schema.sql).
   This creates all tables, row-level security, the auto-provision trigger, and a
   `workspace_state` snapshot row.
3. **Authentication → Providers**:
   - Enable **Email** (password sign-in / sign-up).
   - Enable **Google** and **Microsoft (Azure)** and paste each provider's Client ID/Secret.
   - **URL Configuration → Site URL** = your deployed URL (e.g. `https://your-app.vercel.app`).
   - **Redirect URLs**: add `https://your-app.vercel.app/**` and `http://localhost:5173/**`.
4. **Authentication → Email Templates** (optional): customize the "Reset Password"
   template; the app links to `/reset-password`.

## 2. Environment variables

Copy `.env.example` to `.env` and fill:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY
VITE_RESEND_API_KEY=re_YOUR_RESEND_KEY
VITE_RESEND_FROM_EMAIL=Leave Planner <noreply@yourdomain.com>
VITE_APP_URL=http://localhost:5173
```

Add the same keys in **Vercel → Project → Settings → Environment Variables**
(Production + Preview), then redeploy.

## 3. Email (Resend)

- Create an API key at https://resend.com/api-keys.
- Verify your sending domain under **Domains** (SPF/DKIM).
- **Secure production path (recommended):** deploy the Edge Function so the key is
  never in the browser:
  ```
  supabase functions deploy send-leave-email
  supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Leave <noreply@yourdomain.com>"
  ```
  Then point the client at the function instead of calling Resend directly
  (see `src/lib/notify.ts`).

## 4. SMS (optional, Twilio)

SMS is not enabled in the browser build (credentials must stay server-side). Add a
Twilio call inside the same `send-leave-email` Edge Function (or a sibling function)
using the Twilio REST API with `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` /
`TWILIO_FROM_NUMBER` stored as Supabase secrets, then trigger it from `notify.ts`.

## 5. First login & admin provisioning

1. Open the app → **Sign up** with your email/password (or Google/Microsoft).
2. **The first user to sign up is automatically made ADMIN** (the `handle_new_user`
   trigger assigns ADMIN when the `employees` table is empty) and becomes the
   workspace owner. Every later sign-up defaults to EMPLOYEE.
   - *Manual fallback* if the first user was not promoted (e.g. seed rows already
     existed): run once in the SQL Editor —
     `UPDATE employees SET role='ADMIN' WHERE email='you@company.com';`
3. In **Dev Admin** you can:
   - Create/edit employee profiles and assign Dept → Unit → Team.
   - Set annual entitlements and roll-over policy.
   - **Send Reset** — email any employee a password-reset link (admin password reset).
4. Other users sign up themselves (or are imported), then appear in the workspace;
   the admin assigns their role and hierarchy.

## 6. Run locally

```
npm install
npm run dev      # http://localhost:5173
npm run build    # production bundle in dist/
```

## Architecture notes

- **Identity** lives in the normalized `employees` table (1:1 with `auth.users`).
- **Operational state** (leaves, holidays, hierarchy links, policies, notifications,
  audit logs) is versioned in `workspace_state` as JSONB and persisted on change
  (debounced). This preserves every feature of the original single-page app while
  moving to a shared, multi-user database.
- **Row-Level Security** scopes reads to the user's department/unit and restricts
  writes to Admin/HR.