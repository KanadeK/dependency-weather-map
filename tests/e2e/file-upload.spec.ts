import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from './fixtures';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('analyzes a real lockfile locally, then applies fixture metadata', async ({ page }) => {
  await page.goto('/');

  const fileInputs = page.locator('input[type="file"]');
  await fileInputs
    .nth(0)
    .setInputFiles(path.join(projectRoot, 'examples', 'single-point', 'package-lock.json'));
  await expect(page.getByRole('status', { name: 'Workspace status' })).toContainText(
    'analyzed locally',
  );
  await expect(page.getByText('0%', { exact: true }).first()).toBeVisible();

  await fileInputs
    .nth(1)
    .setInputFiles(path.join(projectRoot, 'examples', 'single-point', 'metadata.json'));
  await expect(page.getByRole('status', { name: 'Workspace status' })).toContainText(
    'applied locally',
  );
  await expect(page.getByText('95%', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('40.6', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Breezy', { exact: true }).first()).toBeVisible();
});

test('surfaces invalid lockfile input as an accessible error', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: 'package-lock.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"lockfileVersion":'),
    });

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('as JSON');
  await expect(page.getByText('14.3', { exact: true }).first()).toBeVisible();
});
