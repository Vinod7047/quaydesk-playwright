import { request } from '../api.js';
import { badge, credits, facts, feeTable, field, formatDate, h, label, notify, run } from '../ui.js';
import { render, session } from '../main.js';

export async function applicationListView() {
  const applications = await request('GET', `/applications?orgId=${encodeURIComponent(session.orgId)}`);
  return h('section', {},
    h('h1', {}, 'Applications'),
    applications.length ? applicationTable(applications) : h('p', { class: 'empty' }, 'No applications yet.'));
}

export function applicationTable(applications) {
  return h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Applications table' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Reference', 'Service', 'Holder', 'Organisation', 'Submitted', 'Status'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, applications.map((a) => h('tr', {},
      h('td', {}, h('a', { href: `#/applications/${a.id}` }, a.reference)),
      h('td', {}, label(a.service)), h('td', {}, a.holderName), h('td', {}, a.orgName),
      h('td', {}, formatDate(a.createdAt)), h('td', {}, badge(a.status)))))));
}

export async function applicationView(id) {
  const application = await request('GET', `/applications/${id}`);
  const { details } = application;
  const officer = session.user.role === 'officer';
  return h('section', {},
    h('p', {}, officer ? h('a', { href: '#/review' }, 'Back to review queue') : h('a', { href: '#/applications' }, 'Back to applications')),
    h('div', { class: 'title-row' }, h('h1', {}, `Application ${application.reference}`), badge(application.status)),
    facts([
      ['Service', label(application.service)], ['Holder', application.holderName], ['Organisation', application.orgName],
      ...(details.zone ? [['Zone', label(details.zone)]] : []),
      ...(details.months ? [['Length', `${details.months} months`]] : []),
      ...(details.documents ? [['Documents', details.documents.join(', ')]] : []),
      ...(details.reason ? [['Reason', details.reason]] : []),
      ...(application.passId ? [['Pass', h('a', { href: `#/passes/${application.passId}` }, 'View pass')]] : []),
    ]),
    !officer && application.status === 'awaiting_payment' && paymentPanel(application),
    !officer && application.status === 'returned' && replyPanel(application),
    officer && application.status === 'in_review' && decisionPanel(application),
    details.feeLines.length > 0 && feeTable(details.feeLines, application.feeTotal),
    application.payments.length > 0 && h('div', {}, h('h2', {}, 'Payments'),
      h('ul', { 'aria-label': 'Payments' }, application.payments.map((p) =>
        h('li', {}, `${p.kind === 'charge' ? 'Paid' : 'Refunded'} ${credits(p.amount)}, card ending ${p.cardLast4}`)))),
    h('h2', {}, 'History'),
    h('ol', { class: 'history', 'aria-label': 'History' }, application.events.map((event) => h('li', {},
      h('strong', {}, event.action), ` by ${event.actor}`, event.note && h('p', {}, event.note)))));
}

function paymentPanel(application) {
  const frame = h('iframe', { title: 'Card payment', src: `/gateway.html?application=${application.id}&amount=${application.feeTotal}` });
  window.addEventListener('message', async function onMessage(event) {
    if (!frame.isConnected) return window.removeEventListener('message', onMessage);
    if (event.source !== frame.contentWindow || event.data !== 'payment-complete') return;
    window.removeEventListener('message', onMessage);
    await render();
    notify('Payment received. A port officer will review the application.');
  });
  const button = h('button', { type: 'button', class: 'secondary' }, 'Withdraw application');
  const panel = h('div', { class: 'card' }, frame, button);
  button.addEventListener('click', () => run(button, panel, async () => {
    await request('POST', `/applications/${application.id}/withdraw`);
    await render();
    notify('Application withdrawn.');
  }));
  return panel;
}

function replyPanel(application) {
  const note = h('textarea', { rows: '3', maxlength: '300' });
  const button = h('button', {}, 'Send back to officer');
  const form = h('form', {
    class: 'card', novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      run(button, form, async () => {
        await request('POST', `/applications/${application.id}/resubmit`, { note: note.value });
        await render();
        notify('Reply sent. The application is back in review.');
      });
    },
  },
    h('h2', {}, 'The officer needs more information'),
    h('p', {}, application.events.findLast((event) => event.action === 'Returned').note),
    field('note', 'Your reply', note), button);
  return form;
}

function decisionPanel(application) {
  const note = h('textarea', { rows: '3', maxlength: '300' });
  const form = h('form', { class: 'card', novalidate: true, onsubmit: (event) => event.preventDefault() });
  const decide = (decision, text, style) => {
    const button = h('button', { type: 'button', class: style }, text);
    button.addEventListener('click', () => run(button, form, async () => {
      await request('POST', `/applications/${application.id}/decision`, { decision, note: note.value });
      await render();
      notify('Decision saved.');
    }));
    return button;
  };
  form.append(h('h2', {}, 'Decision'),
    field('note', 'Note to applicant', note, 'Needed when you return or reject'),
    h('div', { class: 'actions' }, decide('approve', 'Approve', ''), decide('return', 'Return for information', 'secondary'), decide('reject', 'Reject', 'danger')));
  return form;
}
