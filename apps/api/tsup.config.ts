import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts', 'src/backup.ts'],
  format: 'esm',
  target: 'node22',
  platform: 'node',
  clean: true,
  noExternal: [/.*/],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  // node:sqlite is a builtin; keep it external.
  external: ['node:sqlite'],
});
