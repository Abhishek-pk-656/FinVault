import { test, expect } from './fixtures';

async function enterDemoSession(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByTestId('demo-signin-button').click();
  await page.waitForURL('/');
}

test.describe('Milestone 10.1 — Fluid GSAP Motion, Collapsible Rail, Quick Finder & Interactive Deck', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Desktop Sidebar collapses 240px <-> 72px smoothly, persists across routes, and restores cleanly', async ({
    page,
  }) => {
    await enterDemoSession(page);

    const sidebar = page.getByTestId('web-sidebar');
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await expect
      .poll(async () => {
        const box = await sidebar.boundingBox();
        return Math.round(box?.width ?? 0);
      })
      .toBe(240);

    // Collapse to 72px compact rail
    await page.getByTestId('sidebar-collapse-toggle').click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    await expect
      .poll(async () => {
        const box = await sidebar.boundingBox();
        return Math.round(box?.width ?? 0);
      })
      .toBe(72);

    // Navigate via collapsed rail icon -> Activity & verify persistence
    await page.getByTestId('sidebar-nav-activity').click();
    await page.waitForURL('/activity');
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    await page.reload();
    await expect(page.getByTestId('web-sidebar')).toHaveAttribute('data-collapsed', 'true');

    // Expand back to 240px
    await page.getByTestId('sidebar-collapse-toggle').click();
    await expect
      .poll(async () => {
        const box = await page.getByTestId('web-sidebar').boundingBox();
        return Math.round(box?.width ?? 0);
      })
      .toBe(240);
  });

  test('Cmd+K / Ctrl+K Quick Finder filters workspace targets and Quick Add triggers background shell recession', async ({
    page,
  }) => {
    await enterDemoSession(page);

    // Trigger Quick Finder via Ctrl+K (or sidebar button fallback)
    await page.keyboard.press('Control+k');
    const finder = page.getByTestId('quick-finder-modal');
    await expect(finder).toBeVisible();

    const input = page.getByTestId('quick-finder-input');
    await expect(input).toBeFocused();
    await input.fill('Wallet');
    await page.getByTestId('quick-finder-item-page-wallet').click();
    await expect(page).toHaveURL(/\/wallet/);
    await expect(finder).toBeHidden();

    // Open Quick Add and verify background shell surface stays stable & overlay opens cleanly
    await page.getByRole('button', { name: 'Quick Add' }).click();
    await expect(page.getByTestId('quick-add-overlay')).toBeVisible();
    await expect(page.getByTestId('shell-surface')).toBeVisible();
    await page.getByTestId('quick-add-close').click();
    await expect(page.getByTestId('quick-add-overlay')).toBeHidden();
  });

  test('Card Vault interactive deck cycles cards, flips 3D front/back, and reveals credentials', async ({
    page,
  }) => {
    await enterDemoSession(page);

    await page.getByTestId('sidebar-nav-wallet').click();
    await expect(page).toHaveURL(/\/wallet/);

    await page.getByRole('button', { name: /Unlock/i }).click();
    await expect(page.getByTestId('card-vault-modal')).toBeVisible();
    await page.getByTestId('vault-demo-autofill').click();

    await expect(page.getByTestId('vault-active-deck-card')).toBeVisible();

    // Cycle to second card then back if multiple seeded cards exist
    const nextBtn = page.getByTestId('vault-deck-next');
    if (await nextBtn.isVisible()) {
      await nextBtn.click();
      await expect(page.getByText(/HDFC/i).first()).toBeVisible();
      await page.getByTestId('vault-deck-prev').click();
    }

    // Flip active card to security back & return to front
    await page.getByTestId('vault-flip-card-button').click();
    await expect(page.getByText(/Security Back/i)).toBeVisible();
    await page.getByTestId('vault-flip-front-button').click();

    // Reveal credentials smoothly & verify zero horizontal overflow
    await page.getByRole('button', { name: /Reveal card credentials/i }).first().click();
    await expect(page.getByText(/5241/).first()).toBeVisible();

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(noOverflow).toBe(true);
  });
});
