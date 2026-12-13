# AnchorPoint Backend

Production-ready **Node.js + Express + TypeScript** backend powered by **Supabase (PostgreSQL + Auth)** for the AnchorPoint Chrome Extension (`frontend/AnchorPoint`).

## Features

- **Supabase Auth & Profile (`/api/auth/*`, `/api/me`)**
  - Verifies Supabase Bearer JWTs via `requireAuth` and creates per-request user-scoped Supabase clients so PostgreSQL Row-Level Security (RLS) is enforced at the database layer.
  - `GET /api/me` and `PATCH /api/me` match `SettingsData.user` (`{ name, initial }`) and include `plan_tier` (`free | pro`) while blocking client-side billing self-escalation.
- **Billing & Entitlements (`/api/billing/entitlements`, `/api/webhooks/billing`, `requirePro`)**
  - `plan_tier` (`free | pro`) stored on `public.profiles` with a database trigger preventing user self-escalation.
  - `requirePro` middleware gates Pro routes (wired to `GET /api/insights/export`).
  - `POST /api/webhooks/billing` verifies raw-body HMAC-SHA256 signatures (`x-billing-signature`), deduplicates events via `public.billing_webhook_events`, and transitions `plan_tier` using the service-role client.
- **Tasks & Settings CRUD (`/api/tasks`, `/api/settings`)**
  - Full CRUD for `TodoTaskItem` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with automatic `endTime` derivation and filtering (`today`, `upcoming`, `overdue`, `done`, `search`, `sort`).
  - `GET`, `PUT`, and deep-partial `PATCH` for `SettingsData` with domain normalization and automatic sync of `SettingsData.user` with `profiles`.
- **Flexible Telemetry & Insights (`/api/telemetry/batch`, `/api/insights`)**
  - `POST /api/telemetry/batch` accepts `AiAnalysisSample[]` directly (or `{ samples: [...] }`) plus optional fields (`session_id`, `task_id`, `event_type`, `domain`, `user_feedback`) and a `metadata` JSONB column (any extra AI model keys are preserved into `metadata` automatically).
  - `GET /api/insights?range=day|week|month` returns the exact `InsightsData` contract expected by `Insights.tsx`.
- **Security & CORS**
  - `helmet`, `express-rate-limit`, `zod` validation, and CORS allowing `chrome-extension://*` and `http://localhost:5173`.

## Setup

1. **Install dependencies:**
   ```bash
   cd backend
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `BILLING_WEBHOOK_SECRET`.

3. **Apply SQL migrations in Supabase:**
   Run the files in `supabase/migrations/` in order via the Supabase SQL Editor or Supabase CLI (`supabase db push`):
   1. `202612120001_profiles_and_auth.sql`
   2. `202612120002_tasks_and_settings.sql`
   3. `202612120003_telemetry_and_billing.sql`
   4. `202612130001_grant_table_privileges.sql`

4. **Run in development:**
   ```bash
   npm run dev
   ```

5. **Typecheck, test, and build:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm start
   ```
