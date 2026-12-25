// Creates accounts and passes: the public demo data, and private data for each test.
import { hashPassword } from './db.js';
import { addDays, addMonths, today } from './rules.js';

export const DEMO_PASSWORD = 'demo-pass';

export function createUser(db, { id, username, password, name, role, orgIds = [] }) {
  db.run('INSERT INTO users (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)',
    id, username, hashPassword(password), name, role);
  for (const orgId of orgIds) db.run('INSERT INTO memberships (user_id, org_id) VALUES (?, ?)', id, orgId);
}

export function createOrg(db, { id, name, kind = 'company' }) {
  db.run('INSERT INTO organisations (id, name, kind) VALUES (?, ?, ?)', id, name, kind);
}

export function createPass(db, { orgId, holderName, documentNo, birthDate = '1990-04-12', zone = 'general',
  status = 'active', expiresInDays = 300, holdReason = null }) {
  const expiresOn = addDays(today(), expiresInDays);
  const { lastInsertRowid } = db.run(
    `INSERT INTO passes (org_id, holder_name, document_no, birth_date, zone, status, issued_on, expires_on, hold_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    orgId, holderName, documentNo, birthDate, zone, status, addMonths(expiresOn, -12), expiresOn, holdReason);
  return numberPass(db, lastInsertRowid);
}

export function numberPass(db, id) {
  const number = `QP-${String(id).padStart(5, '0')}`;
  db.run('UPDATE passes SET number = ? WHERE id = ?', number, id);
  return { id: Number(id), number };
}

export function seedDemoData(db) {
  if (db.one('SELECT id FROM users LIMIT 1')) return;
  db.transaction(() => {
    createOrg(db, { id: 'org-tern', name: 'Tern & Tide Logistics' });
    createOrg(db, { id: 'org-lantern', name: 'Lantern Crane Hire' });
    createOrg(db, { id: 'org-robin', name: 'Robin Calloway', kind: 'individual' });

    const password = DEMO_PASSWORD;
    createUser(db, { id: 'demo-company', username: 'company', password, name: 'Casey Tern', role: 'company', orgIds: ['org-tern'] });
    createUser(db, { id: 'demo-agent', username: 'agent', password, name: 'Alex Marlow', role: 'agent', orgIds: ['org-tern', 'org-lantern'] });
    createUser(db, { id: 'demo-individual', username: 'individual', password, name: 'Robin Calloway', role: 'individual', orgIds: ['org-robin'] });
    createUser(db, { id: 'demo-officer', username: 'officer', password, name: 'Officer Wren', role: 'officer' });

    const people = [
      ['Ada Fenwick', 320], ['Bram Oakes', 24], ['Cleo Hartnell', -6], ['Dev Marsh', 210],
      ['Esme Larkin', 48], ['Finn Abara', 150], ['Gita Rowe', 280, 'restricted'], ['Hugo Penn', 12, 'restricted'],
      ['Iris Vale', 95], ['Jonah Pike', -31], ['Kira Stroud', 260], ['Leo Quill', 175, 'general', 'on_hold'],
      ['Mina Thorne', 40, 'general', 'cancelled'],
    ];
    people.forEach(([holderName, expiresInDays, zone, status], i) => createPass(db, {
      orgId: 'org-tern', holderName, documentNo: `TT${100200 + i * 37}`, zone, status, expiresInDays,
      holdReason: status === 'on_hold' ? 'Extended leave' : null,
    }));
    createPass(db, { orgId: 'org-lantern', holderName: 'Nell Ashby', documentNo: 'LC200110', expiresInDays: 33 });
    createPass(db, { orgId: 'org-lantern', holderName: 'Omar Finch', documentNo: 'LC200111', expiresInDays: 190 });
    createPass(db, { orgId: 'org-robin', holderName: 'Robin Calloway', documentNo: 'RC300001', expiresInDays: 19 });
  });
}
