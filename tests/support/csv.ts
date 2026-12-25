import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Reads a table from tests/data. Save it from Excel as CSV. Cells must not contain commas. */
export function readCsv(name: string): Record<string, string>[] {
  const [header, ...rows] = readFileSync(path.resolve('tests/data', name), 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  return rows.map((row) => {
    const cells = row.split(',');
    return Object.fromEntries(columns.map((column, i) => [column, cells[i]]));
  });
}
