import { expect, test } from './fixtures';

test('keeps browser analysis local and exposes keyboard navigation', async ({ page }) => {
  const externalRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname !== '127.0.0.1') externalRequests.push(request.url());
  });

  await page.goto('/');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Skip to analyzer' });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#analyzer$/);

  await page.getByRole('button', { name: /Single-point front/ }).click();
  await expect(page.getByText('40.6', { exact: true }).first()).toBeVisible();
  expect(externalRequests).toEqual([]);

  await expect(page.locator('svg[role="img"]')).toHaveAttribute(
    'aria-labelledby',
    'weather-map-title weather-map-description',
  );
  const unnamedButtons = await page
    .locator('button')
    .evaluateAll(
      (buttons) =>
        buttons.filter(
          (button) => !(button.textContent?.trim() || button.getAttribute('aria-label')),
        ).length,
    );
  expect(unnamedButtons).toBe(0);
});

test('preserves the full workflow at a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /Version storm/ }).click();

  await expect(page.getByText('54.8', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dependency weather' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Inspector' })).toBeVisible();

  const overflow = await page.evaluate(
    () =>
      globalThis.document.documentElement.scrollWidth -
      globalThis.document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const mapBox = await page.locator('.map-panel').boundingBox();
  const inspectorBox = await page.locator('.inspector-panel').boundingBox();
  if (!mapBox || !inspectorBox) throw new Error('Responsive analysis panels are missing.');
  expect(inspectorBox.y).toBeGreaterThan(mapBox.y);
  const columns = await page
    .locator('.analyzer-grid')
    .evaluate((element) => globalThis.getComputedStyle(element).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
});
