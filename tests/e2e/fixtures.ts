import { expect, test as base } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

interface E2eFixtures {
  viteServer: ViteDevServer;
}

export const test = base.extend<E2eFixtures>({
  viteServer: [
    async ({ browserName }, useFixture) => {
      if (browserName !== 'chromium') {
        throw new Error(`Unsupported E2E browser: ${browserName}`);
      }
      const server = await createServer({
        logLevel: 'error',
        server: {
          host: '127.0.0.1',
          port: 43_938,
          strictPort: true,
        },
      });
      await server.listen();
      try {
        await useFixture(server);
      } finally {
        await server.close();
      }
    },
    { auto: true },
  ],
});

export { expect };
