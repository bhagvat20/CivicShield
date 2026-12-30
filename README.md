# CivicShield — Government Infrastructure Risk & Complaint Intelligence Platform

CivicShield is a full-stack smart-city complaint management, geospatial risk intelligence, and SLA accountability platform built for municipal operations.

> **Transparency Note:** CivicShield's risk scoring, duplicate detection, hotspot analysis, and trend projections are powered by genuine, deterministic, admin-configurable algorithms backed by MongoDB `2dsphere` geospatial indexes. No opaque or unverified "AI" claims are made unless a real external provider is configured through the replaceable `ICivicAIService` adapter (`server/src/services/aiService.ts`). Predictive trend forecasts are explicitly labeled as illustrative statistical projections.

## Key Capabilities

- **4 Role-Based Portals**: Citizen, Department Officer, Field Worker, and Government Administrator with strict JWT authentication, RBAC, citizen ownership isolation, and department-level scoping.
- **Complete 8-Status Lifecycle**: `Submitted` → `Under Verification` → `Verified` → `Assigned` → `In Progress` → `Resolved` → `Reopened` → `Rejected`, with validated state transitions and immutable status history.
- **Intelligent Configurable Department Routing**: Category-to-department mapping stored in MongoDB (`complaintcategories`) with manual reassignment support and full assignment trail.
- **Transparent 7-Factor Risk Scoring Engine (0–100)**: Combines category base severity, reported severity, public safety impact, log-scaled affected population, unresolved issue age, location sensitivity, and nearby repeat reports. Displays per-factor weighted point breakdowns.
- **Geospatial Duplicate Detection Engine**: Uses MongoDB `$near` (`2dsphere`) radius queries plus tokenized Jaccard + character bigram similarity. Officers link duplicates to master complaints while preserving each citizen's original record intact.
- **Tamper-Evident Evidence Locker**: JPEG/PNG/WebP/GIF upload validation (size + MIME + extension), SHA-256 checksum computation, locked storage preventing unauthorized overwrite, stage tracking (`submission`, `verification`, `before_work`, `after_work`, `resolution`), and officer verification decisions.
- **Configurable SLA Monitoring & Escalation**: `node-cron` background job tracks configurable targets (default: Critical 24h, High 48h, Medium 5d, Low 7d), warning thresholds, overdue breach flags, and multi-level escalation rules with history.
- **Real-Time Socket.IO Notifications**: Room-scoped WebSocket events (`user:<id>`, `dept:<id>`, `role:admin`) ensuring citizens strictly receive updates for their own complaints.
- **Geographic Intelligence Dashboard**: Interactive Leaflet + OpenStreetMap map with MarkerCluster, priority/category marker color modes, ward distribution filters, and z-score spatial hotspot overlays.
- **Citizen Feedback & Reopening**: Post-resolution overall, timeliness, and quality ratings with ability to reopen unresolved issues with an explanation.
- **Security & Governance**: `bcryptjs` password hashing, `helmet`, CORS policy, rate limiting, Zod validation, centralized error handling, and immutable `AuditLog` entries.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v6, Axios, Recharts, Leaflet + OpenStreetMap + `leaflet.markercluster`, Socket.IO Client, Lucide Icons.
- **Backend**: Node.js (v22), Express.js, TypeScript, MongoDB, Mongoose, JWT, `bcryptjs`, Zod, Multer, Socket.IO, `node-cron`, Nodemailer (optional SMTP), Helmet, `express-rate-limit`.
- **Testing**: Vitest, Supertest, `mongodb-memory-server` (runs against a real MongoDB instance with `2dsphere` indexes).

## Project Structure

```text
civicshield/
├── .env.example
├── package.json
├── API_DOCUMENTATION.md
├── server/
│   ├── src/
│   │   ├── config/          # env.ts, db.ts (local mongod / Atlas / in-memory fallback)
│   │   ├── models/          # 12 core collections + SystemSetting + geospatial indexes
│   │   ├── middleware/      # JWT auth, RBAC, department guard, audit logger, multer upload
│   │   ├── services/        # routing, riskScoring, duplicate, sla+cron, socket, notification, analytics, aiAdapter
│   │   ├── routes/          # REST API v1 routers
│   │   ├── seed/            # Realistic municipal seed dataset
│   │   ├── __tests__/       # Vitest + Supertest integration test suite
│   │   ├── app.ts
│   │   └── server.ts
└── client/
    ├── src/
    │   ├── components/      # AppLayout, ComplaintMap (Leaflet+Cluster+Hotspots), Badges
    │   ├── context/         # AuthContext, NotificationContext (Socket.IO)
    │   ├── pages/           # Landing, Auth, Citizen, Officer/Worker, Admin, Detail, Map
    │   ├── services/        # Axios API client, Socket.IO client
    │   └── types/
```

## Quick Start

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```
2. **Configure environment**:
   Copy `.env.example` into `server/.env` (or use the pre-created dev config).
   - For a local/Atlas MongoDB, set `USE_IN_MEMORY_DB=false` and `MONGODB_URI=mongodb://...`.
   - For zero-config local evaluation without installing MongoDB, set `USE_IN_MEMORY_DB=true`.
3. **Start the backend API** (auto-seeds on an empty database when `AUTO_SEED_EMPTY_DB=true`):
   ```bash
   npm run dev:server
   ```
   API runs at `http://localhost:5000` (health check: `/api/v1/health`).
4. **Start the React frontend**:
   ```bash
   npm run dev:client
   ```
   UI runs at `http://localhost:5173`.
5. **Run automated backend tests**:
   ```bash
   npm run test:server
   ```
6. **Production build**:
   ```bash
   npm run build
   ```

## Pre-Seeded Demo Accounts

All demo accounts share password: **`Civic@2026`**

| Role | Email | Scope |
|---|---|---|
| Government Administrator | `admin@civicshield.gov` | Global platform access, SLA/risk settings, audit logs |
| Roads Dept. Officer | `roads.officer@civicshield.gov` | Roads & Civil Works Department |
| Electrical Dept. Officer | `elec.officer@civicshield.gov` | Electrical & Street Lighting Department |
| Water Supply Officer | `water.officer@civicshield.gov` | Water Supply & Distribution Board |
| Drainage Officer | `drain.officer@civicshield.gov` | Stormwater Drainage & Sewerage Dept |
| Roads Field Worker | `roads.worker@civicshield.gov` | Assigned field tasks & before/after uploads |
| Citizen | `citizen@civicshield.gov` | Submit & track own complaints, feedback/reopen |
| Citizen 2 | `neha.verma@example.com` | Ownership isolation & duplicate report demo |

## Demonstration Workflow (Submission → Resolution)

1. **Submit as Citizen** (`citizen@civicshield.gov`): Open **Report an Issue**, select *Pothole*, pin coordinates on the Leaflet map, attach a photo, and submit. The backend auto-routes to **Roads & Civil Works**, computes the 7-factor risk score, sets SLA deadline, hashes the photo with SHA-256, and pushes real-time notifications.
2. **Verify & Link Duplicates as Officer** (`roads.officer@civicshield.gov`): Open the complaint dossier, click **Scan Duplicates** to see proximity + text matches, link duplicates if applicable, click **Verify Issue**, and dispatch **Vikram Gowda** (`roads.worker@civicshield.gov`).
3. **Execute Field Repair as Worker** (`roads.worker@civicshield.gov`): Open assigned task, upload `before_work` and `after_work` photos, transition status `In Progress` → `Resolved` with completion summary.
4. **Rate or Reopen as Citizen** (`citizen@civicshield.gov`): Receive instant Socket.IO notification, submit star ratings & comments (or check **Reopen** with an explanation to escalate back to the department).
5. **Monitor Governance as Admin** (`admin@civicshield.gov`): Inspect **Geo Intelligence** hotspot rings, run **SLA Scan Now**, review **Audit Logs**, export CSV reports, and live-tune weights in **System Settings**.
