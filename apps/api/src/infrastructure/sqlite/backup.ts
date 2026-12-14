import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

/**
 * Consistent online backup (`VACUUM INTO` is safe while the API is writing, WAL included).
 * Keeps the newest `keep` backups and deletes the rest. Returns the new file's path.
 */
export function backupDatabase(dbFile: string, dir: string, keep = 14, now = new Date()): string {
  mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const target = join(dir, `catetin-${stamp}.db`);
  const db = new DatabaseSync(dbFile);
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  const old = readdirSync(dir).filter((f) => /^catetin-.*\.db$/.test(f)).sort().reverse().slice(keep);
  for (const f of old) rmSync(join(dir, f), { force: true });
  return target;
}

export const sizeOf = (file: string) => statSync(file).size;
