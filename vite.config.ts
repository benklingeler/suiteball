import { defineConfig } from 'vitest/config';
import manifest from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  build: { target: 'es2023', chunkSizeWarningLimit: 800 },
  plugins: [
    {
      name: 'version',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { name: 'version', content: manifest.version }, injectTo: 'head' },
      ],
    },
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
