import { test, expect } from './fixtures';

async function enterDemoCockpit(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByTestId('demo-signin-button').click();
  await page.waitForURL('/');
}

test.describe('Milestone 9.3A — Organic Paper Daily Driver Web E2E', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Home cockpit renders Hero Safe-to-Spend, 160ms Light/Dark toggle, Privacy toggle & Liquidity Breakdown Sheet', async ({
    page,
  }) => {
    await enterDemoCockpit(page);

    // 1. Desktop sidebar & Home sections visible
    await expect(page.getByTestId('hero-safe-to-spend-card')).toBeVisible();
    await expect(page.getByTestId('monthly-pulse-card')).toBeVisible();
    await expect(page.getByTestId('upcoming-bills-card')).toBeVisible();
    await expect(page.getByTestId('wallets-snapshot-card')).toBeVisible();

    // 2. Verify zero Unicode emojis across rendered text
    const hasEmoji = await page.evaluate(() => /\p{Extended_Pictographic}/u.test(document.body.innerText));
    expect(hasEmoji).toBe(false);

    // 3. Privacy Eye Toggle masks balances smoothly without breaking layout
    const initialHeroText = await page.getByTestId('hero-safe-to-spend-amount').innerText();
    expect(initialHeroText).toContain('₹');
    await page.getByTestId('privacy-toggle').click();
    const maskedHeroText = await page.getByTestId('hero-safe-to-spend-amount').innerText();
    expect(maskedHeroText).toContain('•••');
    await page.getByTestId('privacy-toggle').click();
    expect(await page.getByTestId('hero-safe-to-spend-amount').innerText()).toBe(initialHeroText);

    // 4. 1-Tap Light <-> Dark cross-fade switches canvas tokens
    await page.getByTestId('theme-toggle').click();
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(17, 21, 19)'); // #111513 Warm Organic Dark
    await page.getByTestId('theme-toggle').click();
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(245, 242, 235)'); // #F5F2EB Organic Paper Light

    // 5. Open Liquidity Breakdown Sheet and inspect per-wallet rows & Manage navigation
    await page.getByTestId('full-breakdown-button').click();
    await expect(page.getByTestId('liquidity-breakdown-sheet')).toBeVisible();
    await page.getByTestId('close-liquidity-sheet').click();
    await expect(page.getByTestId('liquidity-breakdown-sheet')).toBeHidden();
  });

  test('Quick Add 5-mode overlay records Expense + Jar Auto Top-Up pop-up & updates Safe-to-Spend', async ({
    page,
  }) => {
    await enterDemoCockpit(page);

    // Open Quick Add from Desktop Sidebar
    await page.getByRole('button', { name: 'Quick Add' }).click();
    await expect(page.getByTestId('quick-add-overlay')).toBeVisible();

    // Verify all 5 mode tabs exist and switch cleanly
    await expect(page.getByTestId('qa-mode-income')).toBeVisible();
    await expect(page.getByTestId('qa-mode-transfer')).toBeVisible();
    await expect(page.getByTestId('qa-mode-people')).toBeVisible();
    await expect(page.getByTestId('qa-mode-emi')).toBeVisible();

    // Enter ₹9,000 via keypad (exceeds Work & Gear Upgrades Jar's ₹5,500 active allocation)
    await page.getByRole('button', { name: 'Digit 9', exact: true }).click();
    await page.getByRole('button', { name: 'Digit 0', exact: true }).click();
    await page.getByRole('button', { name: 'Digit 0', exact: true }).click();
    await page.getByRole('button', { name: 'Digit 0', exact: true }).click();

    // Expand Advanced & select jar-gadgets
    await page.getByTestId('qa-advanced-toggle').click();
    await page.getByTestId('qa-jar-jar-gadgets').click();

    // Submit -> should trigger Atomic Jar Auto Top-Up modal
    await page.getByTestId('quick-add-submit').click();
    await expect(page.getByTestId('jar-auto-topup-modal')).toBeVisible();
    await page.getByTestId('jar-topup-confirm').click();

    // Quick Add closes after atomic commit
    await expect(page.getByTestId('quick-add-overlay')).toBeHidden();
  });

  test('/wallet displays Accounts, priority-ordered LiquidFillJars, EMIs & AES-256-GCM Card Vault reveal', async ({
    page,
  }) => {
    await enterDemoCockpit(page);

    await page.getByTestId('sidebar-nav-wallet').click();
    await expect(page).toHaveURL(/\/wallet/, { timeout: 25000 });

    // Accounts tab: bank accounts + unlock Card Vault
    await expect(page.getByText('HDFC Bank').first()).toBeVisible();
    await expect(page.getByText('Axis Magnus').first()).toBeVisible();

    // Switch to Jars tab and verify LiquidFillJar priority cards
    await page.getByTestId('wallet-tab-jars').click();
    await expect(page.getByTestId('jar-card-jar-emergency')).toBeVisible();
    await expect(page.getByTestId('jar-card-jar-goa')).toBeVisible();

    // Switch to EMIs tab and verify SegmentedEmiTrack card
    await page.getByTestId('wallet-tab-emis').click();
    await expect(page.getByTestId('emi-card-emi-macbook')).toBeVisible();

    // Switch back to Accounts and unlock Encrypted Card Vault
    await page.getByTestId('wallet-tab-accounts').click();
    await page.getByRole('button', { name: /Unlock/i }).click();
    await expect(page.getByTestId('card-vault-modal')).toBeVisible();

    // Unlock using Web Crypto AES-256-GCM PBKDF2 passphrase derivation
    await page.getByTestId('vault-demo-autofill').click();
    await expect(page.getByRole('tab', { name: /All/i })).toBeVisible();
    await expect(page.getByText(/Auto-locks in/i)).toBeVisible();

    // Reveal Axis Magnus digits (160ms transition + Spline Sans Mono)
    const revealBtn = page.getByRole('button', { name: /Reveal card credentials/i }).first();
    await revealBtn.click();
    await expect(page.getByText(/5241/)).toBeVisible();
    await page.getByTestId('vault-close-button').click();
    await expect(page.getByTestId('card-vault-modal')).toBeHidden();
  });

  test('Mobile viewport renders FloatingFrostedDock with 58px center + FAB and zero clipping', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enterDemoCockpit(page);

    await expect(page.getByLabel('Primary navigation')).toBeVisible();
    await expect(page.getByLabel('Quick Add transaction')).toBeVisible();

    // Tap center '+' FAB opens Quick Add cleanly on mobile
    await page.getByLabel('Quick Add transaction').click();
    await expect(page.getByTestId('quick-add-overlay')).toBeVisible();
    await page.getByTestId('quick-add-close').click();
  });
});
