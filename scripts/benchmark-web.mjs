import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from '@playwright/test';
import { preview } from 'vite';

const port = 43_940;
const baseUrl = `http://127.0.0.1:${port}`;
const server = await preview({
  logLevel: 'error',
  preview: {
    host: '127.0.0.1',
    port,
    strictPort: true,
  },
});
const browser = await chromium.launch();

try {
  const page = await browser.newPage({
    viewport: { width: 1_440, height: 1_000 },
    colorScheme: 'dark',
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });

  const wallClockStart = performance.now();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const wallClockNavigationMs = performance.now() - wallClockStart;
  const browserMetrics = await page.evaluate(() => {
    const navigation = globalThis.performance.getEntriesByType('navigation')[0];
    const resources = globalThis.performance.getEntriesByType('resource');
    return {
      navigationDurationMs: navigation?.duration ?? null,
      resourceCount: resources.length,
    };
  });

  const transitionStart = performance.now();
  await page.getByRole('button', { name: /Version storm/ }).click();
  await page.getByText('54.8', { exact: true }).first().waitFor();
  const scenarioTransitionMs = performance.now() - transitionStart;

  process.stdout.write(
    `${JSON.stringify(
      {
        schemaVersion: '1.0',
        mode: 'vite-production-preview',
        viewport: '1440x1000',
        wallClockNavigationMs: Math.round(wallClockNavigationMs * 10) / 10,
        browserNavigationMs:
          browserMetrics.navigationDurationMs === null
            ? null
            : Math.round(browserMetrics.navigationDurationMs * 10) / 10,
        scenarioTransitionMs: Math.round(scenarioTransitionMs * 10) / 10,
        resourceCount: browserMetrics.resourceCount,
        pageErrors,
      },
      null,
      2,
    )}\n`,
  );

  if (pageErrors.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((resolve, reject) => {
    server.httpServer.close((error) => (error ? reject(error) : resolve()));
  });
}
