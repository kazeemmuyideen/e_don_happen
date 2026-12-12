# E don happen

A postcode-first, nationwide community incident reporting application for Nigeria. Residents find an official NIPOST postcode by code, current location, or map link; select any INEC state/LGA; publish observations; confirm or dispute nearby reports; manage alert subscriptions; and receive in-app and optional browser push notifications. Manual national area selection remains a fallback when no postcode is resolved. Moderators review reports and record reasons for decisions. The backend domain is named **Neighbourhood Signal**.

## Project status

The integrated application is a functional development prototype, not a production release. The behavior and configuration sections here and in the development guide describe the current working tree. The guide's source-symbol appendix still links to [historical snapshot `09db39d`](https://github.com/johdanike/group_9b/tree/09db39de1b8b761a369135badbb0802e9f730f99) on `demo/pitch-integration`; those links are archival, not a description of current code. This documentation can be merged independently; its presence on `main` does not imply that the integrated runtime has been merged there.

Implemented: WhatsApp or SMS OTP with backend-canonical phone normalization, JWT sessions with rotated/revocable refresh tokens and server-side logout, postcode-first reporting with NIPOST lookup/autocomplete/reverse-geocoding and area-level public display, nationwide INEC state/LGA/ward geography with search plus national feed/map filters, persistent geospatial reports, independent community votes, moderator review with the full report-state workflow, resident appeals and moderator appeal review, duplicate-report merging, contributor history badges, category/radius subscriptions with per-category preferences and saved postcode places, inbox notifications, scanned image evidence with local/S3 storage, communities and responders, SOS fan-out with acknowledgement and in-app escalation, explicit emergency-SMS consent, dashboard incident grouping, report linking, editing and verification, subscription billing with payment capture, moderator analytics and queue filters, a super-admin user directory with restriction, role assignment, audit, and recent-report context, cursor-paginated personal report history with category/status filters, account data export and anonymizing deletion, automatic stale-report sweeps, WhatsApp HELP/STATUS/STOP/START/LANG commands, a health/readiness endpoint, fail-closed production startup validation, structured redacted request/error logs, security headers, request IDs, Redis-backed IP/user/device/OTP rate limiting, admin-only metrics, production container definitions, and an installable PWA with opt-in Web Push, install prompt, and offline/queue status. Console OTP, demo payments, passthrough scanning, and disabled external dispatch are development/test paths; production startup rejects the demo and insecure settings.

## Technology

| Layer | Stack |
| --- | --- |
| Web application | React 19, React Router 7, Vite 8, Tailwind CSS 4 |
| API | NestJS 12, TypeScript 6, Passport/JWT, class-validator |
| Persistence | PostgreSQL 15 with PostGIS, TypeORM |
| Infrastructure | Redis 7, Docker Compose, optional Cloudflare temporary tunnel |
| PWA | vite-plugin-pwa, Workbox, service worker, encrypted Web Push/VAPID |
| Validation | Vitest (backend and frontend), Node.js HTTP integration tests, Oxlint, TypeScript typecheck, npm audit, TypeORM migration verification |

## National geography data

The geography API serves a vendored dataset of 37 states, 774 LGAs, and 8,809 wards from INEC hierarchy data. State metadata comes from `@some19ice/nigeria-geo-core`, LGA coordinates come from `nigeria-lga-data` with `@some19ice` fallback, and the INEC hierarchy/wards package is `nigeria-inec-geo`; these sources are MIT-licensed. LGA/state points are approximate centroids, not official boundaries. Postcode coverage still depends on licensed NIPOST data and the configured NIPOST API; an empty `NIPOST_API_KEY` leaves format-only validation and national area fallback.

## Getting started

Use Node.js 24, npm 11, Git, and Docker Desktop with Linux containers. Run commands from the repository root. On Windows, use `npm.cmd` if PowerShell execution policy blocks `npm`.

```sh
git switch demo/pitch-integration
npm ci
```

Copy `backend/.env.example` to `backend/.env` without overwriting existing settings (`Copy-Item backend/.env.example backend/.env` in PowerShell, or `cp backend/.env.example backend/.env` on macOS/Linux).

```sh
npm run db:up
npm run build
npm run demo:seed
npm run dev
```

Open the application at http://127.0.0.1:5173 and API documentation at http://127.0.0.1:3000/api/docs. Vite forwards `/api` to the backend on port 3000. Local PostgreSQL uses port 55432 and Redis uses 56379. `npm run db:down` stops containers while retaining database volumes.

OTP delivery uses `OTP_DELIVERY_DRIVER` (falling back to `WHATSAPP_DRIVER`): `whatsapp` uses the Meta WhatsApp Cloud API with an approved authentication template, `sms` posts to the configured `SMS_API_URL`, and `console` is demo-only. Set the selected provider's credentials plus `WHATSAPP_OTP_SECRET`; production startup rejects console delivery, placeholder secrets, and insecure CORS/proxy settings. Local demo uses `WHATSAPP_DRIVER=console`: request a code in the application and read it on the host from `backend/.local/demo-otps.json`. The private mailbox must never be committed or served publicly. Backend canonicalization converts 11-digit Nigerian numbers starting with `0` to `+234` and accepts formatted international numbers. The seed provides fictional accounts `+2348000000001` through `+2348000000005`; the fourth is a moderator and the fifth is a super admin for the Admin users page. Sample reports are illustrative.

## Admin users

A super admin sees an **Admin** tab in the dashboard. It searches users by display name or phone, filters by role and account status, pages through results, and shows totals for all users, the last seven days, and role/status groups. Selecting an account opens its ID, restriction reason and date, community, saved INEC areas, activity counts, five most recent reports, and ten most recent audit entries. The page can suspend or ban an account with an optional reason, reactivate it, promote an account to moderator, or assign it as a community responder or community admin after selecting an active community. The UI does not offer actions against the signed-in admin or repeated promotion of existing moderators/super admins.

The underlying API is super-admin-only: `GET /api/admin/users` (search/filter/paginate), `GET /api/admin/users/summary`, and `GET /api/admin/users/:id`. List responses omit internal metadata and privacy settings. Suspend/ban actions revoke refresh sessions and record an audit entry; reactivation, moderator promotion, and community responder/admin assignment also record audit entries. Community assignments use `POST /api/auth/assign-responder` or `POST /api/auth/assign-community-admin` with a `userId` and `communityId`.

The demo account `+2348000000005` (Kemi) is the local super admin. There is no production super-admin bootstrap endpoint. To provision the first production super admin, have the person sign in normally, then run a controlled database update (for example `UPDATE users SET role = 'super_admin' WHERE phone = '+234...'`) and confirm access before granting further admin actions.

## Moderation and operations

Moderators and super admins use the **Moderation** tab to review the report queue, inspect a report's action history, and move reports through the supported state transitions with a reason. The queue supports selecting multiple duplicate reports and merging them into the first selected report. The **Operations** tab creates and edits incidents, links or unlinks reports, verifies incidents, and reviews pending resident appeals as approved or rejected.

Residents open their own report from **My reports** to submit an appeal against a moderation action that has no existing appeal. Appeal reasons must be at least 20 characters. Report authors and staff can read a report's action history; unrelated residents cannot.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start backend and frontend development processes |
| `npm run build` | Compile backend and build the PWA |
| `npm test` | Run backend and frontend unit tests |
| `npm run test:frontend` | Run frontend unit tests |
| `npm run test:e2e` | Run HTTP integration tests using its own API process and the configured demo database |
| `npm run health` | Probe `GET /api/health` (override with `HEALTH_URL`) and exit non-zero when unhealthy |
| `npm run lint --workspace backend` | Run type-aware backend linting |
| `npm run demo:seed` | Add guarded, idempotent sample data after building |
| `npm run demo:serve` | Serve built frontend and proxy the API on port 4173 |
| `npm run demo:share` | Start an optional temporary public HTTPS tunnel |

Backend-only scripts `typeorm`, `migration:generate`, `migration:run`, `migration:revert`, and `migration:show` use `backend/src/config/typeorm.datasource.ts`. The initial migration installs `postgis`/`uuid-ossp` and creates all current tables; later migrations add query indexes, subscription-area tables, and report `state_code`/`lga_id`/`ward_id` columns. `DEMO_MODE` schema synchronization is development-only.

## Mobile and PWA access

For a built application, run the compiled backend (`npm run start:prod --workspace backend`) and `npm run demo:serve` in separate terminals after `npm run build`. `start:prod` names the compiled entry point; it does not set `NODE_ENV`. Set `NODE_ENV=production` explicitly to activate startup validation and disable Swagger by default.

Install `cloudflared` or set `CLOUDFLARED_PATH` to its executable, then run `npm run demo:share`. Open the printed HTTPS URL on the phone. The host computer and processes must remain running. A new tunnel URL is a new browser origin and requires a new installation/subscription. Plain HTTP on a LAN generally cannot provide PWA installation or Web Push; `localhost` on a phone refers to the phone itself.

Enable notifications through the application's explicit permission button. On supported iPhones/iPads, install through Safari's Add to Home Screen and launch the installed app before enabling push. The PWA caches its shell, not report data or offline writes. Provider acceptance does not prove notification display.

## Production containers

`backend/Dockerfile` and `frontend/Dockerfile` build the production API and Nginx-hosted PWA images from the repository root. `docker-compose.prod.yml` defines PostgreSQL/PostGIS, Redis, a one-shot migration service, the backend, and the frontend. Nginx proxies `/api` to the backend; only port 80 is published.

Copy `deploy/.env.production.example` to `deploy/.env.production`, replace every placeholder secret, then start the stack. The local `docker-compose.yml` remains a dependencies-only development file.

```sh
cp deploy/.env.production.example deploy/.env.production
docker compose --env-file deploy/.env.production -f docker-compose.prod.yml up -d --build
```

## Repository layout

```text
backend/src/       Nest modules, entities, DTOs, guards, services, seed
frontend/src/      Pages, shared components, API/session/push helpers, service worker
frontend/public/   Icons and static assets
deploy/            Production environment template
scripts/           Development launcher, integration suite, static/API proxy, tunnel
init-scripts/      Fresh-database PostGIS initialization
docs/              Development and implementation reference
```

## Development and deployment

Read [the development guide](docs/DEVELOPMENT.md) for setup, architecture, current configuration, API routes, data models, workflows, tests, troubleshooting, and production prerequisites; its source-symbol appendix is a pinned historical snapshot. CI runs build, lint, backend typecheck, backend and frontend unit tests, e2e tests, a production-dependency audit, migration verification against a fresh database, production compose validation, and both container image builds.

Keep changes focused and reviewable. Run the checks relevant to a change, document API/configuration changes, and submit a pull request. Never commit `.env`, backend `.local` data, private notes, VAPID private keys, access tokens, or real personal data. Use synthetic fixtures when testing.

Production requires a stable HTTPS origin, managed secrets, `NODE_ENV=production` with passing startup validation, reviewed migrations, backups, and operational monitoring. Demo schema synchronization, console OTPs, demo payments, passthrough scanning, and disabled external dispatch are development/test defaults; startup rejects the unsafe ones. Swagger is off in production unless `SWAGGER_ENABLED=true`. See the guide's release checklist before deploying.

## License

No open-source license has been granted. The backend package is marked `UNLICENSED`; obtain the repository owner's permission for redistribution or reuse.
