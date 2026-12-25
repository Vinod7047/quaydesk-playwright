// Warns after 10 minutes without activity and signs out 2 minutes later.
import { h } from './ui.js';

const WARN_AFTER = 10 * 60_000;
const SIGN_OUT_AFTER = 2 * 60_000;
let warnTimer;
let signOutTimer;
let onIdle;

const dialog = h('dialog', { 'aria-labelledby': 'idle-title' },
  h('h2', { id: 'idle-title' }, 'Are you still there?'),
  h('p', {}, 'We will sign you out in 2 minutes to protect your account.'),
  h('button', { onclick: () => { dialog.close(); restart(); } }, 'Stay signed in'));
dialog.addEventListener('close', () => { if (onIdle) restart(); });  // Also covers the Escape key.
document.body.append(dialog);

function restart() {
  clearTimeout(warnTimer);
  clearTimeout(signOutTimer);
  warnTimer = setTimeout(() => {
    dialog.showModal();
    signOutTimer = setTimeout(onIdle, SIGN_OUT_AFTER);
  }, WARN_AFTER);
}

const onActivity = () => { if (onIdle && !dialog.open) restart(); };
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, onActivity);

export function startIdleTimer(callback) {
  onIdle = callback;
  restart();
}

export function stopIdleTimer() {
  onIdle = null;
  clearTimeout(warnTimer);
  clearTimeout(signOutTimer);
  if (dialog.open) dialog.close();
}
