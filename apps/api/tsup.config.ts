import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts'],
  format: 'esm',
  target: 'node22',
  platform: 'node',
  clean: true,
  noExternal: ['@catetin/core'],
  // node:sqlite is a builtin; keep it external.
  external: ['node:sqlite'],
});
