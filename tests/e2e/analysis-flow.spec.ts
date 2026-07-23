import { readFile } from 'node:fs/promises';

import { expect, test } from './fixtures';

test('changes scenario, map state, and inspector evidence', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.getByText('14.3', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Clear', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: /Version storm/ }).click();
  await expect(page.getByText('54.8', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Rain', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'storm-control' })).toBeVisible();

  const adapterNode = page.getByRole('button', {
    name: /dwm-adapter, Rain, exposure risk/,
  });
  await adapterNode.focus();
  await adapterNode.press('Enter');
  await expect(page.getByRole('heading', { name: 'dwm-adapter' })).toBeVisible();
  await expect(page.locator('.map-link-selected')).not.toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('downloads analysis-backed SBOM and upgrade-plan exports', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Version storm/ }).click();

  const sbomDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CycloneDX SBOM' }).click();
  const sbom = await sbomDownload;
  const sbomPath = await sbom.path();
  expect(sbom.suggestedFilename()).toBe('pnpm-lock-sbom.cdx.json');
  expect(sbomPath).not.toBeNull();
  const sbomJson = JSON.parse(await readFile(sbomPath, 'utf8')) as {
    bomFormat: string;
    specVersion: string;
    components: unknown[];
  };
  expect(sbomJson).toMatchObject({ bomFormat: 'CycloneDX', specVersion: '1.6' });
  expect(sbomJson.components).toHaveLength(7);

  const planDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Upgrade plan' }).click();
  const plan = await planDownload;
  const planPath = await plan.path();
  expect(plan.suggestedFilename()).toBe('pnpm-lock-upgrade-plan.json');
  expect(planPath).not.toBeNull();
  const planJson = JSON.parse(await readFile(planPath, 'utf8')) as {
    summary: { actionCount: number; majorUpgradeCount: number };
    items: Array<{ changeType: string }>;
  };
  expect(planJson.summary).toEqual({
    actionCount: 7,
    majorUpgradeCount: 5,
    metadataGapCount: 0,
  });
  expect(planJson.items.filter((item) => item.changeType === 'major')).toHaveLength(5);
});
