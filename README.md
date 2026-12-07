# Love & Good Works Club

The public home features the club graphic and Hebrews 10:24–25. Members sign in with a one-time email code, provide their first and last names and optional birthday, and wait for administrator approval. Approved members can access prayer lists, the calendar, and resources. The account at `CLUB_ADMIN_EMAIL` becomes the first administrator after verifying its email and completing its profile.

## Local setup

Use Node 22 or newer. Run `npm ci`, copy `.env.example` to `.env.local`, and configure the database and identity settings for this environment. Use an isolated database branch for development.

- Set `DATABASE_URL` to the club PostgreSQL database. Use a direct connection for schema changes.
- Set `BETTER_AUTH_URL` to the site origin, `BETTER_AUTH_SECRET` to a unique random secret of at least 32 characters, and `CLUB_ADMIN_EMAIL` to the intended initial administrator.
- Set `POSTMARK_FROM` to an approved sender and `POSTMARK_SERVER_TOKEN` to the transactional server token. Set `POSTMARK_REPLY_TO` to the monitored inbox that should receive replies. Direct mail to the sender address requires inbound mail routing for the domain. Sign-in codes expire after ten minutes.
- The calendar uses the existing Google Calendar settings. Sharing permissions on Google Calendar itself are managed in Google Calendar.

Run `npm run db:init` to create the Better Auth and application tables. Run `npm run db:seed` to populate sample resources if needed. Start with `npm run dev`. Use `npm run lint` and `npm run build` before deployment.

## Prayer lists

Administrators can publish a dated PDF at `/admin/lists`. The upload form extracts reading text for the administrator to review. Scanned PDFs can be published with optional pasted text. The prayer page opens the newest dated list and provides a history, original PDF download, and print option. Member prayers stay attached to that date when a PDF is corrected. The separate request form sends a private submission to the admin review queue.

To import a dated PDF archive, install Poppler (`pdftotext`) on the machine running the import. Preview the dates and extraction count locally, then write to the configured database.

```sh
node scripts/import-prayer-lists.mjs "/path/to/Prayer Requests"
node scripts/import-prayer-lists.mjs "/path/to/Prayer Requests" --write
```

The importer selects the amended edition when the archive contains both editions for one date. It retains each selected original PDF and its reading text in PostgreSQL. Re-importing updates changed PDFs in a single transaction and preserves member prayers. Keep private PDFs outside the repository and public assets.

## Switching the live site

Configure the identity and Postmark settings for the production origin, apply `npm run db:init`, and release the application. Verify the initial administrator, approve a member, check a PDF download, and import the archive into the intended database. Retire the old site-password environment variables after cutover. The old shared cookies do not grant access.

Once the old app is retired, apply `db/migrations/remove-studies.sql` to remove the retired study records. This cleanup is separate from ordinary database setup so it can be scheduled after cutover.
