# Architecture Decision Records (ADR) — FinVault

## ADR-001: Double-Entry Lite Ledger in Integer Minor Units
* **Status:** Accepted
* **Context:** Preventing floating-point rounding errors in financial calculations.
* **Decision:** Store all monetary values as `BIGINT` minor units (cents/paise) and enforce account-to-account journaling.

## ADR-006: Pure Local Wi-Fi (LAN / mDNS) & USB Sync without External Mesh VPNs
* **Status:** Superseded / Deferred to Phase 2 (Self-Hosted Roadmap)
* **Context:** Initial design assumed an always-running desktop server on the local Wi-Fi LAN.
* **Decision:** Superseded by ADR-008 for initial Phase 1 deployment to remove the requirement for an active local host server. Retained as an alternative mode for pure offline/air-gapped users in later phases.

## ADR-007: FinVault Botanical Minimalist Design System & Fast <180ms Micro-Transitions
* **Status:** Superseded by ADR-016
* **Context:** Ensuring consistent, uncluttered UI/UX inspired by clean fintech standards.
* **Decision:** Adopt the botanical mint/sage & obsidian color palette, enforce strict anti-clutter rules (max 3 visual groups per screen), and limit all micro-transitions to `<180ms` with zero heavy animations. (Superseded by `ADR-016` adopting the dual-theme Organic Paper Light + Warm Organic Dark palette.)

## ADR-008: Adoption of Supabase (PostgreSQL 16) with Google OAuth as Initial Cloud Backend
* **Status:** Accepted
* **Context:** Running a continuous local desktop server (Docker + FastAPI) introduces high friction for initial usage and mobile synchronization. The user requested a free cloud database option with Google/Gmail login.
* **Decision:** Adopt Supabase free tier as the initial backend:
  1. PostgreSQL 16 underlying database preserves the existing relational schema, `BIGINT` minor units, and `pgvector` capabilities.
  2. Built-in Google OAuth provides one-click Gmail sign-in.
  3. PostgREST auto-generated REST API + Supabase Edge Functions eliminate the need to run and maintain a separate FastAPI server initially.
  4. Row-Level Security (RLS) ensures strict tenant data isolation.
  5. Mobile and Web clients retain local-first SQLite offline storage, syncing up to Supabase via `@supabase/supabase-js`.
  6. Standard PostgreSQL foundation ensures zero lock-in: exportable to self-hosted Postgres anytime.

## ADR-009: Vitest and fast-check for Property-Based Financial Testing
* **Status:** Accepted
* **Context:** The project requires exhaustive property-based testing of the double-entry invariant ($\sum \text{debits} == \sum \text{credits}$) and minor unit arithmetic. The initial draft referenced Python's `Pytest` and `Hypothesis`, but the core applications and sync engine are implemented in TypeScript.
* **Decision:** Adopt **Vitest** as the workspace test runner and **`fast-check`** as the property-based testing library. This provides native TypeScript type safety, seamless execution across monorepo packages, and high-speed in-memory invariant generation. `Pytest` and `Hypothesis` are retained solely in future roadmap documentation for self-hosted FastAPI.

## ADR-010: Turborepo Monorepo Architecture with Shared Packages
* **Status:** Accepted
* **Context:** The application spans Web (`apps/web`), Mobile (`apps/mobile`), and requires unified database types, sync protocol, and UI tokens without duplicate code.
* **Decision:** Adopt **Turborepo** with **pnpm** workspaces:
  - `packages/db-types`: Single source of truth for TypeScript database interfaces.
  - `packages/sync-engine`: Shared offline SQLite and delta sync protocol.
  - `packages/ui`: Shared Venzer Botanical Minimalist design system components.
  - Pipeline orchestration manages cached typechecking, building, and testing across all projects.

## ADR-011: Managed Cloud Deployment Topology (Supabase Cloud + Vercel + Expo EAS APK)
* **Status:** Accepted
* **Context:** The platform requires reliable, automated, zero-maintenance production hosting across Web (desktop/mobile browser), Mobile (Android standalone APK), and Cloud Database/Edge compute, guarded by continuous integration.
* **Decision:**
  1. **Continuous Integration (GitHub Actions):** `.github/workflows/ci.yml` executes on every push and PR to `main`, validating frozen pnpm dependencies, strict TypeScript typecheck across all workspaces, and the 5-tier 196-test suite before merging or deploying.
  2. **Database & Edge Logic (Supabase Cloud):** PostgreSQL 16 schema, deferred constraint triggers, RLS policies, and Deno Edge Functions (`validate-transaction`, `sync-reconcile`) deployed via official Supabase CLI (`pnpm supabase:link`, `pnpm supabase:push`, `pnpm supabase:deploy-functions`).
  3. **Web Cockpit (Vercel):** Next.js 14+ deployed on Vercel (`apps/web/vercel.json`) with strict security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`), connecting seamlessly to Supabase via `@supabase/ssr` environment variables.
  4. **Mobile Client (Expo EAS Standalone APK):** Configured via `apps/mobile/eas.json` with `preview` profile generating direct Android `.apk` binaries for sideloading and internal testing, paired with `com.finvault.app` bundle package and biometric plugins (`expo-local-authentication`, `expo-sqlite`).

## ADR-012: Store-Tagged Virtual Jars with Priority Pausing & Atomic Auto Top-Up
* **Status:** Accepted
* **Context:** Users want goal-based virtual Jars tied to real bank/cash accounts without creating dozens of real sub-accounts or breaking double-entry ledger integrity when an urgent expense exceeds a Jar's balance.
* **Decision:** Model Jars as store-tagged allocations (`sinking_fund_allocations`) mapped to underlying `ASSET` accounts rather than separate bank transfers:
  1. Each account exposes both its **Real Balance** and its Jar-adjusted **`Free` balance** (`Real - Active Jars - Card Bill Reserves`).
  2. Users assign drag-to-reorder priority to Jars; if a wallet's `Free` balance falls below `0`, lower-priority Jars pause visually (gray slice) without mutating historical balances.
  3. On Jar overspend, an atomic **Auto Top-Up** pulls the exact deficit from the tagged wallet's `Free` balance while retaining the Jar's full spend ledger (`Saved`, `Topped Up`, `Total Spent`, `Remaining`).

## ADR-013: Credit Card Bill Reserve Mechanism for Jar-Funded Card Swipes
* **Status:** Accepted
* **Context:** Paying for a Jar-budgeted purchase with a credit card reduces the Jar's remaining allowance immediately, but actual cash does not leave the bank account until the credit card statement is paid—creating a risk of double-spending that cash.
* **Decision:** Introduce `card_bill_reserves` linked to the spending transaction, credit card (`LIABILITY`), Jar, and designated bank wallet (`ASSET`). When a Jar-funded expense uses a credit card, the spent `BIGINT` minor amount is deducted from the Jar and earmarked as a `Card Bill Reserve` inside the bank wallet's liquidity breakdown until the card bill settlement releases it.

## ADR-014: Client-Side AES-256-GCM Encrypted Banking & Card Info Vault
* **Status:** Accepted
* **Context:** Daily-driver finance users frequently need quick access to account numbers, IFSC codes, and card details alongside their wallet balances, but storing plaintext credentials in Supabase or unencrypted SQLite violates privacy-first security principles.
* **Decision:** Store sensitive account/card details in `vault_secrets` exclusively as client-encrypted **AES-256-GCM** ciphertext with per-record IV and salt metadata. Secrets remain masked by default, require hardware biometric verification (`expo-local-authentication` / WebAuthn gate) to decrypt and reveal in memory, and trigger an automatic 45-second clipboard clear after copying.

## ADR-015: Zero-Cost Visual Design Pipeline (Google Stitch + Local FigCraft Source of Truth)
* **Status:** Accepted (Adapted in M8.3 — finalized directly in Stitch `projects/14441936114969531108`)
* **Context:** Implementing multi-tab mobile and web V1 screens directly from prose specs risks layout drift and token inconsistency, while paid Figma seat/plugin tooling adds unnecessary friction.
* **Decision:** Standardize on a zero-cost three-stage visual pipeline:
  1. **Google Stitch** for rapid screen exploration across Batch 1 (core daily loop) and Batch 2 (secondary flows).
  2. **FigCraft** (`docs/designs/finvault-v1.figcraft`) as the version-controlled, local master editable design source of truth enforcing Botanical Minimalist tokens and `<= 3` visual groups per screen (note: in Milestone 8.3, all 26 screens and the design system were finalized directly inside Stitch project `FinVault v1` `projects/14441936114969531108`, eliminating the intermediate `.figcraft` file).
  3. **Antigravity MCP Implementation** translating finalized Stitch screen specs directly into `packages/ui`, `apps/web`, and `apps/mobile`.

## ADR-016: Organic Paper Light & Warm Organic Dark Theme System (Supersedes ADR-007 Dark-Only Venzer Tokens)
* **Status:** Accepted *(Note: Recorded sequentially as `ADR-016` because `ADR-015` was already assigned to the Visual Design Pipeline in commit `88a2430`.)*
* **Context:** The initial dark-only Venzer palette (`#040A0A`, `#DEEEDA`, `#C7E0BA`, `#7AAA4A` under `ADR-007`) caused harsh glare mismatch in daylight mobile usage and lacked a dedicated multi-hue chart palette or dual-theme elevation hierarchy. During Milestone 8 design exploration in Google Stitch (`FinVault v1`, `projects/14441936114969531108`), the visual language matured into a tactile, warm-paper light-first system paired with a complementary warm organic dark mode.
* **Decision:** Supersede `ADR-007`'s dark-only Venzer tokens with the **Organic Paper (Light, Default) + Warm Organic (Dark)** theme system (`docs/03-DESIGN-SYSTEM.md`):
  1. **Light Mode (`Organic Paper`):** Warm Uncoated Paper canvas (`#F5F2EB`), Tactile Ivory elevated sheets (`#FCFBF8`, `1px` `#E5E0D5` border), Soft Sage Wash hero focal surface (`#E3ECE0` -> `#EFF3EA`, `1px` `#CEDAC9` border, max 1 per screen), Soft Parchment recessed controls (`#F1EDE4`), Frosted Ivory floating chrome (`#FCFBF8` at `84–88%` opacity + blur), Deep Forest Charcoal / Olive Slate / Quiet Metadata inks (`#18211C` / `#5B655D` / `#7A837C`), Botanical Moss accent (`#2D6541`), and Earthy Terracotta alert (`#B55829` on `#F7EAE2`).
  2. **Dark Mode (`Warm Organic Dark`):** `#111513` canvas, `#1A201D` elevated cards (`1px` `#2B332E` border), `#1E2C24` -> `#25342B` hero wash, `#F1EDE4` / `#9DA69F` / `#707A73` inks, `#6EAD7B` accent, and `#E07A54` alert on `#2D1F1A`.
  3. **Lively Organic Data Palette:** 5 distinct organic hues (`#2E7D4F`, `#D4623B`, `#DE9B28`, `#2B838C`, `#96526D`) reserved for Stats Doughnut, `Fixed vs. Flexible`, and `Top Merchants`.
  4. **Materiality, Typography & Signature Primitives:** Enforce `Plus Jakarta Sans` + strict `tabular-nums`, `Spline Sans Mono` for vault credentials, monochrome `1.75px` Lucide icons + MIT Indian bank SVGs, strictly zero Unicode emojis / neon glows / heavy bounces (`120ms–180ms` GPU transitions), max 3 visual groups per screen, Floating Frosted Bottom Dock (`58px` sculpted `+` button), Desktop `240px` sidebar + 12-column grid, Current-Month Spotlight bar chart, Tactile Card Vault Sleeve (`1.586:1` ISO cards), Proportional Liquidity Ribbon, Liquid-Fill Jars with diagonal-hatched paused slice, Segmented EMI Payoff Track, and Bilateral IOU Center-Axis Bar.

## ADR-017: Choreographed Physics-Driven Motion System (GSAP on Web, Reanimated on Mobile) (Amends ADR-016 §3.3)
* **Status:** Accepted *(Recorded sequentially after `ADR-016` while amending `ADR-016` §3.3's strict `<180ms` uniform motion cap.)*
* **Context:** The uniform `<180ms` transition ceiling constrained route entrances, chart/jar refills, stacked card interactions, and overlay depth perception, making multi-step navigation feel abrupt rather than physically grounded. At the same time, instant feedback (`90ms–160ms`) remains critical for keypad presses, pointer-down compression, toggles, and theme/privacy cross-fades.
* **Decision:** Adopt a **Two-Tier GPU Motion Budget** across `packages/ui`, `apps/web`, and `apps/mobile` while preserving 100% of Organic Paper Light / Warm Organic Dark colors, typography, radii, and BigInt safety:
  1. **Tier 1 — Micro-Tactile Response (`90ms–160ms`):** Pointer-down scale (`90ms`), keypad digit pops (`100ms`), switches (`140ms`), segmented pill shifts (`150ms`), theme/privacy cross-fades (`140ms–160ms`).
  2. **Tier 2 — Fluid Choreography & Physics (`260ms–480ms`):** Directional route transitions (`360ms power3.out`, `30ms` stagger), background shell depth scaling on modal/drawer open (`340ms`, `scale: 0.978`, `16px` radius, `0.92` opacity), collapsible desktop sidebar rail (`320ms`), SVG chart stroke draw & bar/jar/ribbon refills (`420ms`), visual-only `BigInt`-interpolated rolling counters (`360ms power2.out`), 3D Card Vault flip (`440ms power3.inOut`), and GSAP `Draggable` inertia card deck + bounded `500ms` press-and-hold reveal rings.
  3. **Engine Split & Hygiene:** Web (`apps/web`, Milestone 10.1) runs centralized **GSAP** choreography (`Flip`, `Draggable`, `gsap.context()` cleanup on unmount); Mobile (`apps/mobile`) uses **Reanimated** / native-driver physics cleanly within the same tokens. Infinite ambient loops are banned and `prefers-reduced-motion: reduce` collapses animations cleanly.
