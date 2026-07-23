import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { chromium } from '@playwright/test';

const baseUrl = process.env.DWM_BASE_URL ?? 'http://127.0.0.1:5173/';
const outputDirectory = path.resolve('demo-output/runtime');
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 1050 },
  colorScheme: 'dark',
  acceptDownloads: true,
});
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

await page.goto(baseUrl);
await page.waitForTimeout(700);
await page.getByRole('button', { name: /Version storm/ }).click();
await page.getByText('54.8', { exact: true }).first().waitFor();

const downloadPromise = page.waitForEvent('download');
await page.getByRole('button', { name: 'Analysis JSON' }).click();
const download = await downloadPromise;
await download.saveAs(path.join(outputDirectory, 'interaction-analysis.json'));

await page.getByRole('button', { name: /Use light theme/ }).click();
await page.getByRole('button', { name: /Use dark theme/ }).click();
await page.evaluate(() => {
  globalThis.scrollTo(0, 0);
  const activeElement = globalThis.document.activeElement;
  if (activeElement && 'blur' in activeElement && typeof activeElement.blur === 'function') {
    activeElement.blur();
  }
});
await page.screenshot({
  path: path.join(outputDirectory, 'desktop-dark.png'),
  fullPage: true,
  animations: 'disabled',
});

const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  colorScheme: 'dark',
});
await mobile.goto(baseUrl);
await mobile.waitForTimeout(500);
await mobile.screenshot({
  path: path.join(outputDirectory, 'mobile-dark.png'),
  fullPage: true,
  animations: 'disabled',
});

const result = {
  risk: await page.getByText('54.8', { exact: true }).first().textContent(),
  download: download.suggestedFilename(),
  errors,
  mobileTitle: await mobile.locator('h1').textContent(),
};
process.stdout.write(`${JSON.stringify(result)}\n`);

await browser.close();

if (errors.length > 0) {
  process.exitCode = 1;
}
