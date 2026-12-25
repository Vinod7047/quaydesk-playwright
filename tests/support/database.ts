import { DatabaseSync } from 'node:sqlite';
import { DB_FILE } from './environment';

/** Read-only SQL access, for checking what the app really saved. */
export class Database {
  private readonly sqlite = new DatabaseSync(DB_FILE, { readOnly: true });

  rows<Row>(sql: string, ...params: (string | number)[]): Row[] {
    // SQLite returns objects with no prototype. Copying them makes toEqual work as expected.
    return this.sqlite.prepare(sql).all(...params).map((row) => ({ ...row })) as Row[];
  }

  close() {
    this.sqlite.close();
  }
}
