# Nexlevr Internship Tracker

An internship demonstration built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase. Use fictional applicants and example.com email addresses only.

## Run locally

```sh
npm install
npm run dev
```

Keep the existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Git-ignored `.env.local`. Do not add passwords or privileged keys. The public application form is at `/`; the admin routes are `/admin/login` and `/admin/dashboard`.

## Admin access and data security

The existing admin Supabase client persists its own session, refreshes tokens, and uses an auth storage key separate from anonymous form submissions. Only the account whose UID is `59e843f7-276d-4888-9312-e6d67f83539d` is accepted by this portal. Use that existing account's email and password; no account provisioning or password storage is implemented by the application.

Dashboard pages initially render an empty shell. Applicant records are fetched from `/api/admin/applications` only after authentication. Every API read and update verifies the session token with Supabase Auth and checks the authorized UID on the server. Each request uses the user's JWT and the publishable key, so the existing database RLS policies still enforce access. No applicant response is cached. No database schema, RLS policy, or permission changes are required or included.

The dashboard has 25-row pagination, newest-first ordering, global total/pending/accepted/rejected counts, server-side domain/status filters, and a name/email search with a short debounce. Counts cover all applications visible to the administrator and are independent of the active filters. Status values sent to the existing table are exactly `Pending`, `Accepted`, and `Rejected`, matching its case-sensitive PostgreSQL constraint. No deletion endpoint or UI is provided.

## Manual acceptance checks

Use only fictional demo applications. Never paste admin credentials into source files, logs, issues, or chat.

1. Open `/admin/dashboard` in a signed-out/incognito window. It should show a brief session check, then redirect to `/admin/login`. Visiting `/api/admin/applications` directly should return HTTP 401 with no applicant records.
2. Follow **Admin Login** from the public navigation. Try an incorrect password and confirm a readable error appears. Sign in with the existing authorized account and confirm the dashboard loads. If you have an existing non-admin test account, confirm it is denied; do not create a new account just for this check.
3. Reload `/admin/dashboard` to verify the session persists. The public form must still accept anonymous fictional submissions while the admin is signed in in another tab.
4. Select an internship domain. Only that domain's applications should appear. Combine it with a status filter, then search by a fictional name or email. Verify **Clear filters**, a no-match search, and newest-first ordering. Overview counts should continue to describe all visible applications, rather than only the filtered results.
5. Open **View details** for a fictional applicant. Review education, skills, portfolio, and motivation. Use Tab, Shift+Tab, and Escape to check modal focus containment and dismissal.
6. Change the status to **Accepted**, then **Rejected**, then **Pending**, saving each change. Confirm the success message, row status, overview counts, and persistence after refresh. A failed or RLS-blocked update must show an error instead of a success message. Portfolio links only activate for HTTP/HTTPS URLs.
7. Click **Log out**. Confirm redirect to login, then try the dashboard URL and browser Back. Applicant data should remain hidden. A logout in a second tab should also clear the dashboard session.
8. At approximately 390px wide, check stacked filters, two-column summary counts, a horizontally scrollable table, and an accessible details dialog. At desktop width, verify the compact layout and approved public design remain intact.

## Automated checks

```sh
npm run test:admin
npx tsc --noEmit
npm run lint
npm run build
```

The admin tests use fictional fixtures and mocked Supabase responses to exercise the real server handlers: anonymous and wrong-UID rejection, expired sessions, forwarding the user's JWT, filtering/pagination, status-only updates, and zero-row RLS update failures. They do not log in to the live account or alter live application records. Manual authenticated tests above require the existing administrator account.

For safe public-submission diagnosis, `node scripts/diagnose-submission.mjs` validates configuration without printing credential values. Adding `--submit` deliberately inserts one fictional demo record; it does not read existing applications.

## Internship Submission

- Developer: Swe Zin Aung (Derrick)
- Organization: [@Nexlevr](https://github.com/Nexlevr)
- Domain: AI-Native Full Stack
- Track: Intermediate
- Quest 1: Internship Application Tracker

  This project was developed as an independent,
  AI-assisted internship demonstration using fictional data.

Live Demo:
https://nexlevr-internship-tracker.vercel.app/
