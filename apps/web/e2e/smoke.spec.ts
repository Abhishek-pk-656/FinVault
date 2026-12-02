import fs from 'node:fs';
import { test, expect } from './fixtures';
import { AUTH_FILE } from '../playwright.config';

function hasAuthenticatedStorageState(): boolean {
  if (!fs.existsSync(AUTH_FILE)) return false;
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')) as {
      cookies?: Array<{ name?: string; value?: string }>;
    };
    return Boolean(
      parsed.cookies?.some(
        (c) => (c.name?.includes('-auth-token') || c.name === 'finvault-demo') && Boolean(c.value)
      )
    );
  } catch {
    return false;
  }
}

test.describe('Unauthenticated Login Gate', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('/login renders cleanly with Organic Paper Light tokens, Google OAuth CTA, and zero errors', async ({ page }) => {
    const faviconRes = await page.request.get('/favicon.ico');
    expect(faviconRes.status()).toBe(200);

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'FinVault' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
    await expect(page.getByText(/Offline-first SQLite/i)).toBeVisible();

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(245, 242, 235)'); // #F5F2EB Organic Paper Light Canvas
  });
});

test.describe('Authenticated FinVault Cockpit Regression', () => {
  test('all cockpit routes load cleanly with Organic Paper Light tokens', async ({ page }) => {
    test.setTimeout(90_000);
    const useDemo = !hasAuthenticatedStorageState();
    if (useDemo) {
      await page.goto('/login');
      await page.getByTestId('demo-signin-button').click();
      await page.waitForURL('/');
    }

    const supabase5xx: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('supabase.co') && res.status() >= 500) {
        supabase5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    const routes = ['/', '/wallet', '/cash-flow', '/transactions', '/ious'];
    for (const route of routes) {
      await page.goto(route);
      await expect(page).not.toHaveURL(/\/login/);

      // Check #F5F2EB Organic Paper background and #18211C Deep Forest Charcoal ink on body
      const bodyStyles = await page.evaluate(() => {
        const s = getComputedStyle(document.body);
        return { bg: s.backgroundColor, color: s.color };
      });
      expect(bodyStyles.bg).toBe('rgb(245, 242, 235)');
      expect(bodyStyles.color).toBe('rgb(24, 33, 28)');
    }

    // Verify Organic Paper Ivory card (#FCFBF8), Soft Sage (#E3ECE0), and Botanical Moss (#2D6541) on /
    await page.goto('/');
    const tokensPresent = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll<HTMLElement>('*'));
      let hasIvoryCard = false;
      let hasBotanicalMoss = false;

      for (const el of elements) {
        const s = getComputedStyle(el);
        if (s.backgroundColor === 'rgb(252, 251, 248)') hasIvoryCard = true;
        if (
          s.backgroundColor === 'rgb(45, 101, 65)' ||
          s.color === 'rgb(45, 101, 65)'
        ) {
          hasBotanicalMoss = true;
        }
      }
      return { hasIvoryCard, hasBotanicalMoss };
    });

    expect(tokensPresent.hasIvoryCard, 'Missing #FCFBF8 Tactile Ivory surface').toBe(true);
    expect(tokensPresent.hasBotanicalMoss, 'Missing #2D6541 Botanical Moss accent').toBe(true);
    expect(supabase5xx).toEqual([]);
  });

  test('/transactions displays real-time BalanceBadge validation and rejects unbalanced entries', async ({ page }) => {
    const useDemo = !hasAuthenticatedStorageState();
    if (useDemo) {
      await page.goto('/login');
      await page.getByTestId('demo-signin-button').click();
      await page.waitForURL('/');
    }

    await page.goto('/transactions');
    await expect(page.getByRole('heading', { name: 'New Multi-Split Transaction' })).toBeVisible();

    const badge = page.getByRole('status');
    const submitButton = page.getByRole('button', { name: /Post Transaction/i });
    const descriptionInput = page.getByPlaceholder(/Dinner & Grocery Split/i);
    const amountInputs = page.locator('input[inputmode="decimal"]');

    await expect(amountInputs).toHaveCount(2);
    await expect(badge).toContainText('Balanced');
    await expect(submitButton).toBeDisabled();

    await descriptionInput.fill('Playwright Double-Entry Verification');

    // Enter debit leg of ₹100.00 while credit remains ₹0.00 -> unbalanced
    await amountInputs.nth(0).fill('100.00');
    await expect(badge).toContainText('Difference: ₹100.00');
    await expect(badge).toHaveAttribute('aria-label', /Ledger Imbalance/i);
    await expect(submitButton).toBeDisabled();

    // Enter partial credit leg of ₹40.00 -> still unbalanced (₹60.00 difference)
    await amountInputs.nth(1).fill('40.00');
    await expect(badge).toContainText('Difference: ₹60.00');
    await expect(submitButton).toBeDisabled();

    // Balance both legs (₹100.00 debit == ₹100.00 credit) -> Balanced & submittable
    await amountInputs.nth(1).fill('100.00');
    await expect(badge).toContainText('Balanced');
    await expect(badge).toHaveAttribute('aria-label', 'Ledger Balanced');
    await expect(submitButton).toBeEnabled();
  });
});
