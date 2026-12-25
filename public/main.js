// Starts the app: loads the user, draws the header and picks a view from the address.
import { request } from './api.js';
import { alertBox, h, select } from './ui.js';
import { startIdleTimer, stopIdleTimer } from './idle.js';
import { loginView } from './views/login.js';
import { passListView, passView } from './views/passes.js';
import { cancelView, newPassView, renewView } from './views/apply.js';
import { applicationListView, applicationView } from './views/applications.js';
import { reviewView } from './views/review.js';

const main = document.querySelector('#main');
const header = document.querySelector('#header');
export const session = { user: null, orgId: null };

const ROUTES = [
  [/^\/passes$/, passListView, 'Passes'],
  [/^\/passes\/new$/, newPassView, 'New pass'],
  [/^\/passes\/(\d+)$/, passView, 'Pass'],
  [/^\/passes\/(\d+)\/renew$/, renewView, 'Renew pass'],
  [/^\/passes\/(\d+)\/cancel$/, cancelView, 'Cancel pass'],
  [/^\/applications$/, applicationListView, 'Applications'],
  [/^\/applications\/(\d+)$/, applicationView, 'Application'],
  [/^\/review$/, reviewView, 'Review queue'],
];

const homePath = () => (session.user.role === 'officer' ? '/review' : '/passes');
export const go = (path) => { location.hash = path; };
let drawing = 0;

export async function render() {
  const turn = ++drawing;
  document.querySelector('#notice').textContent = '';
  if (!session.user) return showLogin();
  drawHeader();

  const [path] = location.hash.slice(1).split('?');
  const found = ROUTES.map(([pattern, view, title]) => ({ match: path.match(pattern), view, title })).find((r) => r.match);
  if (!found) return location.replace(`#${homePath()}`);

  main.setAttribute('aria-busy', 'true');
  let content;
  try {
    content = await found.view(...found.match.slice(1));
  } catch (error) {
    if (error.status === 401) return signedOut();
    content = h('section', {}, h('h1', {}, found.title), alertBox(error.message),
      h('button', { class: 'secondary', onclick: render }, 'Try again'));
  }
  if (turn !== drawing) return; // The user has moved on to another page.
  main.replaceChildren(content);
  main.removeAttribute('aria-busy');
  document.title = `${found.title} · Quaydesk`;
}

function drawHeader() {
  const { user } = session;
  const link = (path, text) => h('a', { href: `#${path}`, 'aria-current': location.hash.startsWith(`#${path}`) ? 'page' : null }, text);
  const links = user.role === 'officer'
    ? [link('/review', 'Review queue')]
    : [link('/passes', 'Passes'), link('/applications', 'Applications')];
  const orgPicker = user.role === 'agent' && h('label', { class: 'org' }, 'Acting for',
    select(user.orgs.map((org) => [org.id, org.name]), session.orgId, {
      onchange: (event) => {
        session.orgId = event.target.value;
        sessionStorage.setItem('orgId', session.orgId);
        if (location.hash === '#/passes') render(); else go('/passes');
      },
    }));
  header.replaceChildren(h('div', { class: 'bar' },
    h('a', { class: 'brand', href: `#${homePath()}` }, 'Quaydesk'),
    h('nav', { 'aria-label': 'Main' }, links),
    orgPicker || '',
    h('span', { class: 'who' }, user.name),
    h('button', { class: 'quiet', onclick: signOut }, 'Sign out')));
}

function showLogin(message) {
  header.replaceChildren();
  main.removeAttribute('aria-busy');
  document.title = 'Sign in · Quaydesk';
  main.replaceChildren(loginView(start, message));
}

export async function signOut() {
  await request('POST', '/logout').catch(() => {});
  signedOut('You have been signed out.');
}

function signedOut(message = 'Your session has ended. Sign in again.') {
  drawing++;
  session.user = null;
  stopIdleTimer();
  sessionStorage.removeItem('orgId');
  showLogin(message);
}

async function start() {
  session.user = await request('GET', '/me');
  const saved = sessionStorage.getItem('orgId');
  session.orgId = (session.user.orgs.find((org) => org.id === saved) ?? session.user.orgs[0])?.id ?? null;
  startIdleTimer(() => signOut());
  await render();
}

window.addEventListener('hashchange', async () => {
  await render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
start().catch((error) => showLogin(error.status === 401 ? undefined : error.message));
