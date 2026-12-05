# Live Execution Tracker (TASKS.md)

## Master Execution Roadmap

### Milestone 1: Governance, Documentation & Monorepo Foundation
- [x] **M1.1: Governance Rules & Skills Realignment**
  - [x] Realign `.agents/rules/00-living-plan-protocol.md`, `01-financial-ledger-safety.md`, and `02-frontend-mobile-standards.md`.
  - [x] Realign `.agents/skills/evolve-plan`, `db-migration-and-sync`, and `verify-and-record`.
  - [x] Realign `AGENTS.md`, `TASKS.md`, and `CHANGELOG.md`.
- [x] **M1.2: Architecture Documentation Realignment**
  - [x] Update `docs/04-DATABASE-SCHEMA.md` with complete deferred constraint trigger and RPC specs.
  - [x] Update `docs/05`, `docs/06`, `docs/07`, `docs/08` to Supabase, Vitest + `fast-check`, and Turborepo.
  - [x] Add ADR-009 and ADR-010 to `docs/10-ADR.md`.
- [x] **M1.3: Turborepo Monorepo Scaffolding**
  - [x] Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`.
  - [x] Scaffold `packages/db-types`, `packages/sync-engine`, and `packages/ui`.
  - [x] Scaffold `apps/web` (Next.js 14+) and `apps/mobile` (Expo React Native).
  - [x] Scaffold `supabase/migrations/` and `supabase/functions/`.

### Milestone 2: Supabase Schema, Triggers, RLS & Client SQLite Parity
- [x] **M2.1: Supabase PostgreSQL DDL & Migrations**
  - [x] Tables: `accounts`, `transactions`, `journal_entries`, `iou_records`, `sinking_funds`, `audit_logs` with `BIGINT` minor units.
  - [x] RLS policies on all tables enforcing `auth.uid() = user_id` with explicit `WITH CHECK`.
  - [x] Deferred constraint trigger `trg_verify_transaction_balance` aborting unbalanced entries (`NUMERIC(38,0)`).
  - [x] Balance maintenance trigger `trg_update_account_balance` with `version = version + 1`.
  - [x] User bootstrap trigger `trg_on_auth_user_created` with Opening Balance Equity.
  - [x] Atomic `post_transaction` stored procedure.
- [x] **M2.2: Client SQLite Schema & DB Types**
  - [x] SQLite DDL in `packages/sync-engine` with `sync_queue` table and compatibility trigger.
  - [x] TypeScript interfaces in `packages/db-types` with strict BigInt minor units and Supabase `Database` generic.

### Milestone 3: Shared Packages, Auth, Sync Engine & Edge Functions
- [x] **M3.1: Supabase Auth & Google OAuth Integration**
- [x] **M3.2: Offline-First Delta Sync Engine (`packages/sync-engine`)**
  - [x] Mutation outbox queue and push/pull delta protocol.
  - [x] Last-Write-Wins (LWW) deterministic conflict resolution.
- [x] **M3.3: Supabase Edge Functions**

### Milestone 4: Shared UI Library & Web Application Cockpit
- [x] **M4.1: Botanical Minimalist Component Library (`packages/ui`)**
  - [x] Tokens (`#040A0A`, `#DEEEDA`, `#C7E0BA`, `#7AAA4A`, `#90A999`, `#38424C`, `#E06A55`), 24px container radius, 12px control radius, <180ms transitions.
  - [x] Card, Button, AmountInput (with BigInt string buffering), BalanceBadge ($\Delta = \text{debits} - \text{credits}$), Dialog, and List primitives.
  - [x] Lossless BigInt currency utilities (`formatMinorToDecimal`, `parseDecimalToMinor`, `formatCurrency`).
- [x] **M4.2: Web Application Cockpit (`apps/web`)**
  - [x] Tailwind CSS configured with Venzer design tokens, 24px container radius, 12px control radius, 150ms transitions.
  - [x] Safe BigInt serialization layer for RSC boundaries (`apps/web/src/lib/money/serialization.ts`).
  - [x] Pre-validation and Supabase server actions (`apps/web/src/lib/supabase/actions.ts`).
  - [x] Responsive navigation shell (Desktop Sidebar + Mobile Bottom Tab Bar) with max 3 visual groups per view.
  - [x] View 1: Net Worth & Liquidity Cockpit (`/`).
  - [x] View 2: Cash Flow & Trajectory view (`/cash-flow`).
  - [x] View 3: Multi-Split Transaction Entry with sub-50ms live BalanceBadge (`/transactions`).
  - [x] View 4: IOU & Bilateral Debt Tracker with One-Click Contra Clearing Settlement (`/ious`).
  - [x] View 5: Authentication Login View with Google OAuth (`/login`).

### Milestone 5: Mobile Application (Expo / React Native)
- [x] **M5.1: Mobile Application Setup (`apps/mobile`)**
  - [x] Fixed discriminated union in `apps/mobile/src/lib/auth/biometrics.ts:21` and ambient types in `env.d.ts`.
  - [x] Configured `babel.config.js` and `tsconfig.json` with `allowImportingTsExtensions: true`.
  - [x] Implemented isomorphic UUID generator `generateUUID()` in `packages/sync-engine/src/utils/uuid.ts` removing `node:crypto`.
  - [x] Implemented Venzer design tokens in `apps/mobile/src/lib/theme/tokens.ts` and pure BigInt formatters in `format.ts`.
  - [x] Scaffolded UI primitives: `Card`, `Button`, `AmountInput`, `BalanceBadge` (live sub-50ms balance check), `StatPill`.
  - [x] Implemented 4 core screens conforming to $\le 3$ visual component groups: `NetWorthScreen`, `CashFlowScreen`, `TransactionEntryScreen` (with dynamic splits & auto-balance wizard), `IOUTrackerScreen` (with contra clearing `SettlementModal`), and `BiometricLockScreen`.
  - [x] Configured Bottom Tab Navigator with 150ms GPU-accelerated transitions and Root Stack Navigator.
- [x] **M5.2: Immediate Offline SQLite Writes (<50ms)**
  - [x] Implemented `ExpoSQLiteAdapter` in `apps/mobile/src/lib/storage/expo-sqlite-adapter.ts` with BigInt parameter normalization.
  - [x] Implemented `DatabaseProvider` and reactive hooks: `useAccounts.ts`, `useTransactions.ts`, `useIOUs.ts`.
  - [x] Offline transaction write latency verified at ~0.29ms mean, 1.81ms P99, well within sub-50ms SLA.
  - [x] Double-entry balancing and atomic rollback on out-of-balance entries verified.
- [x] **M5.3: Background Sync Integration**
  - [x] Implemented `useBackgroundSync.ts` with AppState foregrounding trigger and 60-second periodic delta sync.
  - [x] Verified automatic queuing of offline transactions and IOU settlements into `sync_queue` with status `'PENDING'`.
- [x] **M5.4: Mobile Biometric Security Integration**
  - [x] Integrated `expo-local-authentication` in `apps/mobile/src/lib/auth/biometrics.ts` and `BiometricLockScreen.tsx`.
  - [x] Supported hardware prompt with graceful fallback on headless/emulator environments.
- [x] **M5.5: Automated Mobile Verification & Stress Testing**
  - [x] Created `tests/mobile/mobile.test.ts` (10/10 tests pass in 32ms).
  - [x] Executed adversarial stress suites (31/31 tests pass).
  - [x] Monorepo build and master E2E runner pass 100%.

### Milestone 6: Final Verification & Test Suite Passing
- [x] **M6.1: E2E Test Suite Execution (Tiers 1–4)**
  - [x] 11 test suites comprising 63 test cases passing 100% via `node --experimental-strip-types tests/e2e/runner.ts`.
- [x] **M6.2: Adversarial Coverage Hardening (Tier 5)**
  - [x] Tier 5 Backend Adversarial Suite (`tests/e2e/tier5-backend-adversarial.ts`): 44/44 tests passing covering Edge Functions, triggers, RPCs, sync engine retries & LWW.
  - [x] Tier 5 Frontend Adversarial Suite (`tests/e2e/tier5-frontend-adversarial.ts`): 25/25 tests passing covering UI formatters, BigInt serialization, pre-commit validation, mobile storage normalization, and AST layout invariants.
  - [x] Total repository test verification: 196/196 tests passing across all suites with 100% success rate.

### Milestone 7: Git Push, CI/CD & Production Deployment
- [x] **M7.1: Git Repository Initialization & Secret Audit**
  - [x] Verify `.gitignore` strictly excludes credentials, SQLite databases, build artifacts, and secrets.
  - [x] Audit entire codebase for zero plaintext secrets, real JWT tokens, and hardcoded private keys.
  - [x] Ensure synchronized `.env.example` templates across root, `apps/web`, and `apps/mobile`.
  - [x] Stage and commit all codebase assets to `main` branch with conventional commit.
- [x] **M7.2: Remote Repository Linkage & Initial Push**
  - [x] Configure GitHub remote origin (`git remote add origin https://github.com/Abhishek-pk-656/FinVault.git`).
  - [x] Push local `main` branch to remote origin (`git push -u origin main`).
- [x] **M7.3: CI/CD Pipeline & Automated Quality Gate**
  - [x] Configure GitHub Actions workflow (`.github/workflows/ci.yml`) on push/PR to `main`.
  - [x] Enforce frozen lockfile, Turborepo typecheck, and full 196-test master & adversarial verification suites as strict deployment gate.
- [x] **M7.4: Supabase Cloud CLI & Edge Function Readiness**
  - [x] Audit `supabase/config.toml` and Deno Edge Functions (`validate-transaction`, `sync-reconcile`) for clean imports and CORS headers.
  - [x] Add root convenience scripts for Supabase linking, pushing, and deploying functions.
- [x] **M7.5: Vercel Web Cockpit Configuration**
  - [x] Configure `apps/web/vercel.json` with Next.js framework preset and security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`).
  - [x] Validate `apps/web/.env.example` environment variables for `@supabase/ssr` cloud connectivity.
- [x] **M7.6: Expo EAS Standalone Android APK Configuration**
  - [x] Configure `apps/mobile/eas.json` with `development`, `preview` (`buildType: "apk"`), and `production` profiles.
  - [x] Update `apps/mobile/app.json` with `com.finvault.app`, biometric permissions, and plugins (`expo-local-authentication`).
  - [x] Configure IPv4 network stack and Gradle properties (`apps/mobile/plugins/with-ipv4-gradle.js`, `eas.json` `GRADLE_OPTS`) resolving Linux runner IPv6 `downloadSQLite` network unreachable error.
  - [x] Build standalone preview Android APK via Expo Application Services (EAS Build) (`513a600a-31b0-4bd1-b61b-3de1985c097d` -> [9-EkUzMywTE-lQPjU7u_G7UZ6adWSt3kxQWXInta69I.apk](https://expo.dev/artifacts/eas/9-EkUzMywTE-lQPjU7u_G7UZ6adWSt3kxQWXInta69I.apk)).
  - [x] Verify live standalone APK on Android Emulator (`emulator-5554`): verified active process PID, Botanical navigation shell, and offline SQLite initialization.
- [x] **M7.7: 4-Layer Automated E2E Regression & Governance Pipeline**
  - [x] Fix `apps/mobile/tsconfig.json` `TS5096` by setting `"noEmit": true` alongside `allowImportingTsExtensions`.
  - [x] Add Web Playwright regression harness (`apps/web/playwright.config.ts`, `e2e/auth.setup.ts`, `e2e/fixtures.ts`, `e2e/smoke.spec.ts`) and `web-e2e` CI job in `.github/workflows/ci.yml`.
  - [x] Add strictly dev-only mobile biometric bypass (`apps/mobile/src/lib/auth/biometric-bypass.ts`) with adversarial test suite (`tests/mobile/biometric-bypass.test.ts`).
  - [x] Instrument `apps/mobile` navigation/screens with semantic `testID`s, add Maestro flows (`apps/mobile/.maestro/`), `scripts/ensure-emulator.mjs`, and `scripts/check-logcat.mjs`.
  - [x] Upgrade `scaffold-feature`, 4-layer `verify-and-record`, `AGENTS.md`, `docs/06-TESTING-AND-QA.md`, and `docs/11-ENV-AND-MCP.md`.
  - [x] Add autonomous EAS APK build-download-install script (`apps/mobile/scripts/sync-emulator-apk.mjs`, `qa:sync-apk`) and Botanical web `icon.svg`/`favicon.ico` eliminating `/login` 404 console errors.
- [x] **M7.8: Mobile Supabase Google OAuth PKCE, Persistent Auth & Sync Status (`apps/mobile`)**
  - [x] Install Expo SDK 51 auth packages (`expo-web-browser`, `expo-auth-session`, `expo-linking`, `expo-crypto`) with `scheme: "finvault"` and persistent `ExpoSecureStoreAdapter` sessions.
  - [x] Implement Google OAuth PKCE (`finvault://auth/callback`, `WebBrowser.openAuthSessionAsync`, `exchangeCodeForSession`), Botanical `LoginScreen` (`mobile-google-login-btn`), and session/biometric gate (`AuthProvider`, `resolveAuthGateScreen`, `BiometricLockScreen`).
  - [x] Add visible sync status pill (`Synced` vs `Pending offline (N)`), Account & Sync modal (`Sync Now`, `Sign Out`, user email) in `TabNavigator.tsx`, and attach Supabase session JWT in `packages/sync-engine` (`executeDeltaSync`) + `SyncProvider`.
  - [x] Verify with `tests/mobile/auth-gate.test.ts` (18 mobile tests passing), updated Maestro flows (`3/3` passing against EAS preview APK on `emulator-5554`), `mobile-mcp` live inspection, `qa:logcat-check`, Playwright (`4/4`), and Browser Subagent.

### Milestone 8: Visual Design & Feature Finalization (Google Stitch `FinVault v1`)
- [x] **M8.1: Batch 1 Core Screens**
  - [x] Explored and finalized core daily-driver screens in Google Stitch (`Home (Refined)`, `Fund Distribution Sheet`, `Quick Add` 5-mode flows + `Jar Shortfall` & `Advanced`, `Wallet (Refined)`, `Wallet (Jars)`, `Activity`, and `Activity (Stats Refined)`).
- [x] **M8.2: Batch 2 Secondary, Dark Mode & Desktop Screens**
  - [x] Explored and finalized secondary and responsive screens in Google Stitch (`Contacts`, `Rahul Kumar (Refined)`, `Goa Trip`, `Wallet (EMIs)`, `Card Vault`, `Axis Magnus Card` locked/unlocked, `Settings`, `Login`, `Biometric Lock`, `Home (Dark Mode)`, `Home (Desktop)`, and `Activity (Stats Desktop)`).
- [x] **M8.3: Feature Finalization & Stitch Visual Source of Truth**
  - [x] Locked 26 mobile (`390px`) and desktop (`1280×1024`) screens plus `FinVault Organic Paper — Design System` (`assets/canvas_node_node_7277824957531099751`) in Stitch project `FinVault v1` (`14441936114969531108`), superseding intermediate `.figcraft` export.
- [x] **M8.4: Final Design-System & Living Plan Sync**
  - [x] Synced `docs/03-DESIGN-SYSTEM.md`, `docs/01-PRD-AND-ROADMAP.md`, `docs/04-DATABASE-SCHEMA.md`, `docs/10-ADR.md` (`ADR-016`), `.agents/` rules/skills (`02-frontend-mobile-standards.md`, `scaffold-feature`, `verify-and-record`), `TASKS.md`, and `CHANGELOG.md` with Organic Paper Light / Warm Organic Dark tokens and finalized V1 UX/schema refinements.

### Milestone 9: V1 Schema & Cross-Platform Implementation
- [x] **M9.1: Dual-Schema Migration**
  - [x] Created Supabase PostgreSQL migration (`supabase/migrations/20261201000000_v1_daily_driver_schema.sql`) non-destructively extending `accounts`, `transactions`, and `sinking_funds`, and adding 11 V1 tables (`categories`, `sinking_fund_allocations`, `card_bill_reserves`, `contacts`, `trips`, `trip_participants`, `trip_splits`, `recurring_bills`, `emis`, `vault_secrets`, `user_settings`) with `BIGINT` minor units, integer `interest_rate_bps`, InitPlan RLS (`(SELECT auth.uid()) = user_id`), delta sync indexes, and extended `handle_new_user_provisioning()`.
  - [x] Mirrored all 11 new tables and altered columns in `packages/sync-engine` SQLite DDL (`schema.ts`, `client-schema.sql`, `schema.sql`), idempotent `migrateClientSQLiteSchema`, `sync_queue` push/pull handlers, and `supabase/functions/sync-reconcile/index.ts` (preserving LWW & `deleted_at` tombstoning).
  - [x] Exported strict TypeScript contracts and lossless RSC `BigInt` serialization helpers in `packages/db-types/src/index.ts`, plus deterministic `BigInt` calculators (`calculateAccountLiquidity`, `calculateJarPriorityStates`, `calculateSafeToSpend`, `planJarAutoTopUp`, `distributeSplitMinorUnits`, `simplifyGroupDebts`) in `packages/sync-engine`, verified across all 5 tiers.
- [x] **M9.2: Shared UI & Theme Primitives (`packages/ui`)**
  - [x] Implemented **Organic Paper (Light)** + **Warm Organic (Dark)** theme engine (`packages/ui/src/theme/`, `tokens.ts`, `ThemeProvider`, `PrivacyModeProvider`) and **Lively Organic Data Palette** (`#2E7D4F`, `#D4623B`, `#DE9B28`, `#2B838C`, `#96526D`), `Plus Jakarta Sans` + `Spline Sans Mono` (`tabular-nums`), zero Unicode emojis, Tactile Fluidity motion layer (`90ms–180ms` transitions, `prefers-reduced-motion`, `TactileSurface`, `SlidingSegmentedControl`, `TactileSwitch`, `AliveAmountDisplay`, `TactileKeypad`, `SmoothCollapsible`, upgraded `Button`), lossless `BigInt` `formatCurrencyMinor` (`packages/ui/src/utils/currency.ts`), and MIT Indian bank SVG logos (`BankLogo`).
  - [x] Built and verified signature V1 primitives and pure `BigInt` geometry helpers (`packages/ui/src/primitives/geometry.ts`): `FloatingFrostedDock` (with Soft Sage active pill + `58px` sculpted `+` FAB), `WebSidebar` (`240px`), `CurrentMonthPulseChart` (`6-Month Cash Flow` spotlight), `CardVaultPocket` + `PhysicalCard` (`1.586:1` ISO cards), `ProportionalLiquidityRibbon`, `LiquidFillJar` (with diagonal-hatched paused slice), `SegmentedEmiTrack`, `BilateralIouAxis`, `LivelyDoughnutChart`, `SpendingFlexibilityBar`, and `AccountLabelPill`, plus Vitest unit tests (`packages/ui/tests/ui-v1.test.ts`) and updated `T5-UI-05` (`ADR-016` / `<=180ms` checks).
- [x] **M9.3: Core Daily Loop (`apps/web` & `apps/mobile`)**
  - [x] **M9.3A (`apps/web`):** Implemented Organic Paper Light/Dark `NavigationShell` (`WebSidebar` `240px` + `FloatingFrostedDock` with `58px` sculpted `+` FAB), rebuilt `/login` with Google OAuth PKCE & trust footer, `/` Home cockpit (Hero Safe-to-Spend + `180ms` Liquidity Breakdown Sheet, Current-Month Spotlight `CurrentMonthPulseChart`, Upcoming 14 Days Bills/EMIs, Wallets snapshot), universal 5-mode Full-Screen Quick Add (`Expense | Income | Transfer | People | EMI` + Atomic Jar Auto Top-Up pop-up + Credit Card `card_bill_reserves`), and `/wallet` (`Accounts | Jars | EMIs` with `Fix Balance`, priority-ordered `LiquidFillJar` cards, `SegmentedEmiTrack`, and client-side Web Crypto AES-256-GCM Card Vault), verified via Playwright (`8/8`) and live Browser Subagent Light/Dark QA.
  - [x] **M9.3B (`apps/mobile`):** Implemented Organic Paper Light/Dark theme engine (`MobileThemeProvider`, `160ms` cross-fade), privacy masking (`MobilePrivacyProvider`, `140ms` fade), Tactile Fluidity motion components (`TactilePressable`, `SlidingSegmentBar`, `TactileSwitch`, `SmoothCollapsible`), `Plus Jakarta Sans` typography, Google OAuth + Offline guest persistence (`LoginScreen`, `BiometricLockScreen`, `AuthProvider`), Home cockpit (`HomeScreen` + `LiquidityBreakdownModal`), 5-mode `QuickAddModal` with tactile keypad & Atomic Jar Auto Top-Up, `WalletScreen` (`Accounts | Jars | EMIs` + `Fix Balance`), and hardware-biometric Hermes-compatible AES-256-GCM `CardVaultModal` backed by `FinVaultMobileRepository` (`<30ms` offline SQLite writes across 17 tables).
- [x] **M9.4: Activity, Stats, Contacts, Settings & Exports (`apps/web` & `apps/mobile`)**
  - [x] **M9.4 (`apps/web`):** Completed 100% of Organic Paper Web V1 routes — upgraded `/wallet` (Desktop 7/5 Quick Account Inspector & Jar `Withdraw to Free` / `Spend from Jar`) & Quick Add (`Prepay / Close Full EMI` toggle), built [`/activity`](file:///d:/programming/New_project/apps/web/src/app/activity/page.tsx) (`Feed` 8/4 stream + sticky Transaction Detail edit/duplicate/refund/reversal & `Stats` 2-row 12-col editorial grid with `Where It Went` slice->Feed filter, `Top Merchants`, Soft Sage `Spending Flexibility`, and `6-Month Cash Flow` `Bars | Net`), built [`/contacts`](file:///d:/programming/New_project/apps/web/src/app/contacts/page.tsx) (`BilateralIouAxis`, `PersonChatLedger` + `Write Off` + WhatsApp summary, `BusinessDetailPanel`, and `TripBucketSpace` with `simplifyGroupDebts` & `Mark Settled`), built [`/settings`](file:///d:/programming/New_project/apps/web/src/app/settings/page.tsx) (Preferences, Categories Fixed/Flexible caps, Bills, Vault Passphrase rotation, CSV / 4-sheet `.xlsx` / multi-page PDF / AES-256-GCM `.finvault` Export & Restore), retired legacy routes cleanly via Next.js redirects (`/cash-flow`, `/transactions`, `/ious`), and verified via Monorepo Typecheck/Test, Adversarial Tiers, `next build`, `auditor-m4`, Playwright E2E, and Live Browser Subagent Light/Dark/Desktop/Mobile QA.
  - [x] **M9.4 (`apps/mobile`):** Implemented [`ActivityScreen`](file:///d:/programming/New_project/apps/mobile/src/screens/ActivityScreen.tsx) (`Feed` search/filters/subtotal/day-grouped `SectionList` + Transaction Edit/Duplicate/Refund/Reverse sheet, and `Stats` interactive `LivelyDoughnutChart`, `SpendingFlexibilityBar`, `Top Merchants`, `6-Month Cash Flow`), [`ContactsScreen`](file:///d:/programming/New_project/apps/mobile/src/screens/ContactsScreen.tsx) (`BilateralIouAxis`, Person Chat Ledger + `Share.share` + `Write Off` + `Settle Up`, Business Detail, and Trip Space `simplifyGroupDebts`), and [`SettingsScreen`](file:///d:/programming/New_project/apps/mobile/src/screens/SettingsScreen.tsx) + CSV / PDF / AES-256-GCM `.finvault` native export/share (`mobile-exporters.ts`).
- [x] **M9.5: Final QA & Mobile Release**
  - [x] Updated `T5-MOB-08` AST rules in [`tier5-frontend-adversarial.ts`](file:///d:/programming/New_project/tests/e2e/tier5-frontend-adversarial.ts), added V1 SQLite & Hermes AES-256-GCM tests in [`v1-mobile.test.ts`](file:///d:/programming/New_project/tests/mobile/v1-mobile.test.ts), and replaced legacy Maestro flows with V1 flows (`01-launch-and-navigation.yaml`, `02-quick-add-expense-flow.yaml`, `03-wallet-vault-and-jars.yaml`, `04-activity-stats-and-contacts.yaml`).
  - [x] Built standalone Android preview APK (`qa:sync-apk` -> `finvault-preview.apk`), verified 4/4 Maestro flows on `Pixel_7`, inspected live screenshots & hierarchy via `mobile-mcp` (`y > 136`, Light + Dark mode, Card Vault, Jars, Feed & Stats), and verified clean `qa:logcat-check` plus full Tier 1–5 monorepo green suites.

### Milestone 10: Fluid Motion & Interactive Physics
- [x] **M10.1: Web Fluid Motion System Upgrade (Two-Tier GPU Budget, GSAP Choreography & Signature Physics)**
  - [x] Lifted the legacy fixed `180ms` motion cap by adopting the **Two-Tier GPU Motion Budget** (Tier 1 Micro-Tactile `90ms–160ms`; Tier 2 Choreographed Physics `260ms–480ms` + `500ms` reveal hold gesture) in [`docs/03-DESIGN-SYSTEM.md`](file:///d:/programming/New_project/docs/03-DESIGN-SYSTEM.md), [`.agents/rules/02-frontend-mobile-standards.md`](file:///d:/programming/New_project/.agents/rules/02-frontend-mobile-standards.md), [`docs/10-ADR.md`](file:///d:/programming/New_project/docs/10-ADR.md) (`ADR-017`), [`packages/ui/src/motion/tokens.ts`](file:///d:/programming/New_project/packages/ui/src/motion/tokens.ts), [`packages/ui/tests/ui-v1.test.ts`](file:///d:/programming/New_project/packages/ui/tests/ui-v1.test.ts), and `T5-UI-05` in [`tests/e2e/tier5-frontend-adversarial.ts`](file:///d:/programming/New_project/tests/e2e/tier5-frontend-adversarial.ts).
  - [x] Implemented centralized client-safe GSAP choreography engine in [`apps/web/src/lib/motion.ts`](file:///d:/programming/New_project/apps/web/src/lib/motion.ts) (`Flip`, `Draggable`, directional `animatePageEnter`, `animateStaggerGroups`, `animateBarsRefill`, `animateLiquidLevel`, `animateOverlayEnter`, `animateShellRecession`, and zero-float basis-point `animateNumberRoll`) plus [`MotionShellProvider.tsx`](file:///d:/programming/New_project/apps/web/src/components/providers/MotionShellProvider.tsx).
  - [x] Upgraded persistent Web navigation & utilities: directional route transitions + background shell depth recession in [`NavigationShell.tsx`](file:///d:/programming/New_project/apps/web/src/components/navigation/NavigationShell.tsx), GSAP rect-delta capsule glide + collapsible `240px <-> 72px` desktop rail (`finvault-sidebar-collapsed`) in [`DesktopSidebar.tsx`](file:///d:/programming/New_project/apps/web/src/components/navigation/DesktopSidebar.tsx) & [`WebSidebar.tsx`](file:///d:/programming/New_project/packages/ui/src/primitives/WebSidebar.tsx), docked pill glide in [`MobileTabBar.tsx`](file:///d:/programming/New_project/apps/web/src/components/navigation/MobileTabBar.tsx) & [`FloatingFrostedDock.tsx`](file:///d:/programming/New_project/packages/ui/src/primitives/FloatingFrostedDock.tsx), and global `Cmd+K` / `Ctrl+K` [`QuickFinder.tsx`](file:///d:/programming/New_project/apps/web/src/components/navigation/QuickFinder.tsx).
  - [x] Added lossless `BigInt` [`RollingCurrency.tsx`](file:///d:/programming/New_project/apps/web/src/components/motion/RollingCurrency.tsx) across Hero Safe-to-Spend, Monthly Pulse, Wallet Total Liquid/Free, Activity Filtered Subtotals, and Contacts IOU totals, plus refilling chart/jar/ribbon/flexibility transitions in `@finvault/ui`, Portal + depth-scaled overlays (`QuickAddOverlay`, `LiquidityBreakdownSheet`, `CardVaultModal`, `SettingsDrawer`, `ExportDataModal`), and GSAP `Draggable` + 3D Front/Back Flip + 500ms press-and-hold reveal ring in [`VaultInteractiveDeck.tsx`](file:///d:/programming/New_project/apps/web/src/components/wallet/VaultInteractiveDeck.tsx).
  - [x] Verified across monorepo `typecheck` (5/5), `pnpm -r test` (`sync-engine` 42/42, `ui` 8/8, `mobile` 22/22), `tier5-frontend-adversarial.ts` (25/25), `next build`, Playwright E2E (`14/14` incl. [`m101-fluid-motion.spec.ts`](file:///d:/programming/New_project/apps/web/e2e/m101-fluid-motion.spec.ts)), and Live Browser Subagent Light/Dark/Desktop/Mobile visual QA.
- [x] **M10.2: Mobile Native 120fps Fluidity Overhaul (`apps/mobile` Reanimated v3 + Gesture Handler)**
  - [x] Installed Expo SDK 51 compatible `react-native-reanimated@~3.10.1` (`3.10.1`) & `react-native-gesture-handler@~2.16.1` (`2.16.2`), registered `'react-native-reanimated/plugin'` last in [`apps/mobile/babel.config.js`](file:///d:/programming/New_project/apps/mobile/babel.config.js), and wrapped [`App.tsx`](file:///d:/programming/New_project/apps/mobile/App.tsx) in `<GestureHandlerRootView>`.
  - [x] Replaced basic `Animated` motion primitives with Reanimated v3 UI-thread spring/timing worklets & automatic `useReducedMotion()` support across [`physics.ts`](file:///d:/programming/New_project/apps/mobile/src/components/motion/physics.ts), `TactilePressable`, `SlidingSegmentBar`, `TactileSwitch`, `SmoothCollapsible`, velocity-aware swipe/rubber-band [`FluidSheet.tsx`](file:///d:/programming/New_project/apps/mobile/src/components/motion/FluidSheet.tsx), lossless basis-point `BigInt` [`RollingCurrencyText.tsx`](file:///d:/programming/New_project/apps/mobile/src/components/motion/RollingCurrencyText.tsx), and overlay depth tracking (`acquireOverlayDepth` / `useMobileOverlayDepth`) in [`FinVaultMobileProvider.tsx`](file:///d:/programming/New_project/apps/mobile/src/providers/FinVaultMobileProvider.tsx).
  - [x] Implemented gliding Soft Sage capsule in [`FloatingFrostedDock.tsx`](file:///d:/programming/New_project/apps/mobile/src/components/ui/FloatingFrostedDock.tsx), directional `±18px` tab slides + background `scale: 0.965` depth recession on active overlays in `TabNavigator.tsx` & [`RootNavigator.tsx`](file:///d:/programming/New_project/apps/mobile/src/navigation/RootNavigator.tsx), swipeable 3D Front/Back Flip + 500ms press-and-hold radial SVG reveal deck in [`VaultInteractiveDeck.tsx`](file:///d:/programming/New_project/apps/mobile/src/components/ui/VaultInteractiveDeck.tsx) & `CardVaultModal.tsx`, and animated Reanimated SVG/chart visuals (`LiquidFillJar`, `CurrentMonthPulseChart`, `ProportionalLiquidityRibbon`, `SpendingFlexibilityBar`, `LivelyDoughnutChart`), plus atomic transactional starter seeding in [`v1-repository.ts`](file:///d:/programming/New_project/apps/mobile/src/lib/db/v1-repository.ts).
  - [x] Rebuilt & verified standalone EAS Android preview APK (`20051b46-4b8b-4343-b45c-20cb38cc956f` -> [PiVooPFwur_7GJlPjTK6Q5FAVyVM9rQWoYspSjbZc30.apk](https://expo.dev/artifacts/eas/PiVooPFwur_7GJlPjTK6Q5FAVyVM9rQWoYspSjbZc30.apk)): monorepo `typecheck` (5/5), `pnpm -r test` (`sync-engine` 42/42, `ui` 8/8, `mobile` 22/22), `tier5-frontend-adversarial.ts` (25/25 incl. `T5-MOB-08`), Maestro E2E (`4/4` in `4m 18s`), `mobile-mcp` live UI inspection (`y > 136`, Card Vault 3D flip, Jars, Quick Add, Contacts, Activity Stats), and clean `qa:logcat-check`.
