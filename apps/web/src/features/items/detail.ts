import type { Claim, Item } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { getUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import type { RouteContext } from '../../core/router.js';
import { formatDate, timeAgo } from '../../core/format.js';
import { toast } from '../../core/toast.js';
import { button, card, errorText, loading, statusBadge } from '../../ui/index.js';
import { getView } from '../view.js';

function metaRow(label: string, value: string): HTMLElement {
  return h('div', { class: 'receipt-row' },
    h('span', { class: 'muted', text: label }),
    h('strong', { text: value }),
  );
}

function claimCard(claim: Claim, onDone: () => void): HTMLElement {
  const actions = h('div', { class: 'row' });

  if (claim.status === 'Pending') {
    actions.append(
      button('Accept claim', {
        onClick: async () => {
          try {
            await api.approveClaim(claim.id);
            toast('Claim approved. Item marked as returned.');
            onDone();
          } catch (err) {
            toast((err as Error).message, 'error');
          }
        },
      }),
      button('Reject', {
        variant: 'danger',
        onClick: async () => {
          try {
            await api.rejectClaim(claim.id);
            toast('Claim rejected');
            onDone();
          } catch (err) {
            toast((err as Error).message, 'error');
          }
        },
      }),
    );
  }

  return h('div', { class: 'card' },
    h('div', { class: 'spread' },
      h('strong', { text: claim.userName || 'Claimant' }),
      statusBadge(claim.status === 'Pending' ? 'Claim Pending' : claim.status),
    ),
    h('p', { class: 'muted', text: `Submitted ${timeAgo(claim.createdAt)}` }),
    h('div', { class: 'alert', attrs: { style: 'background:var(--surface-2); color:var(--text)' } },
      h('strong', { text: 'Private proof: ' }),
      claim.proof,
    ),
    claim.contactPhone
      ? h('p', { class: 'muted', text: `📞 ${claim.contactPhone}` })
      : null,
    actions.childElementCount > 0 ? actions : null,
  );
}

export async function renderItem(ctx: RouteContext): Promise<void> {
  const view = getView();
  view.replaceChildren(h('div', { class: 'page' }, loading()));

  try {
    const item: Item = await api.item(ctx.params.id ?? '');
    const related = await api.matchesForItem(item.id).catch(() => ({ matches: [] }));
    const user = getUser();
    const isOwner = user?.id === item.reportedBy;
    const isAdmin = user?.role === 'admin';

    const actions = h('div', { class: 'row', attrs: { style: 'margin-top:1rem' } });

    if (item.status === 'Returned') {
      actions.append(button('View handover slip', { onClick: () => navigate(`/receipt/${item.id}`) }));
    }

    if (isOwner && (item.status === 'Open' || item.status === 'Claim Pending')) {
      actions.append(
        button('Withdraw report', {
          variant: 'subtle',
          onClick: async () => {
            try {
              await api.setStatus(item.id, 'Withdrawn');
              toast('Report withdrawn');
              navigate('/browse');
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          },
        }),
      );
    }

    if ((isOwner || isAdmin) && item.status !== 'Returned') {
      actions.append(
        button('Delete', {
          variant: 'danger',
          onClick: async () => {
            if (!window.confirm('Delete this report permanently?')) return;
            try {
              await api.deleteItem(item.id);
              toast('Report deleted');
              navigate('/browse');
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          },
        }),
      );
    }

    const claimSection = h('div');
    if (item.type === 'Found' && item.status !== 'Returned' && !isOwner) {
      if (!user) {
        claimSection.append(
          card(
            h('h3', { text: 'Is this yours?' }),
            h('p', { class: 'muted', text: 'Sign in to submit proof of ownership.' }),
            button('Sign in to claim', { onClick: () => navigate('/login') }),
          ),
        );
      } else {
        const proof = h('textarea', {
          class: 'input',
          attrs: { rows: 4, placeholder: 'Describe something only the owner would know: a sticker, a scratch, a serial number.' },
        });
        const errors = h('div');
        const form = h('form', { class: 'stack' },
          h('label', { class: 'field-label', text: 'Proof of ownership' }),
          proof,
          errors,
          button('Submit claim', { type: 'submit' }),
        );
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          errors.replaceChildren();
          try {
            await api.submitClaim({ itemId: item.id, proof: proof.value.trim() });
            toast('Claim submitted for verification');
            await renderItem(ctx);
          } catch (err) {
            errors.replaceChildren(errorText(err));
          }
        });
        claimSection.append(card(h('h3', { text: 'Claim this item' }), form));
      }
    }

    const incomingSection = h('div');
    if (isOwner || isAdmin) {
      const { claims } = await api.incomingClaims();
      const mine = claims.filter((c) => c.itemId === item.id);
      if (mine.length > 0) {
        const list = h('div', { class: 'stack' });
        for (const claim of mine) list.append(claimCard(claim, () => void renderItem(ctx)));
        incomingSection.append(h('h2', { text: `Claims on this item (${mine.length})` }), list);
      }
    }

    const relatedSection = h('div');
    if (related.matches.length > 0) {
      const list = h('div', { class: 'stack' });
      for (const match of related.matches.slice(0, 3)) {
        list.append(
          h('div', { class: 'card', attrs: { style: 'cursor:pointer' }, onClick: () => navigate(`/item/${match.id}`) },
            h('div', { class: 'spread' },
              h('strong', { text: match.title }),
              h('span', { class: 'badge badge-open', text: `${match.confidence}% match` }),
            ),
            h('p', { class: 'muted', text: `${match.type} · ${match.block} · ${formatDate(match.occurredOn)}` }),
          ),
        );
      }
      relatedSection.append(
        h('h2', { text: 'Possibly related', attrs: { style: 'margin-top:1.5rem' } }),
        h('p', { class: 'muted', text: 'Scored on title, category, block and date. Not a guarantee.' }),
        list,
      );
    }

    const photo = item.photoUrls[0];

    view.replaceChildren(
      h('div', { class: 'page', attrs: { style: 'max-width:820px' } },
        h('a', { class: 'muted', text: '← Back to browse', attrs: { href: '#/browse' } }),
        h('div', { class: 'stack', attrs: { style: 'margin-top:1rem' } },
          card(
            h('div', { class: 'row' },
              h('span', { class: `badge badge-${item.type === 'Lost' ? 'lost' : 'found'}`, text: item.type }),
              statusBadge(item.status),
              item.isUrgent ? h('span', { class: 'badge badge-urgent', text: 'Urgent' }) : null,
              h('span', { class: 'badge', text: item.category }),
            ),
            h('h1', { text: item.title, attrs: { style: 'margin-top:.6rem' } }),
            photo ? h('img', { class: 'item-photo', attrs: { src: photo, alt: item.title, style: 'height:280px' } }) : null,
            h('p', { text: item.description, attrs: { style: 'margin-top:1rem' } }),
            metaRow('Campus block', item.block),
            metaRow('Exact location', item.location),
            metaRow('Date', formatDate(item.occurredOn)),
            metaRow('Reported by', item.reportedByName ?? 'Campus member'),
            metaRow('Reported', timeAgo(item.createdAt)),
            metaRow(
              'Contact',
              item.contactVisible
                ? `${item.contactEmail}${item.contactPhone ? ` · ${item.contactPhone}` : ''}`
                : 'Hidden until a claim is approved',
            ),
            actions,
          ),
          claimSection,
          relatedSection,
          incomingSection,
        ),
      ),
    );
  } catch (err) {
    view.replaceChildren(h('div', { class: 'page' }, errorText(err)));
  }
}
