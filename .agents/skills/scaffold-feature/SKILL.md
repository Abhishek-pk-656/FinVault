---
name: scaffold-feature
description: Builds new FinVault features across shared UI, Web, and Mobile with mandatory Playwright and Maestro regression tests in a single deterministic pass.
---

# Skill: Cross-Platform Feature Scaffolding

1. **Types & Sync First:** Update or verify data contracts in `packages/db-types` and local SQLite queries in `packages/sync-engine`.
2. **Shared Primitives Second:** Build or extend shared components/utilities in `packages/ui` using the **Organic Paper Light** (`#F5F2EB`, `#FCFBF8`, `#E3ECE0`, `#18211C`, `#2D6541`, `#B55829`) + **Warm Organic Dark** (`#111513`, `#1A201D`, `#1E2C24`, `#F1EDE4`, `#6EAD7B`, `#E07A54`) tokens and Lively Organic Data Palette (`#2E7D4F`, `#D4623B`, `#DE9B28`, `#2B838C`, `#96526D`), `Plus Jakarta Sans` + `tabular-nums`, monochrome `1.75px` Lucide icons (zero Unicode emojis), and lossless `BigInt` string buffers.
3. **Web & Mobile Views Third:** Implement the Next.js view (`apps/web`, `240px` left sidebar + 12-column grid) and Expo screen (`apps/mobile`, Floating Frosted Dock + sculpted `58px` `+` FAB) referencing Stitch `FinVault v1` screen IDs in `docs/03-DESIGN-SYSTEM.md`. Enforce max 3 visual component groups per view, max 3 data points per row, `24px` card / `12px–16px` control radii, `120ms–180ms` GPU transitions (zero neon glows or heavy bounces), and semantic `testID` props.
4. **Regression Tests (Mandatory):**
   - Add unit/adversarial tests for BigInt serialization, AST layout limits, and offline SQLite rollback.
   - Add or extend a Playwright spec in `apps/web/e2e/` covering the new web user flow.
   - Add or extend a Maestro YAML flow in `apps/mobile/.maestro/` covering the new mobile user flow.
5. **Scoped Check:** Run `pnpm --filter <modified-pkg> typecheck` and `pnpm --filter <modified-pkg> test` before invoking `verify-and-record`.
