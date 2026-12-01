# Product Requirements Document (PRD) & Roadmap — FinVault

## 1. Executive Summary & Vision
FinVault is a private, local-first personal finance, lending, bill, and wealth management application. It bridges the gap between manual privacy and automated intelligence, running seamlessly across Web and Android with local-first offline capabilities.

## 2. Target Personas & Use Cases
* **Privacy-First Individual:** Wants complete ownership of their financial ledger without sending banking data to third-party SaaS servers.
* **Active Lender / Group Expense Manager:** Needs a reliable IOU ledger to track who owes what, partial settlements, and split bills.
* **Long-Term Wealth Builder:** Eventually requires AI, RAG search, and portfolio analytics (XIRR, CAGR) to manage investments.

## 3. Phased Roadmap
* **Phase 1 (MVP — Local Use):** Double-Entry Lite ledger, Accounts, Lending/IOU engine, Split bills, Bill & Credit Card cycle tracker, Safe-to-Spend metric, Multi-format exports (CSV, XLSX, PDF), and local `.finvault` snapshots. Styled with the **Organic Paper (Light) + Warm Organic (Dark)** design system (`docs/03-DESIGN-SYSTEM.md`).
* **Phase 2 (Automation & Local Sync):** Android local SMS/notification parser, Bank statement CSV/PDF importer with cryptographic deduplication, and Local Home Wi-Fi / USB sync with desktop PostgreSQL.
* **Phase 3 (AI Wealth Management & RAG):** Multi-asset portfolio tracking (stocks, mutual funds, gold), hybrid SQL + `pgvector` RAG assistant (via local Ollama or cloud LLMs), and ML cash-flow forecasting.

---

## 4. Finalized Phase 1 Daily-Driver App Map

### 4.1 Primary Navigation & Top Utility Bar
* **Mobile Bottom Navigation (Floating Frosted Dock):** Translucent frosted glass dock (`#FCFBF8` / `#1A201D` at `84–88%` opacity) with **4 tabs** (`Home`, `Activity`, `Wallet`, `Contacts`) enclosed in a Soft Sage active capsule and an enlarged **`58px` circular Botanical Moss `+` button** sculpted `10px` above dock center for `+ Quick Add`.
* **Web Desktop Navigation (`240px` Left Sidebar + 12-Column Grid):** Fixed `240px` sidebar housing Brand header, prominent `+ Quick Add` CTA, 4 navigation links (`Home`, `Activity`, `Wallet`, `Contacts`) with Soft Sage active pill, and Sync status + `Settings` pinned at the bottom, paired with a balanced asymmetric 12-column content grid.
* **Top Utility Bar (Global):**
  * `Privacy Eye Toggle`: Instant global blur/masking of all currency figures across every screen and bottom sheet.
  * `Sync Status Pill`: Live state (`Synced` / `Pending offline (N)`) with manual delta-sync trigger and account status.
  * `Settings & Theme Controls`: Primary currency & Indian/international number grouping, Light (`Organic Paper`) / Dark (`Warm Organic Dark`) / System theme toggle, biometric lock, default privacy mode, and export/snapshot controls.

### 4.2 Locked Phase 1 Core Features
1. **Home Cockpit & `Fund Distribution Sheet`:**
   * Displays Net Worth & `Free` safe-to-spend hero focal card (tapping opens the `Fund Distribution Sheet` with the Proportional Liquidity Ribbon), **6-Month Cash Flow** paired bar chart featuring the **Current-Month Spotlight** (prior 5 months softly recessed, current month highlighted with full-saturation bars), Jar progress summary, and upcoming due bills/EMIs.
2. **`Activity` Stream & `Stats` Analytics:**
   * Searchable, filterable transaction stream paired with a dedicated **`Stats`** analytics view containing:
     * **Lively Category Doughnut:** Interactive category breakdown using the 5-color Lively Organic Data Palette.
     * **`Fixed vs. Flexible` (`Spending Flexibility`) Ratio Card:** Tracks fixed commitments vs. flexible discretionary spend via `categories.expense_nature` (`fixed | flexible`).
     * **`Top Merchants`:** Ranked merchant frequency and spend summary.
     * **`6-Month Cash Flow`:** Paired income vs. expense bar chart with Current-Month Spotlight.
3. **Store-Tagged Virtual Jars:**
   * Each virtual Jar is tagged to one or more underlying asset accounts (bank/cash wallets) without moving real money on-chain or between bank accounts, visualized with **Liquid-Fill Jar** meters.
   * **Drag-to-Reorder Priority Pausing:** Users rank Jars by priority; when a tagged wallet's Jar-adjusted `Free` balance drops below `0`, lower-priority Jars display a diagonal-hatched paused slice until funds recover.
   * **Atomic Auto Top-Up on Overspend:** Spending past a Jar's remaining allocation automatically pulls the deficit from the tagged wallet's `Free` balance in the same atomic transaction, preserving the Jar as a complete spend ledger showing `Saved`, `Topped Up`, `Total Spent`, and `Remaining`.
4. **Uniform `Wallet -> Accounts`, `custom_label` Pills & `Card Vault`:**
   * **Uniform Account Rows:** Inside `Wallet -> Accounts`, credit cards render as **uniform rows alongside Bank Accounts and Cash** (no bulky physical card graphics inside the accounts list), exposing Real Balance vs. Jar-adjusted `Free` balance.
   * **User-Defined `custom_label` Pills:** Every account supports a customizable label pill (e.g., `Primary`, `Savings`, `Loans`, `Daily`) via `accounts.custom_label`.
   * **Credit Card Liability & `Card Bill Reserve`:** Credit cards operate as `LIABILITY` accounts with cycle, statement, and due-date tracking. When a credit card swipe is funded by a Jar, FinVault automatically tags an equivalent `Card Bill Reserve` inside the designated bank wallet so bill-payment cash stays earmarked without double-counting the expense.
   * **Tactile `Card Vault` Sleeve & Client-Side AES-256-GCM Vault:** A tactile cardholder sleeve sits at the bottom of `Wallet -> Accounts`; tapping `Unlock` triggers hardware biometric verification to open the **Card Vault** storing all physical cards (`credit`, `debit`, `bank_info` via `vault_secrets.card_type`) rendered as `1.586:1` ISO cards. Credentials are encrypted client-side via AES-256-GCM, masked by default, revealed only post-biometric unlock, and auto-cleared from the clipboard after 45 seconds.
5. **Full-Screen Universal 5-Mode Quick Add (`+ Quick Add`):**
   * Supports 5 modes (`Expense`, `Income` with `Mark as Refund`, `Transfer` with Jar-tag migration prompt, `People` with `Split | Lend | Borrow | Settle`, and `EMI` with `Pay EMI | New EMI`).
   * **Focused 4-Field Front Screen:** Front entry keeps **only the 4 essential fields** (`Amount`, `Wallet`, `Category`, optional `Description` such as `"Chaya with a friend"`) plus custom numeric keypad for instant daily entry.
   * **Collapsible `Advanced` Drawer:** Houses `Jars` (with live Jar shortfall auto-top-up preview), `Splits`, `Trips`, `Dates`, `Receipts`, and `Convert-to-EMI` toggle.
   * **Inline `+ Create`:** Every entity picker (accounts, categories, Jars, contacts, bills/EMIs) supports inline creation without abandoning the Quick Add flow.
6. **Unified `Contacts` Directory & `Person Detail`:**
   * `People`: Chat-style bilateral ledger with **Bilateral IOU Center-Axis Bar** showing running net balance (`You Owe` / `Owed to You`), partial repayments, one-click contra-clearing, formal write-off, WhatsApp summary share, and a **sticky footer with a primary `+ Add Transaction` CTA directly alongside `Settle Up`** so users can log splits, lends, borrows, or direct transactions pre-linked to that contact.
   * `Businesses`: Merchant spend history consolidated with linked recurring bills and active EMIs.
   * `Trips / Group Buckets`: Any-payer group expense splits, simplified minimum-transfer settlement calculations, and optional Jar linkage for personal trip budgeting.
7. **Structured EMI Tracker:**
   * Dedicated `Wallet -> EMIs` sub-tab featuring the **Segmented EMI Payoff Track**, principal, remaining balance, installment progress, and due dates with 1-tap `Pay EMI` and full/partial `Prepay / Foreclose` workflows.
8. **Switchable Primary Currency & Number Formatting:**
   * Configured in Settings with `INR ₹` and Indian digit grouping (`1,00,000.00`) as default, switchable to `USD`, `EUR`, `GBP`, `AED`, and other ISO 4217 currencies using `BIGINT` minor units throughout.
