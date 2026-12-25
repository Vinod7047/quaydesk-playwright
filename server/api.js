// All HTTP endpoints. Each one checks who is asking, checks the input, then reads or writes.
import express from 'express';
import { randomUUID } from 'node:crypto';
import { passwordMatches } from './db.js';
import { certificatePdf } from './pdf.js';
import { addMonths, displayStatus, feeLines, renewalBlocker, today, totalOf, validateApplication } from './rules.js';
import { createOrg, createPass, createUser, numberPass } from './seed.js';
import { endSession, readSession, startSession } from './session.js';

const PAGE_SIZE = 10;
const OPEN = "('awaiting_payment', 'in_review', 'returned')";
const CARDS = { 4242424242424242: 'accepted', 4000000000000002: 'declined' };

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function createApi(db, { testApi = false } = {}) {
  const api = express.Router();
  api.use(express.json({ limit: '50kb' }));
  api.use((req, res, next) => {
    req.body ??= {};
    next();
  });

  // ---------- Helpers ----------
  const now = () => new Date().toISOString();

  const addEvent = (applicationId, actor, action, note = null) =>
    db.run('INSERT INTO events (application_id, actor, action, note, created_at) VALUES (?, ?, ?, ?, ?)',
      applicationId, actor, action, note, now());

  const setStatus = (id, status) => db.run('UPDATE applications SET status = ? WHERE id = ?', status, id);

  function requireUser(req, res, next) {
    const user = db.one('SELECT id, username, name, role FROM users WHERE id = ?', readSession(req) ?? '');
    if (!user) throw new ApiError(401, 'Sign in to continue.');
    req.user = user;
    req.orgs = db.all(
      `SELECT o.id, o.name, o.kind FROM organisations o JOIN memberships m ON m.org_id = o.id
       WHERE m.user_id = ? ORDER BY o.name`, user.id);
    next();
  }

  function requireOfficer(req, res, next) {
    if (req.user.role !== 'officer') throw new ApiError(403, 'Only officers can do this.');
    next();
  }

  function requireApplicant(req, res, next) {
    if (req.user.role === 'officer') throw new ApiError(403, 'Officers cannot do this.');
    next();
  }

  // The organisation this request is about. Defaults to the user's first one.
  function orgFor(req, wanted) {
    const org = wanted ? req.orgs.find((o) => o.id === wanted) : req.orgs[0];
    if (!org) throw new ApiError(403, 'You cannot act for this organisation.');
    return org;
  }

  const canSee = (req, orgId) => req.user.role === 'officer' || req.orgs.some((o) => o.id === orgId);

  // Someone else's record gives the same 404 as a missing one, so nothing leaks.
  function findPass(req, id) {
    const pass = db.one('SELECT * FROM passes WHERE id = ?', Number(id));
    if (!pass || !canSee(req, pass.org_id)) throw new ApiError(404, 'Pass not found.');
    return pass;
  }

  function findApplication(req, id) {
    const application = db.one('SELECT * FROM applications WHERE id = ?', Number(id));
    if (!application || !canSee(req, application.org_id)) throw new ApiError(404, 'Application not found.');
    return application;
  }

  const openApplicationFor = (passId) =>
    db.one(`SELECT id, reference FROM applications WHERE pass_id = ? AND status IN ${OPEN}`, passId);

  function passView(pass) {
    const open = openApplicationFor(pass.id);
    return {
      id: pass.id, number: pass.number, holderName: pass.holder_name, documentNo: pass.document_no,
      birthDate: pass.birth_date, zone: pass.zone, status: displayStatus(pass), issuedOn: pass.issued_on,
      expiresOn: pass.expires_on, holdReason: pass.hold_reason, orgId: pass.org_id,
      openApplication: open ?? null,
      renewalBlocker: open ? `Application ${open.reference} is still open.` : renewalBlocker(pass),
    };
  }

  function applicationView(row) {
    const details = JSON.parse(row.details);
    return {
      id: row.id, reference: row.reference, service: row.service, status: row.status, orgId: row.org_id,
      orgName: db.one('SELECT name FROM organisations WHERE id = ?', row.org_id).name,
      passId: row.pass_id, holderName: details.holderName, details, feeTotal: row.fee_total, createdAt: row.created_at,
      payments: db.all('SELECT kind, amount, card_last4 AS cardLast4 FROM payments WHERE application_id = ? ORDER BY id', row.id),
      events: db.all('SELECT actor, action, note, created_at AS createdAt FROM events WHERE application_id = ? ORDER BY id', row.id),
    };
  }

  function requireStatus(application, status, message) {
    if (application.status !== status) throw new ApiError(409, message);
  }

  function requireNote(value, field, message) {
    const note = typeof value === 'string' ? value.trim() : '';
    if (!note || note.length > 300) throw new ApiError(422, 'Check the form.', { [field]: message });
    return note;
  }

  // ---------- Session ----------
  api.get('/health', (req, res) => res.json({ status: 'ok' }));

  api.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = db.one('SELECT * FROM users WHERE username = ?', String(username ?? ''));
    if (!user || !passwordMatches(String(password ?? ''), user.password)) {
      throw new ApiError(401, 'The username or password is wrong.');
    }
    startSession(res, user.id);
    res.json({ name: user.name, role: user.role });
  });

  api.post('/logout', (req, res) => {
    endSession(res);
    res.status(204).end();
  });

  // Lets each test create its own account. Off unless the server is started for testing.
  if (testApi) api.post('/test/accounts', (req, res) => res.status(201).json(createTestAccount(db, req.body)));

  api.use(requireUser);

  api.get('/me', (req, res) => res.json({ name: req.user.name, role: req.user.role, orgs: req.orgs }));

  // ---------- Passes ----------
  function searchPasses(req) {
    const org = orgFor(req, req.query.orgId);
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? '');
    return db.all('SELECT * FROM passes WHERE org_id = ? ORDER BY holder_name, id', org.id)
      .filter((p) => !search || p.holder_name.toLowerCase().includes(search) || p.number.toLowerCase().includes(search))
      .filter((p) => !status || displayStatus(p) === status);
  }

  api.get('/passes', requireApplicant, (req, res) => {
    const found = searchPasses(req);
    const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(req.query.page)) || 1));
    res.json({ total: found.length, page, pages, items: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(passView) });
  });

  api.get('/passes/export.csv', requireApplicant, (req, res) => {
    // A leading quote mark stops spreadsheets from running a cell as a formula.
    const cell = (value) => `"${String(value).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const rows = searchPasses(req).map((p) => [p.number, p.holder_name, p.zone, displayStatus(p), p.expires_on]);
    const csv = [['Pass number', 'Holder', 'Zone', 'Status', 'Expires'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    res.attachment('passes.csv').send(csv);
  });

  api.get('/passes/:id', (req, res) => res.json(passView(findPass(req, req.params.id))));

  api.get('/passes/:id/certificate.pdf', (req, res) => {
    const pass = findPass(req, req.params.id);
    if (displayStatus(pass) !== 'active') throw new ApiError(409, 'Only an active pass has a certificate.');
    res.attachment(`${pass.number}.pdf`).send(certificatePdf([
      'Port Aldermoor access pass', `Pass number: ${pass.number}`, `Holder: ${pass.holder_name}`,
      `Zone: ${pass.zone}`, `Valid until: ${pass.expires_on}`, 'Sample document. Port Aldermoor is fictional.',
    ]));
  });

  api.post('/passes/:id/hold', requireApplicant, (req, res) => {
    const pass = findPass(req, req.params.id);
    if (req.user.role === 'individual') throw new ApiError(403, 'Only employers and agents can place a hold.');
    if (displayStatus(pass) !== 'active') throw new ApiError(409, 'Only an active pass can be put on hold.');
    if (openApplicationFor(pass.id)) throw new ApiError(409, 'This pass has an open application.');
    const reason = requireNote(req.body.reason, 'reason', 'Enter a reason.');
    db.run("UPDATE passes SET status = 'on_hold', hold_reason = ? WHERE id = ?", reason, pass.id);
    res.json(passView(findPass(req, pass.id)));
  });

  api.post('/passes/:id/release', requireApplicant, (req, res) => {
    const pass = findPass(req, req.params.id);
    if (pass.status !== 'on_hold') throw new ApiError(409, 'This pass is not on hold.');
    db.run("UPDATE passes SET status = 'active', hold_reason = NULL WHERE id = ?", pass.id);
    res.json(passView(findPass(req, pass.id)));
  });

  // ---------- Applications ----------
  // Turns raw input into a checked application with its fee. Used by the quote and by submit.
  function prepare(req) {
    const { service } = req.body;
    if (!['new', 'renew', 'cancel'].includes(service)) throw new ApiError(400, 'Unknown service.');
    const org = orgFor(req, req.body.orgId);
    const input = { ...req.body, months: Number(req.body.months), urgent: req.body.urgent === true };
    let pass = null;
    if (service !== 'new') {
      pass = findPass(req, input.passId);
      if (pass.org_id !== org.id) throw new ApiError(404, 'Pass not found.');
      const view = passView(pass);
      if (view.openApplication) throw new ApiError(409, `Application ${view.openApplication.reference} is still open.`);
      if (service === 'renew' && view.renewalBlocker) throw new ApiError(409, view.renewalBlocker);
      if (service === 'cancel' && pass.status === 'cancelled') throw new ApiError(409, 'This pass is already cancelled.');
    }
    const fees = () => feeLines({
      service, zone: pass?.zone ?? input.zone, months: input.months, urgent: input.urgent,
      viaAgent: req.user.role === 'agent', expiresOn: pass?.expires_on,
    });
    return { org, input, pass, fees };
  }

  api.post('/quote', requireApplicant, (req, res) => {
    const { fees, input } = prepare(req);
    if (input.service !== 'cancel' && ![12, 24].includes(input.months)) {
      throw new ApiError(422, 'Check the form.', { months: 'Choose 12 or 24 months.' });
    }
    const lines = fees();
    res.json({ lines, total: totalOf(lines) });
  });

  function problemsWith(req, input) {
    const errors = validateApplication(input);
    if (input.service === 'new' && req.user.role === 'individual' && input.holderName?.trim() !== req.user.name) {
      errors.holderName = 'You can only apply for yourself.';
    }
    return errors;
  }

  // The form calls this at each step, so the rules live in one place: the server.
  api.post('/applications/check', requireApplicant, (req, res) =>
    res.json({ fields: problemsWith(req, prepare(req).input) }));

  api.post('/applications', requireApplicant, (req, res) => {
    const { org, input, pass, fees } = prepare(req);
    const errors = problemsWith(req, input);
    if (Object.keys(errors).length) throw new ApiError(422, 'Check the form.', errors);

    if (input.service === 'new') {
      const documentNo = input.documentNo;
      const clash = db.one("SELECT id FROM passes WHERE org_id = ? AND document_no = ? AND status <> 'cancelled'", org.id, documentNo)
        ?? db.one(`SELECT id FROM applications WHERE org_id = ? AND service = 'new' AND status IN ${OPEN}
                   AND json_extract(details, '$.documentNo') = ?`, org.id, documentNo);
      if (clash) throw new ApiError(409, 'This person already has a pass or an open application.');
    }

    const lines = fees();
    const total = totalOf(lines);
    const details = {
      holderName: pass?.holder_name ?? input.holderName.trim(),
      ...(input.service === 'new' && {
        documentNo: input.documentNo, birthDate: input.birthDate, email: input.email, zone: input.zone,
        documents: Object.values(input.documents).filter(Boolean).map((d) => String(d.name).slice(0, 120)),
      }),
      ...(input.service === 'cancel' ? { reason: String(input.reason).slice(0, 300) } : { months: input.months, urgent: input.urgent }),
      feeLines: lines,
    };

    const id = db.transaction(() => {
      const status = total > 0 ? 'awaiting_payment' : 'in_review';
      const { lastInsertRowid } = db.run(
        `INSERT INTO applications (org_id, created_by, service, pass_id, status, details, fee_total, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        org.id, req.user.id, input.service, pass?.id ?? null, status, JSON.stringify(details), total, now());
      const reference = `QA-${String(lastInsertRowid).padStart(5, '0')}`;
      db.run('UPDATE applications SET reference = ? WHERE id = ?', reference, lastInsertRowid);
      addEvent(lastInsertRowid, req.user.name, 'Submitted');
      return lastInsertRowid;
    });
    res.status(201).json(applicationView(findApplication(req, id)));
  });

  api.get('/applications', requireApplicant, (req, res) => {
    const org = orgFor(req, req.query.orgId);
    res.json(db.all('SELECT * FROM applications WHERE org_id = ? ORDER BY id DESC LIMIT 50', org.id).map(applicationView));
  });

  api.get('/applications/:id', (req, res) => res.json(applicationView(findApplication(req, req.params.id))));

  api.post('/applications/:id/pay', requireApplicant, (req, res) => {
    const application = findApplication(req, req.params.id);
    requireStatus(application, 'awaiting_payment', 'This application is not waiting for payment.');
    const card = String(req.body.card ?? '').replaceAll(' ', '');
    const outcome = CARDS[card];
    if (!outcome) throw new ApiError(422, 'Use one of the demo cards.', { card: 'Use one of the demo cards.' });
    if (outcome === 'declined') throw new ApiError(402, 'The card was declined. Try another card.');
    db.transaction(() => {
      db.run("INSERT INTO payments (application_id, kind, amount, card_last4, created_at) VALUES (?, 'charge', ?, ?, ?)",
        application.id, application.fee_total, card.slice(-4), now());
      setStatus(application.id, 'in_review');
      addEvent(application.id, req.user.name, 'Paid');
    });
    res.json(applicationView(findApplication(req, application.id)));
  });

  api.post('/applications/:id/withdraw', requireApplicant, (req, res) => {
    const application = findApplication(req, req.params.id);
    requireStatus(application, 'awaiting_payment', 'Only an unpaid application can be withdrawn.');
    setStatus(application.id, 'withdrawn');
    addEvent(application.id, req.user.name, 'Withdrawn');
    res.json(applicationView(findApplication(req, application.id)));
  });

  api.post('/applications/:id/resubmit', requireApplicant, (req, res) => {
    const application = findApplication(req, req.params.id);
    requireStatus(application, 'returned', 'This application was not returned to you.');
    const note = requireNote(req.body.note, 'note', 'Enter a reply for the officer.');
    setStatus(application.id, 'in_review');
    addEvent(application.id, req.user.name, 'Resubmitted', note);
    res.json(applicationView(findApplication(req, application.id)));
  });

  // ---------- Officer review ----------
  api.get('/review', requireOfficer, (req, res) =>
    res.json(db.all("SELECT * FROM applications WHERE status = 'in_review' ORDER BY id").map(applicationView)));

  api.post('/applications/:id/decision', requireOfficer, (req, res) => {
    const application = findApplication(req, req.params.id);
    requireStatus(application, 'in_review', 'This application is not in review.');
    const { decision } = req.body;
    if (!['approve', 'reject', 'return'].includes(decision)) throw new ApiError(400, 'Unknown decision.');
    const note = decision === 'approve' ? null : requireNote(req.body.note, 'note', 'Tell the applicant why.');

    db.transaction(() => {
      if (decision === 'approve') approve(application);
      if (decision === 'reject') refund(application);
      setStatus(application.id, { approve: 'approved', reject: 'rejected', return: 'returned' }[decision]);
      addEvent(application.id, req.user.name, { approve: 'Approved', reject: 'Rejected', return: 'Returned' }[decision], note);
    });
    res.json(applicationView(findApplication(req, application.id)));
  });

  function approve(application) {
    const details = JSON.parse(application.details);
    if (application.service === 'new') {
      const { lastInsertRowid } = db.run(
        `INSERT INTO passes (org_id, holder_name, document_no, birth_date, zone, status, issued_on, expires_on)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        application.org_id, details.holderName, details.documentNo, details.birthDate, details.zone,
        today(), addMonths(today(), details.months));
      numberPass(db, lastInsertRowid);
      db.run('UPDATE applications SET pass_id = ? WHERE id = ?', lastInsertRowid, application.id);
    }
    if (application.service === 'renew') {
      const pass = db.one('SELECT expires_on FROM passes WHERE id = ?', application.pass_id);
      // Renewing early keeps the remaining days. Renewing late starts from today.
      const start = pass.expires_on > today() ? pass.expires_on : today();
      db.run('UPDATE passes SET expires_on = ? WHERE id = ?', addMonths(start, details.months), application.pass_id);
    }
    if (application.service === 'cancel') {
      db.run("UPDATE passes SET status = 'cancelled', hold_reason = NULL WHERE id = ?", application.pass_id);
    }
  }

  function refund(application) {
    const charge = db.one("SELECT * FROM payments WHERE application_id = ? AND kind = 'charge'", application.id);
    if (!charge) return;
    db.run("INSERT INTO payments (application_id, kind, amount, card_last4, created_at) VALUES (?, 'refund', ?, ?, ?)",
      application.id, charge.amount, charge.card_last4, now());
  }

  // ---------- Errors ----------
  api.use((req, res) => res.status(404).json({ message: 'Not found.' }));
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    const message = error instanceof ApiError ? error.message : status < 500 ? 'The request is not valid.' : 'Something went wrong.';
    res.status(status).json({ message, fields: error.fields });
  });
  return api;
}

function createTestAccount(db, { role = 'company', orgCount = 1, passes = [] }) {
  return db.transaction(() => {
    const key = randomUUID().slice(0, 8);
    const account = { username: `${role}-${key}`, password: `pw-${key}`, name: `Test ${role} ${key}`, role, orgs: [], passes: [] };
    if (role !== 'officer') {
      for (let i = 1; i <= (role === 'agent' ? orgCount : 1); i++) {
        const org = { id: `org-${key}-${i}`, name: role === 'individual' ? account.name : `Test Org ${key} ${i}` };
        createOrg(db, { ...org, kind: role === 'individual' ? 'individual' : 'company' });
        account.orgs.push(org);
      }
    }
    createUser(db, { ...account, id: `user-${key}`, orgIds: account.orgs.map((org) => org.id) });
    account.passes = passes.map((pass, i) => ({
      ...createPass(db, { documentNo: `TS${String(100000 + i)}`, ...pass, orgId: account.orgs[pass.orgIndex ?? 0].id }),
      holderName: pass.holderName,
    }));
    return account;
  });
}
