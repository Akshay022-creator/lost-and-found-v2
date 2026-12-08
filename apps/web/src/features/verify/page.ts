import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { formatDate } from '../../core/format.js';
import { card, errorText, loading } from '../../ui/index.js';
import { getView } from '../view.js';
import type { RouteContext } from '../../core/router.js';

/** Public page: confirms a printed slip is genuine, with no personal data. */
export async function renderVerify(ctx: RouteContext): Promise<void> {
  const view = getView();
  view.replaceChildren(h('div', { class: 'page' }, loading('Checking code…')));

  try {
    const result = await api.verify(ctx.params.code ?? '');

    if (!result.valid) {
      view.replaceChildren(
        h('div', { class: 'page', attrs: { style: 'max-width:560px' } },
          card(
            h('h1', { text: 'Not a valid slip' }),
            h('p', { class: 'muted' },
              'No handover record matches this code. Check the characters — 0/O and 1/I/L are not used.'),
            h('a', { text: '← Back to browse', attrs: { href: '#/browse' } }),
          ),
        ),
      );
      return;
    }

    const row = (label: string, value: string) =>
      h('div', { class: 'receipt-row' }, h('span', { text: label }), h('strong', { text: value }));

    view.replaceChildren(
      h('div', { class: 'page', attrs: { style: 'max-width:560px' } },
        card(
          h('div', { class: 'badge badge-open', text: 'Verified' }),
          h('h1', { text: 'Genuine handover slip', attrs: { style: 'margin-top:.6rem' } }),
          h('p', { class: 'muted', text: 'This item was officially handed over through the campus portal.' }),
          row('Slip number', result.slipNumber ?? '—'),
          row('Item', result.itemTitle ?? '—'),
          row('Campus block', result.block ?? '—'),
          row('Handed over', formatDate(result.handedOverAt)),
          h('p', { class: 'muted', attrs: { style: 'margin-top:1rem' } },
            'Personal details are never shown on this page.'),
        ),
      ),
    );
  } catch (err) {
    view.replaceChildren(h('div', { class: 'page' }, errorText(err)));
  }
}
