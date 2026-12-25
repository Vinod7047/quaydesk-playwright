// Small helpers for building the page.

// h('p', { class: 'hint' }, 'Hello') makes <p class="hint">Hello</p>.
// Text is always added as text, never as HTML, so user input cannot inject markup.
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'value') element.value = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

const LABELS = {
  active: 'Active', expired: 'Expired', on_hold: 'On hold', cancelled: 'Cancelled',
  awaiting_payment: 'Awaiting payment', in_review: 'In review', returned: 'Returned to you',
  approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn',
  new: 'New pass', renew: 'Renewal', cancel: 'Cancellation',
  general: 'General', restricted: 'Restricted',
};
export const label = (key) => LABELS[key] ?? key;
export const badge = (status) => h('span', { class: `badge ${status}`, 'data-testid': 'status' }, label(status));
export const credits = (amount) => `${amount} credits`;

export function formatDate(date) {
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function facts(entries) {
  return h('dl', { class: 'facts' }, entries.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value))));
}

// A labelled input with room for a hint and an error message.
export function field(name, text, control, hint) {
  control.id = name;
  control.setAttribute('aria-describedby', `${hint ? `${name}-hint ` : ''}${name}-error`);
  return h('div', { class: 'field' },
    h('label', { for: name }, text),
    hint && h('p', { class: 'hint', id: `${name}-hint` }, hint),
    control,
    h('p', { class: 'field-error', id: `${name}-error` }));
}

export function select(options, value, props = {}) {
  const element = h('select', props, options.map(([key, text]) => h('option', { value: key }, text)));
  element.value = value;
  return element;
}

export function showErrors(form, fields) {
  for (const error of form.querySelectorAll('.field-error')) error.textContent = '';
  for (const control of form.querySelectorAll('[aria-invalid]')) control.removeAttribute('aria-invalid');
  let first = null;
  for (const [name, message] of Object.entries(fields)) {
    const control = form.querySelector(`#${name}`);
    if (!control) continue;
    control.setAttribute('aria-invalid', 'true');
    form.querySelector(`#${name}-error`).textContent = message;
    first ??= control;
  }
  first?.focus();
}

export function notify(message) {
  document.querySelector('#notice').textContent = message;
}

export function alertBox(message) {
  return h('p', { class: 'alert', role: 'alert' }, message);
}

// Runs an action from a button: blocks double clicks and shows any error in the form.
export async function run(button, form, action) {
  form.querySelector(':scope > .alert')?.remove();
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    showErrors(form, error.fields ?? {});
    if (!Object.keys(error.fields ?? {}).length) form.prepend(alertBox(error.message));
  } finally {
    button.disabled = false;
  }
}

export function feeTable(lines, total) {
  return h('table', { class: 'fees' },
    h('caption', {}, 'Fees'),
    h('tbody', {}, lines.map((line) => h('tr', {}, h('th', { scope: 'row' }, line.label), h('td', {}, credits(line.amount))))),
    h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Total'), h('td', { 'data-testid': 'fee-total' }, credits(total)))));
}
