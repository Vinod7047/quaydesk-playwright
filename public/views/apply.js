// The three application forms: new, renew and cancel.
import { request } from '../api.js';
import { badge, facts, feeTable, field, formatDate, h, label, run, select, showErrors } from '../ui.js';
import { go, session } from '../main.js';

const PERIODS = [['12', '12 months'], ['24', '24 months']];

const submit = async (body, orgId = session.orgId) => {
  const application = await request('POST', '/applications', { ...body, orgId });
  go(`/applications/${application.id}`);
};

const urgentBox = (props) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'urgent', ...props }), 'Urgent processing');

// Shows the fee for the current choices. The server always works out the amount.
function feePanel(data, orgId) {
  const element = h('div', {});
  let latest = 0;
  async function refresh() {
    const turn = ++latest;
    const quote = await request('POST', '/quote', { ...data, orgId });
    if (turn === latest) element.replaceChildren(feeTable(quote.lines, quote.total)); // Ignore slow, outdated replies.
  }
  return { element, refresh };
}

export async function newPassView() {
  const data = {
    service: 'new', holderName: session.user.role === 'individual' ? session.user.name : '',
    documentNo: '', birthDate: '', email: '', zone: 'general', months: '12', urgent: false, documents: {},
  };
  const page = h('section', {});
  const steps = [holderStep, documentsStep, reviewStep];
  const titles = ['Pass holder', 'Documents', 'Fees and review'];

  async function show(index) {
    const form = await steps[index]({ back: () => show(index - 1), next: () => show(index + 1) });
    page.replaceChildren(
      h('h1', {}, 'Apply for a new pass'),
      h('ol', { class: 'steps', 'aria-label': 'Progress' }, titles.map((title, i) =>
        h('li', { 'aria-current': i === index ? 'step' : null, class: i < index ? 'done' : '' }, title))),
      form);
  }

  // Asks the server to check the whole form, then shows only this step's problems.
  async function checkStep(form, names) {
    const { fields } = await request('POST', '/applications/check', { ...data, orgId: session.orgId });
    const relevant = Object.fromEntries(Object.entries(fields).filter(([name]) => names.includes(name)));
    showErrors(form, relevant);
    return Object.keys(relevant).length === 0;
  }

  function stepForm({ title, controls, names, back, next, action = 'Continue' }) {
    const button = h('button', {}, action);
    const form = h('form', {
      class: 'card', novalidate: true,
      onsubmit: (event) => {
        event.preventDefault();
        run(button, form, async () => { if (await checkStep(form, names)) await next(); });
      },
    },
      h('h2', {}, title), controls,
      h('div', { class: 'actions' }, back && h('button', { type: 'button', class: 'secondary', onclick: back }, 'Back'), button));
    return form;
  }

  const bind = (name, props = {}) => h('input', {
    ...props, value: data[name], oninput: (event) => { data[name] = event.target.value; },
  });

  function holderStep({ next }) {
    return stepForm({
      title: 'Pass holder', next, names: ['holderName', 'documentNo', 'birthDate', 'email', 'zone', 'months'],
      controls: [
        field('holderName', 'Full name', bind('holderName', { autocomplete: 'off' })),
        field('documentNo', 'Identity document number', bind('documentNo', { autocomplete: 'off' }), '2 capital letters and 6 digits, such as AB123456'),
        field('birthDate', 'Date of birth', bind('birthDate', { type: 'date' })),
        field('email', 'Email', bind('email', { type: 'email', autocomplete: 'off' })),
        field('zone', 'Zone', select([['general', 'General'], ['restricted', 'Restricted']], data.zone,
          { onchange: (event) => { data.zone = event.target.value; } }), 'Restricted covers fuel and chemical berths'),
        field('months', 'Length', select(PERIODS, data.months, { onchange: (event) => { data.months = event.target.value; } })),
      ],
    });
  }

  function documentsStep({ back, next }) {
    const upload = (kind, text) => {
      const chosen = h('p', { class: 'hint' }, data.documents[kind] ? `Chosen: ${data.documents[kind].name}` : '');
      return h('div', {}, field(kind, text, h('input', {
        type: 'file', accept: '.pdf,.png,.jpg,.jpeg',
        onchange: (event) => {
          const [file] = event.target.files;
          data.documents[kind] = file && { name: file.name, type: file.type, size: file.size };
          chosen.textContent = file ? `Chosen: ${file.name}` : '';
        },
      }), 'PDF, PNG or JPEG, up to 1 MB'), chosen);
    };
    if (data.zone !== 'restricted') delete data.documents.medical;
    return stepForm({
      title: 'Documents', back, next, names: ['photo', 'medical'],
      controls: [
        h('p', { class: 'info' }, 'This demo checks the file type and size only. Your files never leave your device.'),
        upload('photo', 'Photo'),
        data.zone === 'restricted' && upload('medical', 'Medical certificate'),
      ],
    });
  }

  async function reviewStep({ back }) {
    const fees = feePanel(data, session.orgId);
    await fees.refresh();
    return stepForm({
      title: 'Fees and review', back, names: [], action: 'Submit application', next: () => submit(data),
      controls: [
        facts([['Name', data.holderName], ['Document number', data.documentNo], ['Zone', label(data.zone)],
          ['Length', `${data.months} months`], ['Documents', Object.values(data.documents).filter(Boolean).map((d) => d.name).join(', ')]]),
        urgentBox({ checked: data.urgent, onchange: (event) => { data.urgent = event.target.checked; fees.refresh(); } }),
        fees.element,
      ],
    });
  }

  await show(0);
  return page;
}

export async function renewView(id) {
  const pass = await request('GET', `/passes/${id}`);
  const data = { service: 'renew', passId: pass.id, months: '12', urgent: false };
  const fees = feePanel(data, pass.orgId);
  await fees.refresh();
  const button = h('button', {}, 'Submit renewal');
  const form = h('form', {
    class: 'card', novalidate: true,
    onsubmit: (event) => { event.preventDefault(); run(button, form, () => submit(data, pass.orgId)); },
  },
    field('months', 'Length', select(PERIODS, data.months, { onchange: (event) => { data.months = event.target.value; fees.refresh(); } })),
    urgentBox({ onchange: (event) => { data.urgent = event.target.checked; fees.refresh(); } }),
    fees.element, button);
  return h('section', {}, h('h1', {}, 'Renew pass'), passSummary(pass), form);
}

export async function cancelView(id) {
  const pass = await request('GET', `/passes/${id}`);
  const reason = select([['', 'Choose a reason'], ...['Left the company', 'Pass lost or stolen', 'No longer needed'].map((r) => [r, r])], '');
  const button = h('button', { class: 'danger' }, 'Submit cancellation');
  const form = h('form', {
    class: 'card', novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      run(button, form, () => submit({ service: 'cancel', passId: pass.id, reason: reason.value }, pass.orgId));
    },
  },
    h('p', {}, 'Cancelling is free. A port officer checks the request, and an approved cancellation cannot be undone.'),
    field('reason', 'Reason', reason), button);
  return h('section', {}, h('h1', {}, 'Cancel pass'), passSummary(pass), form);
}

const passSummary = (pass) => facts([
  ['Holder', pass.holderName], ['Pass number', pass.number], ['Expires', formatDate(pass.expiresOn)], ['Status', badge(pass.status)],
]);
