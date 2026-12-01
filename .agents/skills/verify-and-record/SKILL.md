---
name: verify-and-record
description: Executes 4-layer verification (monorepo tests, live Web Playwright + Browser Subagent visual QA, live Mobile MCP/Maestro + logcat QA), updates TASKS.md and CHANGELOG.md, and commits/pushes only when all gates pass.
---

# Skill: 4-Layer Verify, Inspect, Record & Push
1. **Layer 1 — Monorepo Static, Math & Adversarial Gate (Always Required):**
   - Run `pnpm turbo typecheck && pnpm turbo test` and confirm 100% pass rate across all 5 tiers. Abort immediately on any failure.
2. **Layer 2 — Live Web Regression & Visual QA (Required whenever `apps/web` or `packages/ui` changed):**
   - Run `pnpm --filter @finvault/web test:e2e` (all Playwright regression specs must pass so older routes are never broken).
   - Start `apps/web` locally (`http://localhost:3000`) and use the Antigravity Browser Subagent (`/browser`) to open both the newly modified route and at least two existing routes (`/`, `/cash-flow`, `/transactions`, `/ious`).
   - Visually inspect screenshots across Light (`Organic Paper`) and Dark (`Warm Organic Dark`) modes (and Desktop `240px` sidebar / 12-col grid) to confirm zero console errors, zero 5xx network errors, zero layout clipping, zero Unicode emojis, and strict compliance with `docs/03-DESIGN-SYSTEM.md` (`#F5F2EB`/`#FCFBF8`/`#E3ECE0`/`#18211C`/`#2D6541`/`#B55829` light; `#111513`/`#1A201D`/`#1E2C24`/`#F1EDE4`/`#6EAD7B`/`#E07A54` dark) and max 3 component groups per view.
3. **Layer 3 — Live Mobile Regression, Visual & Crash QA (Required whenever `apps/mobile`, `packages/ui`, `packages/sync-engine`, or `packages/db-types` changed):**
   - Run `pnpm --filter @finvault/mobile qa:sync-apk` first to build (if source changed), download, boot `emulator-5554`, and install the latest preview APK automatically. Never ask the user to manually run `eas build`, download `.apk` files, or run `adb install` unless `eas-cli` explicitly reports an expired Expo login session.
   - Then ALWAYS execute mobile QA tools sequentially (never in parallel) to prevent `UiAutomationService` collisions:
     a) Kill any lingering UIAutomator processes (`adb shell am force-stop dev.mobile.maestro` and `adb shell am force-stop dev.mobile.maestro.test`, or `pnpm --filter @finvault/mobile qa:reset-uiautomator`) and clear logs (`adb logcat -c`).
     b) Run `pnpm --filter @finvault/mobile test:maestro` alone until it finishes.
     c) Stop Maestro's Android driver (`adb shell am force-stop dev.mobile.maestro` and `adb shell am force-stop dev.mobile.maestro.test`) and wait 2 seconds so Android releases `UiAutomationService`.
     d) Only then use `mobile-mcp` to inspect the live screen hierarchy and take a visual screenshot of the modified screen to confirm layout, Floating Frosted Dock / `58px` `+` button geometry, `1.75px` Lucide zero-emoji iconography, and Organic Paper Light / Warm Organic Dark token consistency.
     e) Finally, run `pnpm --filter @finvault/mobile qa:logcat-check` to confirm zero fatal Android or React Native JS exceptions from `com.finvault.app`.
   - If no emulator is booted, explicitly warn the user in the final summary that Layer 3 live mobile QA was skipped because `emulator-5554` was offline, and do NOT claim mobile UI was visually verified.
4. **Layer 4 — Record & Automated Git Gate:**
   - Mark completed tasks `[x]` in `TASKS.md` and append a concise entry to `CHANGELOG.md`.
   - Run `git status` to verify no `.env`, `.env.test.local`, `playwright/.auth/`, `*.db`, `*.sqlite`, or `*.finvault` files are staged.
   - Stage, commit with a conventional commit message, and run `git push` ONLY after Layers 1–3 pass.
