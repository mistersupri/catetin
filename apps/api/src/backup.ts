import { backupDatabase, sizeOf } from './infrastructure/sqlite/backup.js';

const file = process.env.DATABASE_FILE ?? './catetin.db';
const dir = process.env.BACKUP_DIR ?? '/data/backups';
const keep = Number(process.env.BACKUP_KEEP ?? 14);
const out = backupDatabase(file, dir, keep);
console.log(`backup ok: ${out} (${(sizeOf(out) / 1024).toFixed(0)} KiB), keeping the newest ${keep}`);
