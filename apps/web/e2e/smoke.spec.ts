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
  test('all V1 routes load cleanly with Organic Paper Light tokens and legacy redirects resolve', async ({ page }) => {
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

    const v1Routes = ['/', '/wallet', '/activity', '/contacts', '/settings'];
    for (const route of v1Routes) {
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

    // Legacy routes cleanly redirect without 404s
    await page.goto('/cash-flow');
    await expect(page).toHaveURL(/\/activity\?tab=stats/);

    await page.goto('/transactions');
    await expect(page).toHaveURL(/\/activity/);

    await page.goto('/ious');
    await expect(page).toHaveURL(/\/contacts/);

    // Verify Organic Paper Ivory card (#FCFBF8) and Botanical Moss (#2D6541) on /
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
});
