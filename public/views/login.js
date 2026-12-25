import { request } from '../api.js';
import { field, h, run } from '../ui.js';

const DEMO_ACCOUNTS = [
  ['company', 'Employer', 'Manages passes for its own staff'],
  ['agent', 'Agent', 'Acts for several employers'],
  ['individual', 'Individual', 'Holds one pass'],
  ['officer', 'Port officer', 'Reviews applications'],
];

export function loginView(onSignedIn, message) {
  const username = h('input', { autocomplete: 'username' });
  const password = h('input', { type: 'password', autocomplete: 'current-password' });
  const button = h('button', {}, 'Sign in');
  const form = h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      run(button, form, async () => {
        await request('POST', '/login', { username: username.value, password: password.value });
        await onSignedIn();
      });
    },
  }, field('username', 'Username', username), field('password', 'Password', password), button);

  return h('div', { class: 'login' },
    h('section', {},
      h('p', { class: 'eyebrow' }, 'Port Aldermoor pass office'),
      h('h1', {}, 'Every pass through the gate starts here'),
      h('p', {}, 'Apply for, renew, hold and cancel the passes people need to work on the quay.'),
      h('h2', {}, 'Demo accounts'),
      h('p', {}, 'The password for each is ', h('code', {}, 'demo-pass'), '.'),
      h('ul', { class: 'accounts' }, DEMO_ACCOUNTS.map(([name, role, text]) => h('li', {},
        h('button', {
          type: 'button', class: 'secondary',
          onclick: () => { username.value = name; password.value = 'demo-pass'; button.focus(); },
        }, `Use ${name}`),
        h('span', {}, h('strong', {}, role), h('br'), text))))),
    h('section', { class: 'card' },
      h('h2', {}, 'Sign in'),
      message && h('p', { class: 'info' }, message),
      form));
}
