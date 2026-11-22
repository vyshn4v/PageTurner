# Graph Report - Private Document Assistant (RAG)  (2026-11-22)

## Corpus Check
- Corpus is ~29,496 words - fits in a single context window. You may not need a graph.

## Summary
- 779 nodes · 1324 edges · 62 communities (35 shown, 27 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 60 edges (avg confidence: 0.85)
- Token cost: 1,250 input · 420 output

## Community Hubs (Navigation)
- App Domain
- AuthController Domain
- DatabaseService Domain
- project-graphon Domain
- changePassword Domain
- dependencies Domain
- AuthenticatedRequest Domain
- tsconfig.baseon Domain
- common_1 Domain
- projecton Domain
- devDependencies Domain
- AppModule Domain
- bcrypt Domain
- AuthModule Domain
- auth.service.spec Domain
- projecton Domain
- bcrypt Domain
- common_1 Domain
- docker-compose.yml Domain
- packageon Domain
- nxon Domain
- askQuestion Domain
- catch Domain
- common_1 Domain
- tsconfig.appon Domain
- tsconfig.appon Domain
- scripts Domain
- common_1 Domain
- tsconfigon Domain
- Private Document Assistan Domain
- tsconfigon Domain
- common_1 Domain
- vite.config Domain
- packageon Domain
- packageon Domain
- tsconfigon Domain
- tsconfigon Domain
- RedisModule Domain
- tsconfigon Domain
- Interactive UI Reference  Domain
- Nx Monorepo Architecture Domain
- @langchain/google-genai@^ Domain
- lucide-react@^0.475.0 Domain
- @nestjs/platform-express@ Domain
- nodemailer@^6.9.16 Domain
- pg@^8.23.1 Domain
- zustand@^5.0.3 Domain
- @nx/js@20.4.4 Domain
- @nx/nest@20.4.4 Domain
- @nx/react@20.4.4 Domain
- @types/express@^5.0.0 Domain
- @types/jest@^29.5.14 Domain
- @types/passport-google-oa Domain
- @types/react-dom@^18.3.5 Domain

## God Nodes (most connected - your core abstractions)
1. `@nestjs/common` - 46 edges
2. `DatabaseService` - 30 edges
3. `compilerOptions` - 23 edges
4. `@nestjs/config` - 21 edges
5. `react` - 21 edges
6. `DocumentItem` - 19 edges
7. `AuthService` - 18 edges
8. `RedisService` - 18 edges
9. `UserProfile` - 15 edges
10. `AuthController` - 14 edges

## Surprising Connections (you probably didn't know these)
- `StoredUser` --inherits--> `UserProfile`  [EXTRACTED]
  apps/backend/src/modules/database/database.service.ts → libs/shared-types/src/auth.types.ts
- `AuthenticatedRequest` --references--> `UserProfile`  [EXTRACTED]
  apps/backend/src/modules/documents/documents.controller.ts → libs/shared-types/src/auth.types.ts
- `AuthenticatedRequest` --references--> `UserProfile`  [EXTRACTED]
  apps/backend/src/modules/rag/rag.controller.ts → libs/shared-types/src/auth.types.ts
- `AuthenticatedRequest` --references--> `UserProfile`  [EXTRACTED]
  apps/backend/src/modules/auth/auth.controller.ts → libs/shared-types/src/auth.types.ts
- `ChatDrawerProps` --references--> `DocumentItem`  [EXTRACTED]
  apps/frontend/src/features/chat/ChatDrawer.tsx → libs/shared-types/src/document.types.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Full-Stack Implementation Phases** — docs_implementation_plan_phase_1, docs_implementation_plan_phase_2, docs_implementation_plan_phase_3, docs_implementation_plan_phase_4 [EXTRACTED 1.00]

## Communities (62 total, 27 thin omitted)

### Community 0 - "App Domain"
Cohesion: 0.07
Nodes (44): App(), ChatDrawer, ChooseNewPasswordPage, DocumentsPage, LoginPage, ProfilePage, RegisterPage, ResetPasswordPage (+36 more)

### Community 1 - "AuthController Domain"
Cohesion: 0.07
Nodes (16): AuthController, AuthenticatedRequest, AuthService, MailService, RedisService, AuthState, AuthSessionResponse, ChangePasswordDto (+8 more)

### Community 2 - "DatabaseService Domain"
Cohesion: 0.08
Nodes (13): DatabaseService, DocumentsController, DocumentsService, ChatDrawerProps, DocumentsPageProps, LocalDocItem, AllowedMimeType, DocumentItem (+5 more)

### Community 3 - "project-graphon Domain"
Cohesion: 0.04
Nodes (48): data, name, type, cache, configurations, dependsOn, executor, inputs (+40 more)

### Community 4 - "changePassword Domain"
Cohesion: 0.07
Nodes (5): common_1, JwtAuthGuard, AuthenticatedRequest, common_1, common_1

### Community 5 - "dependencies Domain"
Cohesion: 0.07
Nodes (28): dependencies, bcrypt@^5.1.1, class-transformer@^0.5.1, class-validator@^0.14.1, ioredis@^5.4.2, @langchain/core@^0.3.37, @langchain/langgraph@^0.2.45, @nestjs/common@^10.4.15 (+20 more)

### Community 6 - "AuthenticatedRequest Domain"
Cohesion: 0.11
Nodes (8): AuthenticatedRequest, RagController, common_1, RagService, RagState, AskQuestionDto, AskQuestionResponse, ChatMessage

### Community 7 - "tsconfig.baseon Domain"
Cohesion: 0.07
Nodes (26): compilerOptions, alwaysStrict, baseUrl, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames, lib (+18 more)

### Community 8 - "common_1 Domain"
Cohesion: 0.11
Nodes (14): common_1, config_1, core_1, throttler_1, common_1, config_1, core_1, EnvironmentVariables (+6 more)

### Community 9 - "projecton Domain"
Cohesion: 0.08
Nodes (23): executor, options, outputs, name, assets, buildTarget, jestConfig, main (+15 more)

### Community 10 - "devDependencies Domain"
Cohesion: 0.08
Nodes (24): devDependencies, jest@^29.7.0, @nestjs/testing@^10.4.22, @nx/vite@20.4.4, @nx/workspace@20.4.4, ts-jest@^29.2.5, ts-node@^10.9.2, @types/nodemailer@^6.4.17 (+16 more)

### Community 11 - "AppModule Domain"
Cohesion: 0.12
Nodes (9): AppModule, AllExceptionsFilter, common_1, operators_1, TransformInterceptor, bootstrap(), ApiResponse, rxjs@^7.8.1 (+1 more)

### Community 12 - "bcrypt Domain"
Cohesion: 0.12
Nodes (13): bcrypt, common_1, config_1, deleteDocument(), findUserById(), getDocumentByIdAndUser(), getUserActiveProcessingDocument(), mapDoc() (+5 more)

### Community 13 - "AuthModule Domain"
Cohesion: 0.13
Nodes (11): AuthModule, common_1, config_1, jwt_1, passport_1, common_1, passport_1, JwtPayload (+3 more)

### Community 14 - "auth.service.spec Domain"
Cohesion: 0.21
Nodes (8): common_1, StoredUser, common_1, ALLOWED_MIME_TYPES, common_1, @nestjs/common, @nestjs/config, @nestjs/testing

### Community 15 - "projecton Domain"
Cohesion: 0.11
Nodes (17): executor, options, outputs, name, buildTarget, outputPath, projectType, $schema (+9 more)

### Community 16 - "bcrypt Domain"
Cohesion: 0.17
Nodes (10): bcrypt, common_1, config_1, demoLogin(), generateToken(), jwt_1, login(), sanitizeUser() (+2 more)

### Community 17 - "common_1 Domain"
Cohesion: 0.16
Nodes (9): common_1, config_1, del(), deleteResetOtp(), deleteVerifyOtp(), get(), getResetOtp(), getVerifyOtp() (+1 more)

### Community 18 - "docker-compose.yml Domain"
Cohesion: 0.12
Nodes (15): interval, retries, test, timeout, command, container_name, healthcheck, image (+7 more)

### Community 19 - "packageon Domain"
Cohesion: 0.12
Nodes (15): bullmq@^5.34.10, nx@20.4.4, supertest@^7.0.0, @types/bcrypt@^5.0.2, @types/node@^22.10.7, @types/supertest@^6.0.2, name, private (+7 more)

### Community 20 - "nxon Domain"
Cohesion: 0.15
Nodes (12): cache, dependsOn, inputs, namedInputs, default, production, $schema, targetDefaults (+4 more)

### Community 21 - "askQuestion Domain"
Cohesion: 0.23
Nodes (10): askQuestion(), common_1, config_1, evaluateAnswer(), generateAnswer(), generative_ai_1, refineQuery(), retrieveRelevantChunks() (+2 more)

### Community 22 - "catch Domain"
Cohesion: 0.16
Nodes (4): common_1, common_1, MailModule, EmailJobData

### Community 24 - "tsconfig.appon Domain"
Cohesion: 0.20
Nodes (9): compilerOptions, emitDecoratorMetadata, experimentalDecorators, module, moduleResolution, exclude, extends, include (+1 more)

### Community 25 - "tsconfig.appon Domain"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, module, moduleResolution, exclude, extends, include (+1 more)

### Community 26 - "scripts Domain"
Cohesion: 0.20
Nodes (10): scripts, build, dev, dev:backend, dev:frontend, lint, redis:down, redis:logs (+2 more)

### Community 27 - "common_1 Domain"
Cohesion: 0.22
Nodes (6): common_1, config_1, passport_1, passport_jwt_1, passport-jwt@^4.0.1, passport-jwt

### Community 28 - "tsconfigon Domain"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, module, moduleResolution, extends, include, ../../tsconfig.base.json

### Community 29 - "Private Document Assistan Domain"
Cohesion: 0.29
Nodes (6): Private Document Assistant (RAG), Evaluator-Optimizer RAG Loop, Phase 1: Authentication & Redis Security, Phase 2: Document Ingestion & Concurrency, Phase 3: Serverless Ingestion & LangGraph RAG, Phase 4: UI Primitives & Route Code-Splitting

### Community 30 - "tsconfigon Domain"
Cohesion: 0.29
Nodes (6): compilerOptions, module, moduleResolution, extends, include, ../../tsconfig.base.json

### Community 32 - "vite.config Domain"
Cohesion: 0.33
Nodes (4): vite@^5.4.11, @vitejs/plugin-react@^4.3.4, vite, @vitejs/plugin-react

### Community 33 - "packageon Domain"
Cohesion: 0.40
Nodes (4): main, name, types, version

### Community 34 - "packageon Domain"
Cohesion: 0.40
Nodes (4): main, name, types, version

### Community 35 - "tsconfigon Domain"
Cohesion: 0.40
Nodes (4): extends, files, ./tsconfig.base.json, references

### Community 36 - "tsconfigon Domain"
Cohesion: 0.50
Nodes (3): extends, include, ./tsconfig.app.json

## Knowledge Gaps
- **13 isolated node(s):** `../../tsconfig.base.json`, `./tsconfig.app.json`, `../../tsconfig.base.json`, `./tsconfig.app.json`, `../../tsconfig.base.json` (+8 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 359 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@nestjs/common` connect `auth.service.spec Domain` to `AuthController Domain`, `changePassword Domain`, `dependencies Domain`, `AuthenticatedRequest Domain`, `common_1 Domain`, `AppModule Domain`, `bcrypt Domain`, `AuthModule Domain`, `bcrypt Domain`, `common_1 Domain`, `packageon Domain`, `askQuestion Domain`, `catch Domain`, `common_1 Domain`, `common_1 Domain`, `common_1 Domain`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `./tsconfig.app.json`, `../../tsconfig.base.json` to the rest of the system?**
  _13 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App Domain` be split into smaller, more focused modules?**
  _Cohesion score 0.06812291743798593 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App Domain` to `packageon Domain`, `dependencies Domain`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `AuthController Domain` be split into smaller, more focused modules?**
  _Cohesion score 0.07122736418511066 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/config` connect `auth.service.spec Domain` to `AuthController Domain`, `dependencies Domain`, `AuthenticatedRequest Domain`, `common_1 Domain`, `AppModule Domain`, `bcrypt Domain`, `AuthModule Domain`, `bcrypt Domain`, `common_1 Domain`, `packageon Domain`, `askQuestion Domain`, `common_1 Domain`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `DatabaseService Domain` be split into smaller, more focused modules?**
  _Cohesion score 0.07541478129713423 - nodes in this community are weakly interconnected._