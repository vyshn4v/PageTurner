# Full-Stack Private Document Assistant (RAG)

## 1. Overview
A production-grade Private Document Assistant (RAG) application built with React.js, Nest.js, Supabase, and LangGraph inside an Nx Monorepo (`nx dev`).

---

## 2. Documentation Hub & References
All detailed specifications and engineering practices are maintained under `/docs`:

* 📘 **[docs/IMPLIMENTATION_PLAN.md](docs/IMPLIMENTATION_PLAN.md)**
  * **Phase 1:** Authentication (OAuth, Email/Password), Redis OTP (5-min expiry), BullMQ email queues, rate limiting, and 1-click demo login.
  * **Phase 2:** Document upload UI, server-side metadata validation (<5MB, PDF/DOCX/TXT), presigned direct-to-Supabase URLs, background progress, and single-concurrency lock (1 process at a time).
  * **Phase 3:** Serverless Edge extraction (`unpdf`/`mammoth`), Google Gemini embeddings, PostgreSQL `pgvector`, and LangGraph Evaluator-Optimizer RAG loop (2–3 iterations).
  * **Phase 4:** Reusable UI component library (`libs/ui-components`) and route-based code splitting (`React.lazy` + `Suspense`).
  * **Infrastructure:** PostgreSQL + `pgvector` schema, Terraform IaC, and complete `.env` configuration catalog.

* 🎨 **[docs/UI_IMPLIMENTATION_PLAN.md](docs/UI_IMPLIMENTATION_PLAN.md)**
  * Design specification, color system, typography, component layouts, and behavior specifications.
  * Interactive UI reference prototype located inside docs at [docs/design/index.html](docs/design/index.html).

* 📙 **[docs/DEVELOEPMENT_PRACTICE.md](docs/DEVELOEPMENT_PRACTICE.md)**
  * Nx monorepo commands (`nx dev`, build, test).
  * Engineering guidelines: Clean Code, Controller/Service/DTO separation, strict TypeScript (no `any`), and Git workflow.

---

## 3. Strict Engineering Invariants
1. 🔒 **Zero Hardcoding Rule:** All configurable values, API keys, ports, and limits **MUST be in `.env`**. No hardcoding in code.
2. 🛡️ **Data Privacy:** All database and vector search queries must strictly enforce tenant isolation (`WHERE documents.user_id = $userId`).
3. ⚡ **Zero Server Bottleneck:** Heavy document extraction, chunking, and embedding generation must run serverless via Supabase Edge Functions—never on the Nest.js API server.
4. 🎨 **Component-Scoped CSS Separation:** Every React component (`.tsx`) must have its own dedicated `.css` file placed adjacent to it (e.g. `Button.tsx` ➔ `Button.css`). Zero monolithic stylesheets and zero static inline styles (`style={{ ... }}`). Inline styles are permitted only for dynamic runtime calculations.
5. 📱 **Mobile-First Architecture:** All UI styling and layout design MUST strictly follow a Mobile-First approach. Base CSS rules define the default mobile experience (320px–480px, single-column, touch-friendly targets, dynamic viewport units `dvh`), with progressive enhancements applied using `min-width` media queries (e.g., `@media (min-width: 761px)`). Desktop-first `max-width` overrides are strictly forbidden.
