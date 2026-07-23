import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const port = 43_939;
const baseUrl = `http://127.0.0.1:${port}`;
const assetDirectory = path.resolve('docs/assets');
await mkdir(assetDirectory, { recursive: true });

const server = await createServer({
  logLevel: 'error',
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
  },
});
const browser = await chromium.launch();

async function preparePage(viewport) {
  const page = await browser.newPage({ viewport, colorScheme: 'dark' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    globalThis.localStorage.setItem('dependency-weather-theme', 'dark');
  });
  await page.goto(baseUrl);
  await page.getByRole('button', { name: /Version storm/ }).click();
  await page.getByText('54.8', { exact: true }).first().waitFor();
  await page.addStyleTag({
    content:
      '.site-header { position: static !important; } .skip-link { display: none !important; }',
  });
  if (errors.length > 0) {
    throw new Error(`Demo page emitted errors: ${errors.join('; ')}`);
  }
  return page;
}

try {
  await server.listen();
  const desktop = await preparePage({ width: 1_500, height: 1_000 });
  await desktop.locator('.analyzer-grid').screenshot({
    path: path.join(assetDirectory, 'dependency-weather-map-desktop.png'),
    animations: 'disabled',
  });
  await desktop.close();

  const mobile = await preparePage({ width: 390, height: 844 });
  await mobile.locator('.analyzer-grid').screenshot({
    path: path.join(assetDirectory, 'dependency-weather-map-mobile.png'),
    animations: 'disabled',
  });
  await mobile.close();

  process.stdout.write(
    `Captured live version-storm UI at ${assetDirectory} with risk 54.8 and no page errors.\n`,
  );
} finally {
  await browser.close();
  await server.close();
}
