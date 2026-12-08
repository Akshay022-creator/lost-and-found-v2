import QRCode from 'qrcode';
import type { Handover } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { formatDate } from '../../core/format.js';
import { button, errorText, loading } from '../../ui/index.js';
import { getView } from '../view.js';
import type { RouteContext } from '../../core/router.js';

export async function renderReceipt(ctx: RouteContext): Promise<void> {
  const view = getView();
  view.replaceChildren(h('div', { class: 'page' }, loading()));

  try {
    const data: Handover = await api.handover(ctx.params.itemId ?? '');
    const hasCode = Boolean(data.handoverCode) && data.handoverCode !== '—';
    const verifyUrl = hasCode
      ? `${window.location.origin}/#/verify/${data.handoverCode}`
      : '';

    const qr = hasCode
      ? await QRCode.toDataURL(verifyUrl, { margin: 1, width: 180 }).catch(() => '')
      : '';

    const row = (label: string, value: string) =>
      h('div', { class: 'receipt-row' }, h('span', { text: label }), h('strong', { text: value }));

    const slip = h('div', { class: 'receipt' },
      h('h1', { text: 'Property handover slip' }),
      h('p', { class: 'muted', text: 'Campus Lost & Found · Community Recovery Portal' }),
      row('Slip number', data.slipNumber),
      row('Item', data.item.title),
      row('Category', data.item.category),
      row('Campus block', data.item.block),
      row('Date found', formatDate(data.item.occurredOn)),
      row('Released to', data.claimant.name),
      row('Verified by', data.approvedBy?.name ?? 'Reporter / admin'),
      row('Handover date', formatDate(data.approvedAt)),

      hasCode
        ? h('div', { attrs: { style: 'margin-top:1.25rem; display:flex; gap:1.25rem; align-items:center; flex-wrap:wrap' } },
            qr ? h('img', { attrs: { src: qr, alt: `Verification code ${data.handoverCode}`, width: '140', height: '140' } }) : null,
            h('div', null,
              h('div', { class: 'muted', text: 'Verification code' }),
              h('div', { attrs: { style: 'font-size:1.6rem; font-weight:800; letter-spacing:.18em; font-family:ui-monospace,monospace' }, text: data.handoverCode }),
              h('p', { class: 'muted', attrs: { style: 'margin-top:.35rem; max-width:260px' } },
                'Anyone can confirm this slip is genuine by scanning the code. No personal details are shown.'),
            ),
          )
        : null,

      h('p', { class: 'muted', attrs: { style: 'margin-top:1.5rem' } },
        'This slip confirms the item above was returned to its verified owner.'),
    );

    view.replaceChildren(
      h('div', { class: 'page' },
        h('div', { class: 'row no-print' },
          h('a', { class: 'muted', text: '← Back', attrs: { href: `#/item/${data.item.id}` } }),
          button('Print slip', { onClick: () => window.print() }),
        ),
        slip,
      ),
    );
  } catch (err) {
    view.replaceChildren(h('div', { class: 'page' }, errorText(err)));
  }
}
