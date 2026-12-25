// Deletes the last run's database, then starts the app.
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const file = process.env.DB_FILE;
mkdirSync(path.dirname(file), { recursive: true });
for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true });
await import('../../server.js');
