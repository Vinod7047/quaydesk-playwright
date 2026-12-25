// Runs inside the payment iframe and tells the parent page when payment succeeds.
import { request } from './api.js';

const params = new URLSearchParams(location.search);
const form = document.querySelector('#payment');
const button = document.querySelector('#pay');
const error = document.querySelector('#error');
const label = `Pay ${params.get('amount')} credits`;
button.textContent = label;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  button.disabled = true;
  button.textContent = 'Processing…';
  try {
    await request('POST', `/applications/${encodeURIComponent(params.get('application'))}/pay`, {
      card: document.querySelector('#card').value,
    });
    parent.postMessage('payment-complete', location.origin);
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    button.disabled = false;
    button.textContent = label;
  }
});
