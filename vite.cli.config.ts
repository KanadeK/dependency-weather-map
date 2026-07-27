import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const runtimeDependencies = ['graphology', 'semver', 'yaml', 'zod'];
const builtins = new Set([...builtinModules, ...builtinModules.map((name) => `node:${name}`)]);

export default defineConfig({
  build: {
    target: 'node22',
    outDir: 'dist-cli',
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    lib: {
      entry: {
        index: path.resolve(projectRoot, 'src/core/index.ts'),
        cli: path.resolve(projectRoot, 'src/cli/index.ts'),
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: (id) =>
        builtins.has(id) ||
        runtimeDependencies.some(
          (dependency) => id === dependency || id.startsWith(`${dependency}/`),
        ),
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
});
