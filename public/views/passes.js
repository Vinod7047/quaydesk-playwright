import { request } from '../api.js';
import { badge, facts, field, formatDate, h, label, notify, run, select } from '../ui.js';
import { go, render, session } from '../main.js';

const STATUSES = [['', 'All statuses'], ...['active', 'expired', 'on_hold', 'cancelled'].map((s) => [s, label(s)])];

export async function passListView() {
  // The filters live in the address, so a filtered list can be bookmarked or shared.
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const query = new URLSearchParams({ orgId: session.orgId, search: params.get('search') ?? '', status: params.get('status') ?? '' });
  const result = await request('GET', `/passes?${query}&page=${Number(params.get('page')) || 1}`);

  const search = h('input', { type: 'search', value: params.get('search') ?? '' });
  const status = select(STATUSES, params.get('status') ?? '');
  const filtered = search.value || status.value;
  const open = (page) => go(`/passes?${new URLSearchParams({ search: search.value, status: status.value, page })}`);

  const rows = result.items.map((pass) => h('tr', {},
    h('td', {}, h('a', { href: `#/passes/${pass.id}` }, pass.number)),
    h('td', {}, pass.holderName),
    h('td', {}, label(pass.zone)),
    h('td', {}, formatDate(pass.expiresOn)),
    h('td', {}, badge(pass.status))));

  return h('section', {},
    h('div', { class: 'title-row' }, h('h1', {}, 'Passes'), h('a', { class: 'button', href: '#/passes/new' }, 'Apply for a new pass')),
    h('form', {
      class: 'filters', role: 'search',
      onsubmit: (event) => { event.preventDefault(); open(1); },
    },
      field('search', 'Name or pass number', search),
      field('status', 'Status', status),
      h('button', { class: 'secondary' }, 'Search'),
      filtered && h('a', { href: '#/passes' }, 'Clear')),
    h('div', { class: 'title-row' },
      h('p', { 'data-testid': 'result-count' }, `${result.total} ${result.total === 1 ? 'pass' : 'passes'}`),
      h('a', { href: `/api/passes/export.csv?${query}`, download: 'passes.csv' }, 'Download CSV')),
    rows.length
      ? h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Passes table' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Pass number', 'Holder', 'Zone', 'Expires', 'Status'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, rows)))
      : h('p', { class: 'empty' }, filtered ? 'No passes match your search.' : 'No passes yet. Apply for your first one.'),
    result.pages > 1 && h('nav', { class: 'pager', 'aria-label': 'Pages' },
      h('button', { class: 'secondary', disabled: result.page === 1, onclick: () => open(result.page - 1) }, 'Previous'),
      h('span', {}, `Page ${result.page} of ${result.pages}`),
      h('button', { class: 'secondary', disabled: result.page === result.pages, onclick: () => open(result.page + 1) }, 'Next')));
}

export async function passView(id) {
  const pass = await request('GET', `/passes/${id}`);
  const officer = session.user.role === 'officer';
  const open = pass.openApplication;
  return h('section', {},
    h('p', {}, officer ? h('a', { href: '#/review' }, 'Back to review queue') : h('a', { href: '#/passes' }, 'Back to passes')),
    h('div', { class: 'title-row' }, h('h1', {}, pass.holderName), badge(pass.status)),
    facts([
      ['Pass number', pass.number], ['Document number', pass.documentNo], ['Zone', label(pass.zone)],
      ['Issued', formatDate(pass.issuedOn)], ['Expires', formatDate(pass.expiresOn)],
      ...(pass.holdReason ? [['Hold reason', pass.holdReason]] : []),
    ]),
    open && h('p', { class: 'info' }, 'There is an open application for this pass: ',
      h('a', { href: `#/applications/${open.id}` }, open.reference)),
    h('div', { class: 'actions' },
      pass.status === 'active' && h('a', { class: 'button secondary', href: `/api/passes/${id}/certificate.pdf`, download: `${pass.number}.pdf` }, 'Download certificate'),
      !officer && !open && pass.status !== 'cancelled' && [
        !pass.renewalBlocker && h('a', { class: 'button', href: `#/passes/${id}/renew` }, 'Renew'),
        h('a', { class: 'button secondary', href: `#/passes/${id}/cancel` }, 'Cancel pass'),
      ]),
    !officer && !open && pass.renewalBlocker && pass.status !== 'cancelled' && h('p', { class: 'hint' }, pass.renewalBlocker),
    !officer && !open && session.user.role !== 'individual' && holdPanel(pass));
}

function holdPanel(pass) {
  if (!['active', 'on_hold'].includes(pass.status)) return null;
  const onHold = pass.status === 'on_hold';
  const reason = h('input', { maxlength: '300' });
  const button = h('button', { class: 'secondary' }, onHold ? 'Release hold' : 'Place on hold');
  const form = h('form', {
    class: 'card',
    onsubmit: (event) => {
      event.preventDefault();
      run(button, form, async () => {
        await request('POST', `/passes/${pass.id}/${onHold ? 'release' : 'hold'}`, onHold ? {} : { reason: reason.value });
        await render();
        notify(onHold ? 'Hold released.' : 'Pass placed on hold.');
      });
    },
  },
    h('h2', {}, onHold ? 'Release the hold' : 'Place on hold'),
    h('p', {}, onHold ? 'The holder can use the gate again straight away.' : 'The holder cannot use the gate until you release the hold.'),
    !onHold && field('reason', 'Reason', reason),
    button);
  return form;
}
