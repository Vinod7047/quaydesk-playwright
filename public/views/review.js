import { request } from '../api.js';
import { h } from '../ui.js';
import { applicationTable } from './applications.js';

export async function reviewView() {
  const applications = await request('GET', '/review');
  return h('section', {},
    h('h1', {}, 'Review queue'),
    applications.length ? applicationTable(applications) : h('p', { class: 'empty' }, 'Nothing is waiting for review.'));
}
