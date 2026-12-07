# Love & Good Works Club

The public home features the club graphic and Hebrews 10:24–25. Visitors submit one membership request with their name, email, and optional birthday. An administrator reviews the queue at `/admin`. Approval sends the first email. The private link lets the member choose a password, verify their email, and sign in. Returning members use email and password. Passkeys remain optional. Existing signed-in members can set their first password under Account.

## Local setup

Use Node 22.18 or newer. Run `npm ci`, copy `.env.example` to `.env.local`, and configure the database and identity settings for this environment. Use an isolated database branch for development.

- Set `DATABASE_URL` to the club PostgreSQL database. Use a direct connection for schema changes.
- Set `BETTER_AUTH_URL` to the site origin, `BETTER_AUTH_SECRET` to a unique random secret of at least 32 characters, and `CLUB_ADMIN_EMAIL` to the intended initial administrator.
- Set `POSTMARK_FROM` to an approved sender and `POSTMARK_SERVER_TOKEN` to the transactional server token. Set `POSTMARK_REPLY_TO` to the monitored inbox that should receive replies. Direct mail to the sender address requires inbound mail routing for the domain.
- The calendar uses the existing Google Calendar settings. Sharing permissions on Google Calendar itself are managed in Google Calendar.

Run `npm run db:init` to create the Better Auth and application tables. Run `npm run db:seed` to populate sample resources if needed. Start with `npm run dev`. Use `npm run lint` and `npm run build` before deployment.

## Invitations and recovery

The approval link can be redeemed once within 30 days. Members can open any earlier approval email and request a fresh link for the same approved address, including after using the link or after it expires. Merely opening the page never sends mail or claims the link. Repeating a public membership request never sends mail. Members can set a replacement password through a fresh private link. Saving it signs out earlier sessions. The public sign-in and password-help screens send no mail. Revoking membership invalidates its links and removes sessions, passwords, and passkeys.

Each database permits three invitation attempts per member per rolling day, at least a minute apart, and 80 total per rolling 31 days. Unconfirmed deliveries count toward those limits. Admins see the latest delivery status and can retry delivery from the member list. Postmark usage from other environments sharing a server is separate from the application's per-database counter.

On a fresh installation, submit the public form for the address configured in `CLUB_ADMIN_EMAIL`, then run `npm run admin:invite` in the trusted server environment. This sends a setup link to that address. The same command restores access for an existing administrator who has lost their sign-in methods and approval email. For members who signed in before passwords were added, use Account while signed in or send a setup invitation from the admin member list. Each site origin has its own passkeys.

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
