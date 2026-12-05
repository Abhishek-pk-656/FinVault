# File: .agents/rules/02-frontend-mobile-standards.md

---

trigger: glob("{apps/web/**,apps/mobile/**,packages/ui/**}")
description: Enforces Organic Paper Light / Warm Organic Dark tokens, Lucide zero-emoji standards, AST layout caps, BigInt RSC safety, and two-tier GPU motion budgets.
---

# Rule: Frontend & Mobile UI/UX Standards

1. **Organic Paper (Light) & Warm Organic (Dark) Palette (`packages/ui`):**
   - **Light Mode (Default):** Canvas `#F5F2EB`, Elevated Cards `#FCFBF8` (`1px` `#E5E0D5` border), Hero Focal Wash `#E3ECE0` -> `#EFF3EA` (`1px` `#CEDAC9` border, max 1 per screen), Recessed `#F1EDE4`, Frosted Chrome `#FCFBF8` at `84–88%` opacity + blur, Active Dock Pill `#DCE9D9`, Inks `#18211C` / `#5B655D` / `#7A837C`, Accent & Positive `#2D6541`, Alert `#B55829` on `#F7EAE2` tint.
   - **Dark Mode:** Canvas `#111513`, Elevated Cards `#1A201D` (`1px` `#2B332E` border), Hero Focal Wash `#1E2C24` -> `#25342B`, Active Dock Pill `#26372C`, Inks `#F1EDE4` / `#9DA69F` / `#707A73`, Accent `#6EAD7B`, Alert `#E07A54` on `#2D1F1A` tint.
   - **Lively Organic Data Palette (Charts):** `#2E7D4F`, `#D4623B`, `#DE9B28`, `#2B838C`, `#96526D`.
2. **Anti-Clutter, Materiality & Typography (AST Tested):** Maximum 3 visual component groups per view, maximum 3 data points per row, `24px` card radius, `12px–16px` control radius, `8px` spacing grid, `Plus Jakarta Sans` with strict `tabular-nums` (`Spline Sans Mono` for vault digits). Use monochrome `1.75px` Lucide icons + MIT Indian bank SVGs; strictly **zero Unicode emojis**, **zero neon glows**, and **zero ambient/infinite looping animations**.
3. **Layout Primitives, Motion & BigInt SLAs:** Mobile uses the Floating Frosted Bottom Dock (`58px` sculpted `+` FAB `10px` above dock center with `4px` canvas halo); Web desktop uses the collapsible `240px <-> 72px` left sidebar + asymmetric 12-column grid (matching Stitch `FinVault v1` in `docs/03-DESIGN-SYSTEM.md`). Enforce the Two-Tier Motion Budget: **Micro-tactile response (`90ms–160ms`)** for pointer-down press/digits/switches/cross-fades and **Fluid Choreography & Physics (`260ms–480ms`)** (`power3.out` / `expo.out` / critically damped springs via GSAP on Web, Reanimated on Mobile; `<=500ms` bounded press-and-hold reveals) using GPU-composited properties and honoring `prefers-reduced-motion: reduce`. Maintain `<50ms` live `BalanceBadge` validation and lossless string-buffered `BigInt` serialization in `AmountInput` and Next.js Server Components.
