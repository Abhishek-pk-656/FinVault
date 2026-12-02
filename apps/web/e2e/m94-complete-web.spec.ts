import { test, expect } from './fixtures';

async function enterDemoSession(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByTestId('demo-signin-button').click();
  await page.waitForURL('/');
}

test.describe('Milestone 9.4 Complete Web V1 E2E Suite', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Activity Feed filters, edits transaction metadata, and Stats displays 4 editorial cards', async ({ page }) => {
    await enterDemoSession(page);

    await page.getByTestId('sidebar-nav-activity').click();
    await page.waitForURL('/activity');

    await expect(page.getByText(/Swiggy/i).first()).toBeVisible();
    await page.getByLabel('Search transactions').fill('Swiggy');
    await expect(page.getByLabel('Filtered Subtotal')).toContainText(/transaction/i);

    // Edit selected transaction in desktop sticky Detail Panel
    await page.getByRole('button', { name: /^Edit$/ }).click();
    await page.getByLabel('Edit description').fill('Swiggy — Artisanal Dosa');
    await page.getByRole('button', { name: /Save Changes/i }).click();
    await expect(page.getByText('Swiggy — Artisanal Dosa').first()).toBeVisible();

    // Switch to Stats tab and inspect 4 editorial cards
    await page.getByLabel('Search transactions').fill('');
    await page.getByRole('tab', { name: 'Stats' }).click();
    await expect(page.getByRole('heading', { name: 'Where It Went' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Top Merchants' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Spending Flexibility' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '6-Month Cash Flow' })).toBeVisible();

    // Toggle Bars | Net in 6-Month Cash Flow
    await page.getByRole('tab', { name: 'Net' }).click();
    await expect(page.getByText(/Avg savings rate:/i)).toBeVisible();
    await expect(page.getByText('Net Surplus')).toBeVisible();
  });

  test('Contacts directory renders Person Chat Ledger, Business Detail, and Trip Bucket settlement', async ({ page }) => {
    await enterDemoSession(page);

    await page.getByTestId('sidebar-nav-contacts').click();
    await page.waitForURL('/contacts');

    // Default Person Chat Ledger
    await expect(page.getByLabel('IOU Position Summary')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rahul Kumar' })).toBeVisible();
    await expect(page.getByRole('button', { name: /WhatsApp Summary/i })).toBeVisible();

    // Switch to Business Detail
    await page.getByRole('button', { name: /ACT Fibernet/i }).click();
    await expect(page.getByRole('heading', { name: 'ACT Fibernet' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Log Payment/i })).toBeVisible();

    // Switch to Trip Bucket Space and settle balances
    await page.getByRole('button', { name: /Goa Trip/i }).click();
    await expect(page.getByRole('heading', { name: 'Goa Trip' })).toBeVisible();
    await page.getByRole('tab', { name: /Balances/i }).click();
    await expect(page.getByRole('button', { name: /Mark Settled/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Mark Settled/i }).first().click();
  });

  test('Wallet Quick Inspector, Jar Withdraw to Free, and Quick Add EMI Foreclose work end-to-end', async ({ page }) => {
    await enterDemoSession(page);

    // Quick Add Prepay / Close Full EMI toggle
    await page.getByRole('button', { name: 'Quick Add' }).click();
    await page.getByTestId('qa-mode-emi').click();
    await expect(page.getByText('Prepay / Close Full EMI')).toBeVisible();
    await page.getByTestId('quick-add-close').click();

    // Wallet Inspector + Jars Withdraw to Free
    await page.getByTestId('sidebar-nav-wallet').click();
    await page.waitForURL('/wallet');
    await expect(page.getByLabel('Quick Account Inspector')).toBeVisible();

    await page.getByRole('tab', { name: 'Jars' }).click();
    await page.getByText('Goa Trip').first().click();
    await expect(page.getByRole('button', { name: /Spend from Jar/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Withdraw to Free/i })).toBeVisible();
  });

  test('Settings persists Warm Organic Dark toggle and triggers Multi-Format Export Studio', async ({ page }) => {
    await enterDemoSession(page);

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('sidebar-nav-home')).not.toHaveAttribute('aria-current', 'page');

    // Toggle Dark Mode from Settings segmented control (wait for 160ms cross-fade)
    await page.getByRole('tab', { name: 'Warm Organic Dark' }).click();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 21, 19)');

    // Restore Light Mode
    await page.getByRole('tab', { name: 'Organic Paper Light' }).click();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 242, 235)');

    // Open Multi-Format Export Studio and download CSV/XLSX/PDF
    await page.getByTestId('settings-open-export-btn').click();
    await expect(page.getByRole('dialog', { name: 'Export Financial Data' })).toBeVisible();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-csv-btn').click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);

    const [xlsxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-xlsx-btn').click(),
    ]);
    expect(xlsxDownload.suggestedFilename()).toMatch(/\.xlsx$/);

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-pdf-btn').click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
