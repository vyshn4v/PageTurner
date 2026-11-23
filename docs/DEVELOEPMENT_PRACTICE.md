# Development Practice Guide & Engineering Standards

> **Documentation Navigation:**
> - 📘 [Implementation Plan](IMPLIMENTATION_PLAN.md)
> - 🎨 [UI Implementation Plan](UI_IMPLIMENTATION_PLAN.md) (Interactive Prototype: [design/index.html](design/index.html))
> - 📋 [Project Root & Rules](../AGENTS.md)

## 1. Monorepo Architecture with Nx (`nx dev`)

Using **Nx** allows the frontend and backend to share TypeScript models and run with unified development commands:

```
private-document-assistant/
├── apps/
│   ├── backend/                 # Nest.js API Application
│   │   ├── src/
│   │   │   ├── modules/         # auth, mail, documents, rag
│   │   │   ├── common/          # filters, guards, interceptors
│   │   │   └── main.ts
│   │   └── .env                 # Backend environment variables
│   │
│   └── frontend/                # React.js (Vite + TypeScript)
│       ├── src/
│       │   ├── components/      # UI components (Dropzone, Chat, Navbar)
│       │   ├── hooks/           # useUpload, useChat, useAuth
│       │   └── App.tsx
│       └── .env                 # Frontend environment variables
│
├── libs/
│   └── shared-types/            # Shared DTOs, Enums, API Response interfaces
│       └── src/
│           ├── auth.types.ts
│           ├── document.types.ts
│           └── api-response.ts
│
├── supabase/                    # Supabase Edge Functions & SQL migrations
├── terraform/                   # IaC Supabase configuration
├── nx.json                      # Nx workspace configuration
└── package.json
```

### Essential Nx Commands

| Task | Command |
| :--- | :--- |
| **Start Backend** | `npx nx dev backend` (or `npx nx serve backend`) |
| **Start Frontend** | `npx nx dev frontend` (or `npx nx serve frontend`) |
| **Run Both Concurrently** | `npx nx run-many -t serve --parallel=2` |
| **Run All Unit Tests** | `npx nx run-many -t test` |
| **Build for Production** | `npx nx run-many -t build` |

---

## 2. Core Engineering Standards

### 2.1 The Zero-Hardcoding Rule (Mandatory)
* **Rule:** All configurable parameters, credentials, ports, rate limits, and timeouts **MUST be in `.env`**.
* Never commit secrets to Git. Maintain a clean `.env.example` file in both `apps/backend/` and `apps/frontend/`.
* In Nest.js, validate all `.env` variables at boot time using `@nestjs/config` with a strict validation schema (Joi or Zod) so the server fails fast if any key is missing.

### 2.2 Shared Types Across Full Stack
Because we are using an Nx monorepo, **never duplicate TypeScript models** between React and Nest.js:
* Put DTOs and interfaces in `libs/shared-types`.
* Both `apps/backend` and `apps/frontend` import from `@workspace/shared-types`.
* If a property changes on the backend, the frontend will get immediate compile-time type errors before running.

---

## 3. Nest.js Architecture Guidelines

### 3.1 Separation of Concerns
1. **Controllers:** Only receive HTTP requests, apply Guards (JWT/Roles/Throttler), validate DTOs, and delegate work. **Zero business logic.**
2. **Services:** Contain 100% of the business logic, external API integrations, and database interactions.
3. **DTOs:** Decorated with `class-validator` rules (`@IsString()`, `@Max()`, `@IsIn()`).
4. **Guards & Interceptors:** Centralized in `common/` for token verification and rate limiting.

### 3.2 Standardized API Response Schema
Every endpoint must return a uniform JSON format:

```typescript
// libs/shared-types/src/api-response.ts
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    statusCode: number;
    code: string;
    message: string;
  };
  timestamp: string;
}
```

* **Success (200/201):**
  ```json
  {
    "success": true,
    "data": { "documentId": "123", "signedUrl": "https://..." },
    "message": "Upload URL generated successfully",
    "timestamp": "2026-11-22T12:00:00.000Z"
  }
  ```
* **Error (400/401/500):**
  ```json
  {
    "success": false,
    "error": {
      "statusCode": 400,
      "code": "INVALID_FILE_TYPE",
      "message": "File size exceeds 5MB limit"
    },
    "timestamp": "2026-11-22T12:00:00.000Z"
  }
  ```

---

## 4. React.js Frontend Guidelines

1. **Component Cleanliness:**
   * Keep components under **150 lines of code**. Split large screens into sub-components (`FileUploadDropzone`, `UploadProgressBar`, `ChatMessageList`).
2. **Custom Hooks for Logic:**
   * Never write raw API calls directly inside UI components.
   * Encapsulate logic inside custom hooks:
     * `useAuth()`: Login, registration, OTP validation, demo login.
     * `useDocumentUpload()`: Metadata validation, presigned URL request, progress tracking.
     * `useRagChat()`: Message history, sending questions, rendering stream answers.
3. **State Management:**
   * Use **Zustand** for lightweight global auth session state.
4. **Component-Scoped CSS Separation Standard (Mandatory):**
   * **1-to-1 Component-to-CSS Mapping:** Every React component (`.tsx`) MUST maintain its styles in its own dedicated `.css` file placed directly adjacent to the component file (e.g., `Button.tsx` ➔ `Button.css`, `Card.tsx` ➔ `Card.css`, `DocumentsPage.tsx` ➔ `DocumentsPage.css`).
   * **No Monolithic Stylesheets:** Never bundle styles for multiple distinct components into a single file. Each component directly imports only its own stylesheet (e.g., `import './Button.css'`).
   * **Zero Static Inline Styles:** Never write static `style={{ ... }}` objects in JSX markup. All visual presentation (layouts, colors, borders, typography, hover/active states) belongs in the dedicated CSS file. Inline styles are strictly reserved for dynamic, continuous runtime calculations (such as progress bar percentages `style={{ width: `${progress}%` }}` or draggable drawer width).
   * **Global CSS Isolation:** `global.css` is strictly reserved for `:root` CSS variables, design tokens, font family declarations, global element resets, and keyframe animations. Never place component-specific class definitions inside `global.css`.
   * **Automatic Route-Based CSS Chunking:** Direct component-level imports enable Vite to automatically code-split CSS into isolated chunk files loaded on demand per route (e.g. `ProfilePage.css`, `DocumentsPage.css`, `ChatDrawer.css`), keeping the initial bundle ultra-light.
5. **Mobile-First Responsive Design Standard (Mandatory):**
   * **Mobile-First Base Styling:** All CSS rules must define the mobile viewport (320px–480px) as the default unadorned baseline. Components are structured with single-column layouts, touch-friendly tap targets (minimum 44×44px on coarse pointers), and dynamic viewport units (`100dvh` to avoid mobile address bar jumps).
   * **Progressive Enhancement via `min-width`:** Tablet and desktop layouts must exclusively be introduced through progressive `min-width` media queries (e.g., `@media (min-width: 641px)`, `@media (min-width: 761px)`, `@media (min-width: 901px)`).
   * **Zero `max-width` Desktop-Down Queries:** Desktop-down overrides (`@media (max-width: ...)`) are strictly forbidden. Designing desktop-first and attempting to patch mobile downstream causes layout regressions, redundant CSS overrides, and poor performance on mobile devices.
   * **Fluid & Adaptive UI:** Ensure all flex containers wrap gracefully (`flex-wrap: wrap`), headings and long strings do not overflow (`overflow-wrap: break-word`), and controls remain functional down to 320px viewport width.

---

## 5. TypeScript & Clean Code Rules

1. **Strict Mode:**
   * `"strict": true` enabled across all Nx projects.
   * **No `any` types allowed.** Use `unknown`, generics, or explicit types.
2. **Defensive Coding & Early Returns:**
   * Avoid deep nesting:
   ```typescript
   // ❌ Bad: Nested logic
   if (user) {
     if (user.isVerified) {
       return process();
     }
   }

   // ✅ Good: Early returns
   if (!user) throw new UnauthorizedException('User not found');
   if (!user.isVerified) throw new ForbiddenException('Email not verified');
   return process();
   ```
3. **Async / Await:**
   * Always use `async/await` with `try/catch`. Never mix `.then().catch()` chains.

---

## 6. Git & Commit Guidelines

### 6.1 Phase-Based Branching
* `main`: Stable production releases only.
* `develop`: Active integration branch.
* Feature branches:
  * `feat/phase-1-auth-redis`
  * `feat/phase-2-presigned-upload`
  * `feat/phase-3-langgraph-rag`
  * `fix/upload-progress-state`

### 6.2 Conventional Commits
Use semantic commit prefixes:
* `feat:` A new feature (`feat(auth): add redis otp with 5 min expiry`)
* `fix:` A bug fix (`fix(upload): handle 5MB file boundary error`)
* `docs:` Documentation updates (`docs: update implementation plan`)
* `refactor:` Code restructuring without behavior changes
* `test:` Adding or fixing unit/integration tests
* `chore:` Updating dependencies or workspace config

---

## 7. Security & Privacy Checklist

- [ ] **Data Isolation:** Every database and `pgvector` query must include `WHERE documents.user_id = $userId`.
- [ ] **Presigned URL Expiry:** Storage upload tokens expire within **60 seconds**.
- [ ] **Rate Limiting:** Protect all auth and upload endpoints using Redis rate limits.
- [ ] **OTP Security:** Redis OTP keys expire automatically in **5 minutes** (`EX 300`).
- [ ] **CORS:** Restrict `origin` to `process.env.FRONTEND_URL` in production (no `*`).
