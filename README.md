# kitna-re.

**Kitna lena hai? Kitna dena hai?** A personal money and udhaar tracker for the web. Try the isolated demo at `/demo`, or start a clean ledger at `/welcome`. Guest records live in the current browser. Clearing storage can permanently erase them.

![Original rupee note and coin illustration](public/buddies.svg)

## Run locally

Use Node 24 and npm. No service credentials are needed for local ledgers.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For offline use, stop the development server and run a production build.

```sh
npm run build
npm start
```

Open once online. Wait for service worker activation and reload before disconnecting. Use HTTPS or localhost. Choose Install app from the browser menu, or Share → Add to Home Screen in Safari on iOS. Use Settings to request persistent storage. Back up often, especially before clearing site data, switching browsers or replacing a device.

## Workflows

- **People** supports names, photos, opening balances, contact details, favorites, archives and merging. The Contact Picker depends on browser support.
- **Transactions** supports loans, repayments, due dates, references, categories, compressed JPEG receipts, duplication, reversals, recurring entries for review, soft deletion and version history. Restore records in Settings. Use a person's Settle balance action for a full repayment, or edit the proposed amount to make a partial repayment.
- **Dashboard** offers Quick add and speech input, for example “Rahul ko 500 diye”. Verify the proposal before saving. More opens bulk input and saved templates. Ctrl or Cmd + K opens search.
- **Groups** supports multiple payers and equal, custom or percentage splits. Group and accepted shared balances are separate from personal totals. Explicitly confirm completed group payments. A UPI request opens a payment app and never records success.
- **Reports** includes date filtering, cash movement, activity, balances and aging. Download PDF, Excel, CSV and JSON statements. Full JSON or password-protected backups include all currencies and receipts. Statement CSV import requires existing matching people. Imports skip existing IDs and ask for confirmation. Cloud users can import guest data under Backup. Remove the guest PIN before migrating. Migration leaves the source intact.
- **Settings** offers currencies, theme, an optional screen lock, device unlock where supported, personal profile, UPI ID, alerts, session revocation and recently deleted records.

## Configuration and deployment

Copy `.env.example` to `.env.local` or configure environment variables on a Node host. Never commit real secrets. Run `npm ci`, `npm run build`, then `npm start`. Keep the build's generated `public/sw.js` with the matching `.next` tree. Serve from the origin root. Static-only hosting cannot serve account APIs.

1. For accounts, configure **MONGODB_URI** with a database name on Atlas or a local replica set. MongoDB transactions require a replica set. Grant database-scoped read/write and index creation privileges and restrict network access. The application creates collections and indexes on use.
2. Set **AUTH_SECRET** to a long random secret, e.g. the output of `openssl rand -base64 32`. Set **NEXT_PUBLIC_APP_URL** to the exact public origin. Trust host headers only behind a trusted proxy that validates them. Configure Auth.js's **AUTH_URL** when needed by the host.
3. Set SMTP host, port, from, user and password for signup, verification and reset. Port 465 uses implicit TLS. Configure Google client credentials for OAuth, with redirect URI `https://your-domain/api/auth/callback/google`. Set **ADMIN_EMAIL** to a verified administrator. Admin APIs expose aggregate counts, user status, storage and feedback. They do not provide ledger browsing.
4. For optional reminders, generate VAPID keys with `npx web-push generate-vapid-keys`. Set the VAPID variables, a mailto subject and a separate **CRON_SECRET**. Schedule authenticated GET requests to `/api/cron` with `Authorization: Bearer <CRON_SECRET>`. No scheduler is provisioned by this repo. Signed-in users opt in under Settings. Only the account owner receives generic notifications. A delivery is claimed once per channel and scheduled occurrence. Failed deliveries are recorded and require operator review. Marking a repeating reminder Done schedules the next occurrence.
5. Rebuild after changing public variables. Use a dedicated origin, HTTPS and a trusted device. Verify backups, rate limits, proxy headers, email and push delivery, privacy terms, access controls and browser compatibility in staging before handling real customer data.

## Architecture

Next.js 16 App Router, strict TypeScript, React, Tailwind v4, Radix dialogs, Motion, Lucide, Sonner, Dexie, Serwist, Auth.js, Mongoose and MongoDB. The public shell is reused across paths using Next rewrites. API responses are excluded from the offline cache.

`src/lib/finance.ts` validates positive integer minor amounts, orders by timestamp and UUID, then derives each running balance. Lent and repayment made add to the balance. Borrowed and repayment received subtract. Each currency has its own ledger. Equal splits distribute leftover minor units by member order.

`src/lib/local.ts` uses a separate IndexedDB per account, guest and demo. A local transaction writes the row, audit entry and account outbox together. Foreground events, retries, periodic sync, manual sync and supported background sync drain the queue. Server changes use a per-owner cursor. The sync endpoint checks session ownership and records the write and mutation ID in one MongoDB transaction. Concurrent edits pause the outbox for review. Tombstones propagate deletions. Browser Web Locks coordinate concurrent workers and tabs.

## Verification

```sh
npm run check
npm run lint
npm test
npm run build
npx playwright install chromium
npm run integration
npm audit --omit=dev
```

The integration runner launches a disposable MongoDB replica set, local SMTP sink and production server on ports 2527 and 3100. It requires a MongoDB binary download on first use. Set CHROMIUM to an installed executable to bypass Playwright's browser download. No external messages are sent. Use a clean environment without production variables. Tests exercise local auth, sync replay, conflicts, tenant isolation, shared proposals, offline saves, backups, PDF and Excel downloads, device switching and responsive layouts.

## Scope and limitations

- This is a tested implementation for staging. It has no independent security audit, hosted deployment or production monitoring. The app lock is a local UI gate. Browser storage and server records are not end-to-end encrypted. Only encrypted backup files use PBKDF2 and AES-GCM. Logout retains account-specific records on this device. Remote revocation and account deletion cannot erase offline copies on other devices.
- The interface is primarily English. Hindi and Hinglish support is limited to greetings, speech preferences and selected parsing rules. Speech may require a remote browser service. PDF built-in fonts have limited non-Latin coverage. Use CSV, Excel or JSON for multilingual records.
- Receipts are compressed and synced as part of records. Cloudinary settings are reserved. There is no OCR, payment verification, business workspace switcher or multiple independent personal books per currency. Shared proposals target registered email addresses and support accept, reject and dispute. The QR opens the shared inbox. Username invitations, shared receipts and dedicated shared repayment workflows are outstanding.
- Background execution, WebAuthn and push depend on browser support. Reopen online to verify sync. Shared ledgers, email, admin and account management need connectivity. Browser storage can be evicted. Backups contain current records, not the outbox or device audit history.
- List rendering uses incremental pages. Reports and local reads still process full datasets. Overdue flags use deadlines within the current outstanding period and do not allocate partial repayments across individual loans. Some requested subroutes share a parent view. Admin feature flags, announcements, advanced analytics, full translation, deeper onboarding and additional gesture controls remain future work.

### Performance sample

One Cloud Linux run using Node 24 and headless Chromium measured 2.881 ms for the in-memory 10,000-entry sort and balance calculation. After seeding 10,000 persisted entries, offline reload to a verified visible balance took 280 ms. These are individual observations on generated data without receipt images. Device performance varies. See the Vitest and Playwright tests to repeat both measurements.
