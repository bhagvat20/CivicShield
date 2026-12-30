# CivicShield REST API Reference (v1)

Base URL: `http://localhost:5000/api/v1`  
Authentication: `Authorization: Bearer <JWT_TOKEN>`

## Health
- `GET /health` — Service status check.

## Authentication (`/auth`)
- `POST /auth/register` — Register a citizen account (`{ name, email, password, phone?, ward? }`).
- `POST /auth/login` — Authenticate and receive JWT token + user profile.
- `GET /auth/me` — Fetch authenticated user profile *(Auth)*.
- `PATCH /auth/profile` — Update own profile & notification preferences *(Auth)*.
- `POST /auth/change-password` — Change own password *(Auth)*.

## Departments (`/departments`)
- `GET /departments` — List municipal departments with active counts.
- `POST /departments` — Create department *(Admin)*.
- `PATCH /departments/:id` — Update department *(Admin)*.
- `DELETE /departments/:id` — Soft-deactivate department *(Admin)*.

## Categories & Routing (`/categories`)
- `GET /categories` — List issue categories and default department mappings.
- `POST /categories` — Create category *(Admin)*.
- `PATCH /categories/:id` — Update routing mapping / severity weights *(Admin)*.

## Users (`/users`)
- `GET /users/workers` — List active field workers in scope *(Officer, Admin)*.
- `GET /users/officers` — List active officers *(Officer, Admin)*.
- `GET /users` — Paginated user list with filters *(Admin)*.
- `POST /users` — Provision staff or citizen account *(Admin)*.
- `PATCH /users/:id` — Update role, department, or active status *(Admin)*.

## Complaints (`/complaints`)
- `GET /complaints/map` — Geocoded map markers (`status`, `priority`, `categoryId`, `ward`, `resolved`, `bbox`).
- `GET /complaints/nearby` — MongoDB `$near` geospatial query (`lat`, `lng`, `radiusMeters`).
- `GET /complaints` — Paginated list strictly scoped by role (Citizen = own, Officer = dept, Worker = assigned, Admin = all).
- `POST /complaints` — Submit complaint (multipart `photos[]` supported). Auto-routes, scores risk, sets SLA, emits Socket.IO.
- `GET /complaints/:id` — Full complaint dossier including status history, assignments, evidence, escalations, feedback, linked duplicates.
- `PATCH /complaints/:id/status` — Validated status transition with required explanation *(Officer, Worker, Admin)*.
- `POST /complaints/:id/verify` — Verify/flag issue & refresh risk score *(Officer, Admin)*.
- `POST /complaints/:id/assign` — Dispatch field worker or manually reassign department *(Officer, Admin)*.
- `POST /complaints/:id/evidence` — Upload stage-tagged evidence photos (SHA-256 locked).
- `PATCH /complaints/:id/evidence/:evidenceId/verify` — Approve/reject evidence *(Officer, Admin)*.
- `GET /complaints/:id/duplicates` — Run spatial + text duplicate detection *(Officer, Admin)*.
- `POST /complaints/:id/duplicates/link` — Link duplicate to master while preserving original citizen record *(Officer, Admin)*.
- `POST /complaints/:id/feedback` — Submit post-resolution ratings & optional reopen request *(Citizen owner)*.
- `POST /complaints/:id/escalate` — Manually escalate complaint *(Officer, Admin)*.
- `POST /complaints/:id/recalculate-risk` — Recalculate risk using live `SystemSetting` weights *(Officer, Admin)*.

## SLA & Escalations (`/sla`)
- `GET /sla/configs` — View configurable SLA policies *(Officer, Admin)*.
- `PUT /sla/configs/:priority` — Update SLA hours, warning %, escalation rules *(Admin)*.
- `GET /sla/monitor` — Live SLA watchlist with elapsed % and remaining hours *(Officer, Admin)*.
- `GET /sla/escalations` — Escalation history log *(Officer, Admin)*.
- `POST /sla/scan` — Trigger manual SLA overdue & escalation scan *(Officer, Admin)*.

## Notifications (`/notifications`)
- `GET /notifications` — List authenticated user's notifications & unread count.
- `PATCH /notifications/:id/read` — Mark single notification read.
- `PATCH /notifications/read-all` — Mark all read.

## Analytics & Reports (`/analytics`)
- `GET /analytics/overview` — KPIs + breakdowns by status, priority, category, department, ward *(Officer, Admin)*.
- `GET /analytics/hotspots` — Spatial grid binning + z-score hotspot analysis *(Officer, Admin)*.
- `GET /analytics/trends` — Weekly regression trend projection (explicitly marked illustrative) *(Officer, Admin)*.
- `GET /analytics/feedback` — Citizen feedback & reopen records *(Officer, Admin)*.
- `GET /analytics/export` — Download CSV report *(Officer, Admin)*.

## Administration (`/admin`)
- `GET /admin/audit-logs` — Paginated governance/security audit trail *(Admin)*.
- `GET /admin/settings` — Fetch risk weights, duplicate thresholds, hotspot config, and AI adapter status *(Officer, Admin)*.
- `PUT /admin/settings` — Update intelligence engine parameters live *(Admin)*.
- `GET /admin/ai-status` — Honest replaceable AI adapter status *(Auth)*.
