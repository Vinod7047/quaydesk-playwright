// The Express app. server.js runs it locally, and Vercel imports it from here.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './server/api.js';
import { openDatabase } from './server/db.js';
import { seedDemoData } from './server/seed.js';

const db = openDatabase(process.env.DB_FILE || ':memory:');
seedDemoData(db);

const app = express();
app.disable('x-powered-by');
app.use('/api', createApi(db, { testApi: process.env.TEST_API === '1' }));
app.use(express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), 'public')));

export default app;
