# FinVault Design System — Organic Paper (Light) + Warm Organic (Dark)

FinVault's V1 visual identity pairs **Organic Paper** (default light mode, inspired by warm uncoated cotton paper, botanical moss pigments, and frosted ivory glass) with **Warm Organic Dark** (low-glare botanical charcoal), replacing the earlier dark-only Venzer palette (`ADR-016`, superseding `ADR-007`).

---

## 1. Google Stitch Master Reference (`FinVault v1`)

Milestone 8 finalized all mobile (`390px`) and desktop (`1280×1024`) V1 screens directly in Google Stitch. Milestone 9 implementation tasks in `packages/ui`, `apps/web`, and `apps/mobile` MUST inspect and reference these exact Stitch resources via Stitch MCP (`get_screen` / `download_file`).

* **Stitch Project Title:** `FinVault v1`
* **Stitch Project ID:** `14441936114969531108` (`projects/14441936114969531108`)
* **Stitch Design System Asset:** `assets/canvas_node_node_7277824957531099751` (Canvas Node: `node_7277824957531099751` — *FinVault Organic Paper — Design System*)

### Finalized Screen Inventory (26 Screens)

| Domain | Screen Title | Stitch Screen ID | Viewport | Device Type |
| :--- | :--- | :--- | :--- | :--- |
| **Core Home & Liquidity** | `FinVault — Home (Refined)` | `node_10968039235283967512` | `390×954` | `MOBILE` |
| | `FinVault — Home (Dark Mode)` | `node_15004880971069176571` | `390×954` | `MOBILE` |
| | `FinVault — Home (Desktop)` | `node_4399881666914373568` | `1280×1024` | `DESKTOP` |
| | `FinVault — Fund Distribution Sheet` | `node_3564317524173562075` | `390×902` | `MOBILE` |
| **Universal 5-Mode Quick Add** | `FinVault — Quick Add (Full Screen)` | `node_1325445379517797735` | `390×884` | `MOBILE` |
| | `FinVault — Quick Add (Advanced)` | `node_3231219404050821458` | `390×981` | `MOBILE` |
| | `FinVault — Quick Add (Income)` | `node_13328069846305149418` | `390×884` | `MOBILE` |
| | `FinVault — Quick Add (Transfer)` | `node_8398541926975836190` | `390×884` | `MOBILE` |
| | `FinVault — Quick Add (People)` | `node_12072699710866113814` | `390×884` | `MOBILE` |
| | `FinVault — Quick Add (EMI)` | `node_1513908660968832733` | `390×884` | `MOBILE` |
| | `FinVault — Quick Add (Jar Shortfall)` | `node_13743622568075979820` | `390×884` | `MOBILE` |
| **Wallet, Jars, EMIs & Card Vault** | `FinVault — Wallet (Refined)` | `node_16866946058219347265` | `390×1018` | `MOBILE` |
| | `FinVault — Wallet (Jars)` | `node_4107384265216285173` | `390×884` | `MOBILE` |
| | `FinVault — Wallet (EMIs)` | `node_1566143612880132709` | `390×884` | `MOBILE` |
| | `FinVault — Card Vault` | `node_16899435686731994359` | `390×884` | `MOBILE` |
| | `FinVault — Axis Magnus Card` | `node_12575139759448551119` | `390×884` | `MOBILE` |
| | `FinVault — Axis Magnus Card (Unlocked)` | `node_17611663410286836083` | `390×884` | `MOBILE` |
| **Activity & Analytics** | `FinVault — Activity` | `node_2935346869515638089` | `390×884` | `MOBILE` |
| | `FinVault — Activity (Stats Refined)` | `node_1513908660968832368` | `390×1493` | `MOBILE` |
| | `FinVault — Activity (Stats Desktop)` | `node_14165324769442515909` | `1280×1024` | `DESKTOP` |
| **Contacts & Trips** | `FinVault — Contacts` | `node_6990340600064529176` | `390×884` | `MOBILE` |
| | `FinVault — Rahul Kumar (Refined)` | `node_12358172064796862370` | `390×884` | `MOBILE` |
| | `FinVault — Goa Trip` | `node_3302018525052319763` | `390×884` | `MOBILE` |
| **Auth, Security & Settings** | `FinVault — Settings` | `node_2471525086092739019` | `390×913` | `MOBILE` |
| | `FinVault — Login` | `node_12943695588445670136` | `390×884` | `MOBILE` |
| | `FinVault — Biometric Lock` | `node_6199230182174985765` | `390×884` | `MOBILE` |

> [!NOTE]
> Full screen resource path format: `projects/14441936114969531108/screens/<screen_id>` (HTML asset path: `projects/14441936114969531108/files/<screen_id>`). Stitch is the active visual source of truth, replacing the earlier placeholder `docs/designs/finvault-v1.figcraft` export step.

---

## 2. Dual-Theme Color Palette Tokens

### 2.1 Light Mode (Default — Organic Paper)

| Semantic Role | Token / Name | Hex / Value | Usage Notes |
| :--- | :--- | :--- | :--- |
| **Canvas** | Warm Uncoated Paper (`warm-paper`) | `#F5F2EB` | Root app background and page canvas |
| **Elevated Cards / Sheets** | Tactile Ivory (`tactile-ivory`) | `#FCFBF8` | Cards, bottom sheets, modals; `1px` `#E5E0D5` border + subtle warm ambient elevation (`0 8px 24px -6px rgba(24, 33, 28, 0.06)`) + crisp `1px` top inner highlight |
| **Card Border / Dividers** | Warm Stone (`warm-stone`) / Warm Divider (`warm-divider`) | `#E5E0D5` / `#EDE9DF` | Crisp `1px` card outlines and internal list separators |
| **Hero Focal Surface** | Soft Sage Wash (`soft-sage` $\rightarrow$ `pale-linen`) | `#E3ECE0` $\rightarrow$ `#EFF3EA` | Maximum **1 per screen** (e.g., Net Worth hero, Fixed vs. Flexible card); `1px` `#CEDAC9` (`sage-border`) border |
| **Recessed Controls / Pills** | Soft Parchment (`soft-parchment`) | `#F1EDE4` | Keypad keys, recessed pills, inactive tracks (`#EAE5DA` / `#EFECE4`) |
| **Active Navigation Capsule** | Soft Sage Pill (`dock-active-pill`) | `#DCE9D9` | Enclosed active tab pill in Mobile Dock and Web Sidebar |
| **Floating Frosted Chrome** | Frosted Tactile Ivory | `#FCFBF8` (`84–88%` opacity) | Floating Bottom Dock, sticky headers/footers with subtle `backdrop-blur` |
| **Primary Ink** | Deep Forest Charcoal (`forest-charcoal`) | `#18211C` | Tier 1 numerals, primary headings, active labels |
| **Secondary Ink** | Olive Slate (`olive-slate`) | `#5B655D` | Tier 2 supporting labels, descriptions, inactive nav labels |
| **Quiet Metadata** | Quiet Metadata (`muted-meta`) | `#7A837C` | Tier 3 timestamps, subtitles, secondary helper text |
| **Primary Accent & Positive** | Botanical Moss Green (`botanical-moss`) | `#2D6541` | Primary CTAs, FAB `+`, positive inflows, `Owed to You`, healthy progress (`#FCFBF8` on-primary text) |
| **Alert / Warning Only** | Earthy Terracotta (`terracotta`) on Peach Clay (`peach-clay`) | `#B55829` on `#F7EAE2` | Exclusively for negative `Free` balances, Jar overspends/shortfalls, overdue indicators, and `You Owe` states |
| **Card Vault Sleeve Surface** | Card Charcoal (`card-charcoal` $\rightarrow$ `card-charcoal-sheen`) | `#1F2D27` $\rightarrow$ `#293A32` | Physical cardholder pocket in `Wallet -> Accounts` and flagship card surface |

### 2.2 Dark Mode (Warm Organic Dark)

| Semantic Role | Token / Name | Hex / Value | Usage Notes |
| :--- | :--- | :--- | :--- |
| **Canvas** | Warm Organic Charcoal | `#111513` | Root dark-mode canvas |
| **Elevated Cards / Sheets** | Elevated Organic Slate | `#1A201D` | Cards and sheets with `1px` `#2B332E` border |
| **Card Border / Dividers** | Dark Moss Border | `#2B332E` | `1px` card outlines and hairline separators |
| **Hero Focal Wash** | Deep Botanical Wash | `#1E2C24` $\rightarrow$ `#25342B` | Maximum **1 per screen** with subtle `#2E3D33` / `#2B332E` border |
| **Recessed Controls / Pills** | Dark Recessed Surface | `#232A26` / `#262E29` | Recessed controls, secondary chips, inactive segment tracks |
| **Active Navigation Capsule** | Dark Soft Sage Pill | `#26372C` | Enclosed active tab pill in Mobile Dock and Web Sidebar |
| **Floating Frosted Chrome** | Frosted Organic Slate | `#1A201D` (`84–88%` opacity) | Floating Bottom Dock and sticky footers with subtle `backdrop-blur` |
| **Primary Ink** | Soft Parchment Ink | `#F1EDE4` | Tier 1 numerals, primary headings, active text |
| **Secondary Ink** | Muted Sage Slate | `#9DA69F` | Tier 2 supporting labels and secondary descriptions |
| **Quiet Metadata** | Quiet Charcoal Sage | `#707A73` | Tier 3 timestamps and low-emphasis metadata |
| **Primary Accent & Positive** | Luminous Botanical Moss | `#6EAD7B` | Primary CTAs, FAB `+` (`#111513` icon/text), positive deltas, `Owed to You` |
| **Alert / Warning Only** | Warm Terracotta Dark on Ember Tint | `#E07A54` on `#2D1F1A` | Exclusively for negative `Free` balances, Jar shortfalls, overdue warnings, and `You Owe` states |

### 2.3 Lively Organic Data Palette (Charts & Analytics)

Used strictly in `Activity -> Stats` (Category Doughnut, `Fixed vs. Flexible`, `Top Merchants`) and category visualizations across both Light and Dark modes:

| Order | Token Name | Hex | Typical Mapping |
| :--- | :--- | :--- | :--- |
| **1** | Rich Botanical Moss | `#2E7D4F` | Primary category / Essentials / Positive trend |
| **2** | Vibrant Warm Terracotta | `#D4623B` | Dining / Lifestyle / Flexible spend contrast |
| **3** | Warm Marigold Ochre | `#DE9B28` | Transport / Utilities / Mid-tier category |
| **4** | Fresh Eucalyptus Teal | `#2B838C` | Travel / Subscriptions / Secondary category |
| **5** | Dusty Plum Berry | `#96526D` | Entertainment / Shopping / Tail category |

---

## 3. Materiality, Hierarchy, Typography & Motion

### 3.1 Visual Hierarchy & Anti-Slop Rules
* **Strict 3-Tier Visual Hierarchy:**
  * **Tier 1 (Focal Numerals):** Oversized bold balances (`display-xl` `42px` desktop / `32px` mobile, `display-lg` `38px`/`32px`, weight `700`, tight tracking `-0.5px` to `-0.8px`).
  * **Tier 2 (Primary Context):** Card titles, account names, merchant/person titles (`headline-md` `22px`, `title-lg` `18px`, `title-md` `16px`, `body-md` `14px`).
  * **Tier 3 (Quiet Metadata):** Timestamps, account labels, helper notes (`label-md` `13px`, `label-sm` `12px`, `label-xs` `11px` in Secondary Ink or Quiet Metadata).
* **Intentional Tactile Materiality:** Whisper-soft organic tonal washes (max 1 Hero Focal Surface per screen), frosted ivory/charcoal floating docks (`84–88%` opacity + backdrop blur), and crisp `1px` borders with warm ambient elevation.
* **Absolute Anti-Slop Bans:**
  * **Strictly ZERO Unicode emojis** anywhere in UI chrome, categories, avatars, empty states, or copy.
  * **Strictly ZERO neon glows**, purple/cyan AI gradients, or heavy drop shadows.
  * **Strictly ZERO infinite or ambient looping animations** (only purposeful user-triggered transitions and physics).
* **Anti-Clutter Layout Caps (AST Enforced):**
  * **Max Component Groups:** Maximum **3** distinct visual component groups per screen.
  * **Row Density:** Maximum **3** data points per list row.
* **Dual-Balance Account Row Hierarchy:** Uniform rows display the **Real Balance** prominently in Tier 1/Tier 2 primary ink, with the Jar-adjusted **`Free` balance** positioned beside or below in Secondary/Quiet ink (shifting to Terracotta `#B55829` light / `#E07A54` dark when `< 0`).

### 3.2 Typography, Geometry & Iconography
* **Primary Typeface:** **`Plus Jakarta Sans`** across all headings, labels, and numbers, enforcing strict **`tabular-nums`** (`font-variant-numeric: tabular-nums`) on every currency figure, percentage, date, and metric.
* **Monospace Credentials:** **`Spline Sans Mono`** (`15px`, weight `500`, `letter-spacing: 1.2px`) for masked/revealed card numbers and bank vault credentials.
* **Border Radii:** `24px` (`xl`) for primary cards and bottom sheets (`20px` `card-sm` for physical cards / nested sub-cards); `12px–16px` (`md` `12px`, `cta` `14px`, `lg` `16px`) for interactive controls, inputs, and buttons; `9999px` for pills/capsules; `4px` top radius on chart bars.
* **Spacing Grid:** Strict **`8px` spacing grid** (`4px` xs, `8px` sm, `16px` page margin / md, `20px` card padding, `24px` lg, `32px` xl).
* **Iconography & Bank Marks:** Monochrome **`1.75px` stroke-width Lucide icons** (rounded caps) throughout; **MIT-licensed Indian bank SVGs** for recognized bank and card issuers inside Accounts and Card Vault.

### 3.3 Motion & Privacy Standards
* **Two-Tier GPU Motion Budget:**
  * **Tier 1 — Micro-Tactile Response (`90ms–160ms`):** Pointer-down tactile compress (`90ms`, scale `0.975`), Quick Add keypad digits (`100ms`), switches (`140ms`), segmented pill shifts (`150ms`), Light ↔ Dark cross-fades & Privacy Mode blur (`140ms–160ms`).
  * **Tier 2 — Fluid Choreography & Physics (`260ms–480ms`):** Directional route entrances (`360ms power3.out`, `0.03s` group stagger), depth-scaled sheets/overlays (`340ms`, background shell scale `0.978`, radius `16px`, opacity `0.92`), collapsible desktop sidebar rail (`320ms`), refilling bars/jars/ribbons & doughnut stroke draw (`420ms`), rolling `tabular-nums` balance counters (`360ms power2.out`), 3D Card Vault flip (`440ms power3.inOut`), interactive card-deck `Draggable` inertia (up to `500ms` bounded press-and-hold reveal ring).
  * **Stability & Accessibility:** Use GPU-composited `transform`, `opacity`, and `stroke-dashoffset` (`gsap.context()` cleanup on Web); zero ambient infinite loops; respect `prefers-reduced-motion: reduce` with instant settles.
* **Global Privacy Mode:** Top-bar `Eye` toggle masks/blurs all monetary values globally across screens, charts, and bottom sheets without altering layout geometry.
* **Number & Currency Formatting:** Defaults to `INR ₹` with Indian digit grouping (`₹1,25,000.00`), switchable to `USD`, `EUR`, `GBP`, `AED`, and other ISO 4217 currencies using `BIGINT` minor units throughout.

---

## 4. Locked Signature Primitives

1. **Floating Frosted Bottom Navigation Dock (Mobile):**
   * Translucent frosted glass chrome (`#FCFBF8` at `84–88%` opacity light / `#1A201D` at `84–88%` opacity dark, backdrop blur, `1px` border).
   * Houses 4 primary tabs (`Home`, `Activity`, `Wallet`, `Contacts`) around the centered add action.
   * **Active Tab Capsule:** Enclosed inside a **Soft Sage pill capsule** (`#DCE9D9` light / `#26372C` dark) displaying **bold icon + bold label**.
   * **Center `+` Action:** Enlarged **`58px` circular Botanical Moss `+` button** (`#2D6541` light / `#6EAD7B` dark) smoothly sculpted **`10px` above the dock center** with a **`4px` canvas halo ring** (`#F5F2EB` light / `#111513` dark).
2. **Desktop Left Sidebar (Web, `240px`):**
   * Fixed `240px` left rail (`#FCFBF8` light / `#1A201D` dark, `1px` right divider) with Brand header and prominent **`+ Quick Add`** CTA button.
   * Contains the 4 primary navigation links with enclosed **Soft Sage active pill** (`#DCE9D9` light / `#26372C` dark), plus **Sync status pill + `Settings`** pinned at the bottom.
   * Main canvas renders inside a balanced asymmetric **12-column grid**.
3. **Home Current-Month Spotlight:**
   * 6-month paired bar chart (Income vs. Expense) where the **prior 5 months are softly recessed** and the **current month is framed inside a subtle highlight column with full-saturation bars**.
4. **Tactile Card Vault Sleeve:**
   * Sits inside `Wallet -> Accounts` styled like a physical cardholder pocket (`#1F2D27` $\rightarrow$ `#293A32`) holding stacked credit/debit cards.
   * Tapping **`Unlock`** triggers hardware biometric auth to open the **AES-256-GCM Card Vault**, rendering **`1.586:1` ISO physical cards** (`aspect-[1.586/1]`) with `Spline Sans Mono` digits, biometric reveal, and 45s clipboard auto-clear.
5. **Proportional Liquidity Ribbon:**
   * Horizontal stacked distribution bar (used in the `Fund Distribution Sheet` and liquidity overview) visualizing `Free` cash vs. `Jar-Allocated` vs. `Card Bill Reserve` / paused allocations at a glance.
6. **Visual Liquid-Fill Jars:**
   * Jar cards displaying liquid fill proportion for remaining/saved balance, Atomic Auto Top-Up history cues, and a **diagonal-hatched paused slice** whenever a lower-priority Jar pauses because its tagged wallet's `Free` balance dropped below `0`.
7. **Segmented EMI Payoff Track:**
   * Discrete segmented progress bar inside `Wallet -> EMIs` showing paid installments (`#2D6541` / `#6EAD7B`) vs. remaining installments (`#DFDAD0` / `#2B332E`), paired with 1-tap `Pay EMI` and `Prepay / Foreclose`.
8. **Bilateral IOU Center-Axis Bar:**
   * Centered zero-axis bar inside `Contacts` / `Person Detail` projecting bilateral net balance left (**`You Owe`** in Terracotta `#B55829` / `#E07A54`) or right (**`Owed to You`** in Botanical Moss `#2D6541` / `#6EAD7B`).
