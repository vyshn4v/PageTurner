# Full-Stack Private Document Assistant (RAG): Implementation Plan

> **Documentation Navigation:**
> - 🎨 [UI Implementation Plan](UI_IMPLIMENTATION_PLAN.md) (Interactive Prototype: [design/index.html](design/index.html))
> - 📙 [Development Practice Guide](DEVELOEPMENT_PRACTICE.md)
> - 📋 [Project Root & Rules](../AGENTS.md)

## 1. Project Overview & Architecture
This project is an enterprise-grade, full-stack **Private Document Assistant (RAG)** built with **React.js**, **Nest.js**, and **Supabase (PostgreSQL + pgvector + Cloud Storage + Edge Functions)**.

---

## 2. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Monorepo & Build** | Nx (`nx dev`) | Workspace orchestration, shared TypeScript types, unified task runner |
| **Frontend** | React.js (Vite / TypeScript) | Document upload UI, progress indicator, real-time chat interface |
| **Backend** | Nest.js (Node.js / TypeScript) | Enterprise REST API, metadata validation, signed URL generation, auth |
| **Database** | PostgreSQL (Supabase) | Multi-tenant user data, document metadata, chat history |
| **Vector Engine** | `pgvector` (Supabase) | Native vector similarity search (HNSW index, cosine distance) |
| **File Storage** | Supabase Storage | Direct-to-storage uploaded raw files (PDF, DOC/DOCX) |
| **Serverless Ingestion** | Supabase Edge Functions (Deno) | Offloaded document text extraction, chunking, and embedding generation |
| **Caching & Queues** | Redis + BullMQ | Email queue, OTP temporary storage (5 min TTL), rate limiting |
| **Embedding AI** | Google Gemini `text-embedding-004` | 768-dimensional semantic embeddings (Free tier, 0% card) |
| **Generation AI** | Google Gemini 1.5 Flash / Pro | Fast, accurate LLM answer generation |
| **Agentic Framework** | LangGraph (TypeScript / Python) | Self-corrective Evaluator-Optimizer feedback loop (2–3 iterations) |
| **IaC** | Terraform (Supabase Provider) | Automated provisioning of buckets, extensions, and schemas |

---

## 3. Phase-by-Phase Technical Specifications

### PHASE 1: Authentication, Redis & Security

#### 1.1 Authentication Options
- **Google OAuth 2.0:** One-click Gmail sign-in returning a validated JWT token.
- **Email & Password Registration:** Secure signup with Bcrypt password hashing (salt rounds: 12).
- **Email Verification (Mandatory for Email/Password):**
  - When user registers with email/password, an OTP (6-digit numeric) is generated.
  - The OTP is stored in **Redis** with a strict **5-minute Time-To-Live (TTL)** (`EX 300`).
  - Key format: `otp:verify:<email>`.
- **Forgot Password Flow:**
  - Secure single-use token or OTP sent to email.
  - Stored in Redis with 15-minute TTL: `otp:reset:<email>`.
  - Once used, the token is deleted immediately to prevent replay attacks.
- **1-Click Demo Login Button:**
  - A dedicated button on the login screen for recruiters/interviewers.
  - Authenticates against a pre-seeded demo user (`demo@assistant.local` / `DemoPass123!`).
  - Allows full exploration of the application in seconds without registration.

#### 1.2 Asynchronous Email Queues (BullMQ + Redis)
- Transactional emails are processed asynchronously via **BullMQ** so API endpoints respond in < 50ms:
  - `email-queue`: Handles `WELCOME_EMAIL`, `VERIFY_OTP_EMAIL`, and `FORGOT_PASSWORD_EMAIL`.
  - Failed email deliveries retry up to 3 times with exponential backoff.

#### 1.3 Rate Limiting (Redis Throttler)
- Protect API endpoints against brute force and DDoS attacks.
- Implemented using `@nestjs/throttler` with the `ThrottlerStorageRedisService`.
- Configurable limits loaded entirely from `.env`:
  - `RATE_LIMIT_TTL`: Time window in seconds (e.g. 60).
  - `RATE_LIMIT_MAX`: Max requests per window (e.g. 20).

---

### PHASE 2: Document Ingestion, Presigned URLs & Concurrency

#### 2.1 Metadata Validation (Server-Side)
- Client sends document metadata to `POST /documents/request-upload`.
- Nest.js validates the request using `class-validator`:
  - **File Size:** Must be `< 5 MB` (Strict limit).
  - **MIME Types:** Restricted to:
    - `application/pdf` (.pdf)
    - `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (.docx)
    - `text/plain` (.txt)
  - **User Authentication:** Valid JWT Bearer token required.

#### 2.2 Presigned Direct-to-Supabase URLs
- If metadata is valid, Nest.js calls Supabase Storage API using the admin Service Role Key:
  `supabase.storage.from('documents').createSignedUploadUrl(filePath)`
- URL is valid for **60 seconds**.
- Nest.js creates an initial record in PostgreSQL: `status = 'PENDING_UPLOAD'`.
- Nest.js returns `{ signedUrl, token, filePath, documentId }` to the client.

#### 2.3 Frontend Upload & Progress
- React client performs a direct `PUT` upload to Supabase Storage using the signed URL.
- Heavy binary stream goes directly to Supabase cloud CDN; **0 MB of file data touches Nest.js server memory**.
- React UI tracks upload progress via `XMLHttpRequest` / `Axios` (`onUploadProgress`) displaying percentage (0% → 100%).
- User can navigate away or do other tasks while the upload continues in the background.

#### 2.4 User Concurrency Limit (1 Process at a Time)
- A user can only have **one document processing at a time**.
- If a user triggers a second upload while another document is in `PROCESSING` status, the backend rejects it with:
  `409 Conflict: "Another document is currently being processed. Please wait for it to complete."`
- Other activities (chatting, searching existing documents, account management) remain completely unrestricted.

---

### PHASE 3: Serverless Processing & LangGraph Agentic RAG

#### 3.1 Serverless Edge Ingestion (Supabase Edge Function)
- Automatically triggered when a new file lands in Supabase Storage (`storage.objects.create`).
- Executes on Supabase Cloud (Deno runtime) with zero load on your Nest.js server:
  1. Downloads file buffer from storage.
  2. Extracts text using `unpdf` (for PDF) or `mammoth` (for DOCX).
  3. Splits text into recursive chunks (800 characters with 150-char overlap).
  4. Generates 768-dimensional embeddings using Google Gemini `text-embedding-004`.
  5. Inserts chunks + embeddings into `document_chunks` table in PostgreSQL.
  6. Updates document record: `status = 'COMPLETED'`.

#### 3.2 Question Answering via LangGraph (Self-Corrective RAG)
Instead of a simple one-shot retrieval, questions are processed via a **LangGraph State Graph** implementing an **Evaluator-Optimizer loop**:

```mermaid
flowchart TD
    Start(["User Asks Question"]) --> EmbedQ["1. Embed Question (Gemini text-embedding-004)"]
    EmbedQ --> ToolRetriever["2. pgvector Retriever Tool (Cosine Search)"]
    ToolRetriever --> Generator["3. Generator AI (Draft Answer from Context)"]
    Generator --> Evaluator["4. Evaluator AI (Critic & Fact-Checker)"]
    
    Evaluator --> Check{"Does answer fully satisfy question<br/>& match facts without hallucination?"}
    
    Check -->|"YES"| FinalAnswer(["Deliver Verified Answer"])
    Check -->|"NO & Loop < 3"| ReWriter["5. Query Refiner / Polisher"]
    Check -->|"NO & Loop >= 3"| FinalAnswer
    ReWriter --> ToolRetriever
```

- **Loop Rules:**
  - Evaluator AI grades answer quality from 1 to 5 based on grounding and completeness.
  - If score < 4, query is rewritten and alternative chunks are retrieved.
  - Max loop count: **3 iterations** to guarantee fast user response times.

---

### PHASE 4: Frontend Architecture — Reusable UI Primitives & Route Code-Splitting

For complete visual design and interaction rules, see [UI Implementation Plan](UI_IMPLIMENTATION_PLAN.md) and [Interactive UI Prototype](design/index.html).

#### 4.1 Reusable UI Component Library (`libs/ui-components`)
To eliminate repetitive UI code and enforce consistency across the entire application, all generic UI elements reside in a shared Nx library (`libs/ui-components`) under the **"Compose, Never Duplicate"** rule:
- **Button:** Reusable variants (`primary`, `secondary`, `outline`, `danger`, `ghost`) with built-in loading spinners and disabled states (`Button.tsx` + `Button.css`).
- **Input / Form Elements:** Centralized text, password, and number inputs with floating labels, icons, and automated validation error message rendering (`Input.tsx` + `Input.css`).
- **Modal / Dialog:** Accessible popup modal with backdrop overlay, animation, header, close button, and action buttons (`Modal.tsx` + `Modal.css`).
- **ProgressBar:** Animated 0%–100% progress bar with status labels for background document uploads (`ProgressBar.tsx` + `ProgressBar.css`).
- **Badge:** Status indicators with color-coding for document states (`Badge.tsx` + `Badge.css`).
- **Card:** Reusable container panels with consistent border, rounded corners, padding, and elevation shadows (`Card.tsx` + `Card.css`).
- **PageLoader / Skeleton:** Reusable placeholder skeleton screens and spinners for loading states (`PageLoader.tsx` + `PageLoader.css`).

> **Engineering Rule:** Feature screens (`LoginPage`, `RegisterPage`, `DocumentsPage`, `ChatPage`) must **never write raw buttons or input markup**. They must strictly compose these shared UI primitives.

#### 4.2 Component-Scoped CSS Separation Standard
- **1-to-1 File Pairing:** Every component has its own isolated stylesheet (e.g., `Button.tsx` paired with `Button.css`, `DocumentsPage.tsx` with `DocumentsPage.css`).
- **Zero Static Inline Styles:** No hardcoded style objects in JSX. Inline styles are allowed only for runtime dynamic values (such as upload progress percentage width).
- **Global CSS Scope:** `global.css` is strictly reserved for `:root` design tokens, CSS variables, and base element resets.
- **Route-Based CSS Chunking:** Component CSS imports enable Vite to generate isolated, route-scoped CSS chunks during build.

#### 4.3 Route-Based Code Splitting (`React.lazy` & `Suspense`)
To guarantee sub-300ms initial load times and prevent bundling the entire application into one heavy JavaScript file:
- Every top-level page is dynamically imported via **`React.lazy()`**:
  ```tsx
  const LoginPage = React.lazy(() => import('../features/auth/LoginPage'));
  const RegisterPage = React.lazy(() => import('../features/auth/RegisterPage'));
  const DocumentsPage = React.lazy(() => import('../features/documents/DocumentsPage'));
  const ChatPage = React.lazy(() => import('../features/chat/ChatPage'));
  ```
- All routes are wrapped inside `<Suspense fallback={<PageLoader />}>` so transitions between pages are instant and smooth.
- When an unauthenticated user visits `/login`, the browser **only downloads ~20KB** for the login chunk, keeping the heavy document upload, PDF parser, and chat dependencies unloaded until needed.

---

## 4. Database Schema (PostgreSQL + pgvector)

```sql
-- Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    google_id TEXT UNIQUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Documents Table
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INT NOT NULL,
    status TEXT DEFAULT 'PENDING_UPLOAD', -- PENDING_UPLOAD, PROCESSING, COMPLETED, FAILED
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document Chunks Table (Vectors)
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,
    embedding vector(768) NOT NULL, -- 768 for Gemini text-embedding-004
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fast Vector Search Index
CREATE INDEX document_chunks_embedding_idx 
ON document_chunks USING hnsw (embedding vector_cosine_ops);
```

---

## 5. Infrastructure as Code (Terraform)
All Supabase infrastructure will be declared under `terraform/`:
- `terraform/main.tf`: Configures Supabase provider, storage bucket (`documents`), public/private access rules, and file size limits (5MB).
- `terraform/variables.tf`: Declarative inputs for API tokens and project references.

---

## 6. Environment Configuration Catalog (`.env`)
Strict rule: **NO HARDCODED VALUES**. Everything lives in `.env`:

```env
# Server
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# Auth & JWT
JWT_SECRET=replace_with_strong_secret_key
JWT_EXPIRES_IN=7d

# Google OAuth
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=20

# Supabase (New Scoped Keys: sb_publishable_... and sb_secret_...)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
SUPABASE_SECRET_KEY=sb_secret_your_key_here
DATABASE_URL=postgresql://postgres.ref:password@aws-0-us-east-1.pooler.supabase.com:5432/postgres

# AI Models
GEMINI_API_KEY=your_gemini_api_key

# Email
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=re_your_token
SMTP_FROM=no-reply@yourdomain.com

# Demo User
DEMO_USER_EMAIL=demo@assistant.local
DEMO_USER_PASSWORD=DemoPass123!
```
